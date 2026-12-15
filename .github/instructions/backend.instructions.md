---
applyTo: "backend/**/*"
---

# Backend Development Instructions

## 1. Technology

Backend runs on Google Apps Script using the V8 runtime.

Use:

- JavaScript compatible with Apps Script.
- Google Apps Script services.
- SpreadsheetApp.
- ContentService.
- Google clasp for local development and deployment.

Do not assume Node.js runtime APIs are available inside Google Apps Script.

Do not use Node.js-specific modules, filesystem APIs or browser APIs in backend runtime code.

## 2. Architecture

Use a modular structure:

- src/Code.js — doGet and doPost entry points.
- src/Router.js — request dispatching.
- src/Config.js — configuration.
- src/Admin.js — manual utilities run from the Apps Script editor (`Admin_*`); never registered in the Router.
- src/Controllers/ — request handlers.
- src/Services/ — business logic.
- src/Repositories/ — spreadsheet access.
- src/Utils/ — shared utilities.

Keep entry points minimal.

Do not implement all application logic directly inside doGet() or doPost().

### Configuration (`CONFIG`)

All backend settings live in the single global `CONFIG` object in `src/Config.js`: spreadsheet ID, sheet names and IDs (gid), ranges, and any other constants and magic values.

- When adding a new constant, ID, sheet name, range or similar setting, put it in `CONFIG` (in the appropriate section) instead of hardcoding it in other files.
- Keep `CONFIG` as a frozen object with sections (`CONFIG.SPREADSHEET`, `CONFIG.SHEETS`, ...).
- Read `CONFIG` only inside functions, never in top-level code of other files (file load order is not guaranteed).
- Do not put secrets (such as the access key) in `CONFIG`.

## 3. Request Handling

Use:

- doGet(e) for read operations.
- doPost(e) for mutations.

Implement action-based routing.

Example:

- users.list
- users.get
- users.create
- users.update
- users.delete

POST request payloads should contain an explicit action identifier.

Validate all request parameters and payloads.

Handle malformed JSON and missing parameters gracefully.

Use centralized error handling.

Return JSON using ContentService with the appropriate MIME type.

Use a consistent response structure:

{
success: true,
data: {},
error: null
}

or:

{
success: false,
data: null,
error: {
code: "ERROR_CODE",
message: "Error description"
}
}

Remember that Apps Script ContentService responses and redirects may affect browser CORS behavior.

Test the actual deployed Web App from the frontend before relying on a particular request configuration.

## 4. Google Sheets Database

Google Sheets is the primary data store.

Each worksheet represents a logical table.

Use dedicated repositories for spreadsheet operations.

Repository responsibilities:

- Read records.
- Find records by stable ID.
- Create records.
- Update records.
- Delete records.
- Convert rows into structured objects.

Never use row numbers as permanent record identifiers.

Define column names and mappings centrally.

Avoid scattered hardcoded column indexes.

Validate data before writing.

Use batch operations.

Avoid reading and writing cells individually inside loops.

Use LockService when concurrent operations require protection against conflicting writes.

Consider spreadsheet quotas, execution limits and performance.

Do not assume SQL functionality or transaction support.

## 5. Business Logic

Keep business logic inside Services.

Controllers should handle request-specific concerns and delegate actual operations.

Repositories should handle data access only.

Avoid mixing spreadsheet operations, request parsing and business logic in a single function.

Use clear function names and explicit parameters.

## 6. clasp Workflow

Use Google clasp for local development.

Maintain Apps Script project configuration and manifest.

Use the configured clasp root directory.

Do not modify deployment configuration without understanding its impact.

Do not overwrite remote code blindly.

Use clasp push to synchronize local source and clasp deploy to manage deployments.

Keep authentication credentials outside the Git repository.

Never commit .clasprc.json or other authentication tokens.

Treat script IDs as configuration, not passwords.

### Testing and deployment workflow

The HEAD deployment (`.../exec` replaced by `.../dev`) always serves the latest pushed code but is accessible only to script editors signed in to Google. Anonymous requests are redirected to the Google login page, so the frontend cannot call it with `fetch`.

Rules:

- After changing backend code, run only `npx clasp push` (from `backend/`). This updates HEAD and does not affect production.
- Do NOT run `clasp deploy` right after a push.
- Give the user a ready-to-open test link: `https://script.google.com/macros/s/AKfycby0iJlbgdZpa5APzTVtjfLWzaRCyfkPy-p-lUo95XA/dev?action=<action>`. The user opens it in a browser signed in to Google and checks the JSON response.
- Deploy to production only after the user explicitly confirms that the change works, using the npm script from `backend/`:
  `npm run deploy -- -d "<what changed>"`
  The `deploy` script in `backend/package.json` runs `clasp deploy --deploymentId AKfycbyAD7BbtPaza6DIAYf0IbAU-BHobMg_A0W-hnH3M8o16-vATG2Bxp8neVez4YX_QWlb`, so it updates the existing production deployment instead of creating a new one. To switch to another deployment, change the ID in that script.
- Never run bare `clasp deploy` (without `--deploymentId`): it creates a new deployment with a new URL.
- `clasp` is a local devDependency and is not on `PATH`: use `npm run <script>` or `npx clasp ...` from `backend/`.
- The production deployment URL stays the same and is what the frontend uses as `VITE_API_URL`.
- Deployment IDs are configuration, not secrets.

## 7. Apps Script Runtime Compatibility

Remember:

- Apps Script files share a global runtime scope.
- Do not assume ES module imports and exports work in ordinary Apps Script files.
- Use the `.js` extension for backend source files (clasp pushes them as Apps Script files; editors highlight `.js` but not `.gs`). `.clasp.json` sets `"fileExtension": "js"` so `clasp pull` keeps this.
- Avoid duplicate global function and variable names.
- Use unique function names and clear module boundaries.
- Keep the implementation compatible with the Apps Script V8 runtime.

### Naming convention

Apps Script has no modules and all files share one global scope, so names are namespaced with a prefix:

- Functions: `Module_functionName` — module name in PascalCase, then an underscore, then a camelCase function name (for example `Router_handleGet`, `SystemController_hello`, `Response_success`).
- Entry points required by Apps Script (`doGet`, `doPost`) and trigger functions keep their plain names.
- Classes: PascalCase without prefix (for example `ApiError`).
- Every global name must be unique across all files.
- `backend/jsconfig.json` and `@types/google-apps-script` provide editor navigation (F12) and Apps Script API hints; keep new source files under `src/`.

If a build or bundling process is introduced, document it explicitly.

## 8. Security and Validation

- Validate all incoming data.
- Never trust frontend validation.
- Restrict sensitive operations.
- Validate record ownership and permissions where applicable.
- Do not expose internal exceptions to clients.
- Do not log sensitive information.
- Never expose private credentials.

Do not assume that deploying a Web App with broad access permissions provides user-level authorization.

## 9. Performance

- Minimize SpreadsheetApp calls.
- Prefer batch reads and writes.
- Avoid unnecessary full-sheet reads.
- Use caching for suitable reference data.
- Avoid expensive repeated calculations.
- Consider Apps Script execution time and quotas.
- Use LockService for operations that require concurrency control.

## 10. Quality and Testing

Before finalizing changes:

- Verify syntax.
- Check function naming.
- Check repository mappings.
- Verify request validation.
- Test success and error responses.
- Test database operations.
- Check compatibility with Apps Script V8.

Avoid unnecessary complexity and maintain clear separation of responsibilities.
