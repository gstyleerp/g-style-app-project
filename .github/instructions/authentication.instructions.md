# Authentication Instructions

## 1. General Requirements

Implement a simple key-based authentication system for the application.

**Project architecture:**

- Frontend: React (PWA).
- Backend: Google Apps Script (GAS) Web App.
- Database / key storage: Google Sheets.
- Communication: HTTPS requests to the deployed Apps Script Web App.

The authentication system must remain intentionally simple.

**Do NOT implement:**

- JWT.
- Refresh tokens.
- OAuth.
- User accounts, usernames or passwords.
- Session expiration.
- Automatic token rotation.
- Token hashing.
- Complex authentication frameworks.

Use a single permanent access key.

## 2. Access Key Management (Google Sheets)

The access key must be stored in a dedicated cell in Google Sheets.

Requirements:

1. Generate a cryptographically secure random key using Google Apps Script.
2. Use a sufficiently long key (at least 32 random bytes, preferably encoded as hexadecimal or Base64URL).
3. Store the generated key in Google Sheets in its original, unhashed form.
4. The key must be readable by spreadsheet administrators.
5. Provide an Apps Script function to generate and replace the existing key.
6. Only spreadsheet administrators with access to the Apps Script project should be able to regenerate the key.
7. Regeneration immediately invalidates the previously issued key.

**Important:**

- Never hash or encrypt the access key before storing it in Google Sheets.
- Never store a different representation of the key on the server.
- The value stored in the spreadsheet is exactly the value provided to the user.
- Do not expose the key through public Apps Script endpoints or frontend source code.

The access key must be generated and managed exclusively on the backend.

## 3. Authentication Flow

The application must request only one value from the user: the access key.

Authentication flow:

1. The user opens the application.
2. The frontend checks whether an access key is already stored locally.
3. If a key exists, send it to the backend for validation.
4. If the key is valid, allow access to the application.
5. If the key is invalid, clear the stored key and display the authentication form.
6. If no key exists, display the authentication form.
7. The user enters the access key.
8. Send the key to the backend for validation.
9. If validation succeeds, save the key locally and grant access.
10. If validation fails, display an appropriate error message.

Do not create a separate registration process.

## 4. Token Storage

Use browser storage to preserve authentication between application launches.

Requirements:

- Use `localStorage` as the primary persistent storage.
- Use `sessionStorage` only if necessary for temporary session-related functionality.
- Do not automatically delete the access key when the browser tab or application is closed.
- Do not implement automatic logout based on time.
- Do not implement token expiration on the frontend.

The access key must remain available until the user explicitly logs out or the backend rejects the key.

**Manual logout:**

When the user selects Logout:

1. Remove the access key from `localStorage`.
2. Remove any related authentication data from `sessionStorage`.
3. Reset the authentication state.
4. Redirect the user to the login screen.

Do not clear unrelated application data.

## 5. Backend Validation

The backend must validate the access key on every application request.

This includes:

- Initial application access.
- Data retrieval.
- Data modification.
- Creating records.
- Updating records.
- Deleting records.
- Any other protected backend operation.

Never rely exclusively on frontend authentication.

The frontend must not be able to bypass backend validation by modifying React state or local storage.

### Validation procedure

For every protected request:

1. Receive the access key from the request.
2. Read the current access key from the designated Google Sheets cell.
3. Compare the provided key with the stored key.
4. If they match, continue processing the request.
5. If they do not match, return an unauthorized response.
6. Do not execute protected business logic for unauthorized requests.

Use a centralized backend authentication function, for example:

`validateAccessKey(providedKey)`

All protected backend handlers must use this function.

Avoid duplicating authentication logic across individual handlers.

### Response format

Use a consistent JSON response structure.

Successful response:

```json
{
  "success": true,
  "data": {}
}
```

Unauthorized response:

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Invalid access key"
  }
}
```

The frontend must recognize `UNAUTHORIZED` and immediately clear the stored key and redirect to authentication.

## 6. Frontend Authentication Architecture

Implement authentication as a centralized React mechanism.

Requirements:

- Create a dedicated authentication service.
- Create a centralized API request layer.
- Store and retrieve the access key through the authentication service.
- Automatically attach the access key to every backend request.
- Validate the key when the application starts.
- Maintain a centralized authentication state.
- Prevent protected application components from rendering before authentication is confirmed.

Suggested architecture (adapt to the existing project structure):

```text
src/
  auth/
    authService.js
    AuthProvider.jsx
    ProtectedRoute.jsx
    LoginPage.jsx

  services/
    api.js
```

These are suggested names, not mandatory file names. Follow the existing project architecture whenever possible.

### Authentication states

The application should support the following states:

- `loading` — checking the stored key.
- `authenticated` — valid key confirmed by backend.
- `unauthenticated` — no key or invalid key.

Display the login form only when authentication is required.

Avoid unnecessary authentication requests and duplicated validation during application initialization.

## 7. PWA and URL-Based Authentication

Support an optional mechanism for passing the access key through the application URL.

Example:

```text
https://example.com/?key=ACCESS_KEY
```

Requirements:

1. When the application is opened with a `key` query parameter, extract its value.
2. Validate it through the backend.
3. If valid, save it in `localStorage`.
4. Remove the key parameter from the browser URL immediately using the History API.
5. Do not leave the key visible in the address bar after processing.
6. If invalid, do not grant access and display the login form.
7. Never expose the key in application logs or error messages.

### PWA installation compatibility

The application must work correctly when installed as a PWA on Android and other supported platforms.

Important considerations:

- A PWA installed from a browser may not preserve the original query parameters in its launch URL.
- Do not rely exclusively on URL-based authentication for installed applications.
- Once authenticated, the application must use the key stored in `localStorage`.
- The installed PWA must remain authenticated after closing and reopening it.
- The application must not require the user to enter the key again unless they manually log out or the backend rejects the key.

**Preferred behavior:**

Support both authentication methods:

- First launch through a URL containing the key.
- Manual key entry through a single-field login form.

Both methods must use the same backend validation mechanism.

## 8. Security Requirements

Although this is a deliberately simplified authentication system, follow these requirements:

1. Use HTTPS exclusively.
2. Never hardcode the access key in frontend code.
3. Never expose the key in public configuration files.
4. Never log the access key on the frontend or backend.
5. Never include the key in API response bodies.
6. Never expose the spreadsheet cell containing the key through a public endpoint.
7. Validate every protected backend operation.
8. Do not trust frontend authentication state.
9. Return an unauthorized response when the key is invalid.
10. Avoid displaying the actual key in error messages.

The key is a shared secret, not an individual user identity.

Anyone who obtains the key can access the application. Spreadsheet administrators can also read it by design.

Because the key is stored in browser storage, it is accessible to JavaScript running on the application origin. Follow standard XSS prevention practices.

For URL-based authentication, remember that query parameters can be recorded in browser history, server logs, and other metadata. Process the key immediately and remove it from the visible URL. Prefer manual entry or a controlled one-time provisioning flow when practical.

## 9. Key Regeneration and Compromise

If the access key is compromised:

1. A spreadsheet administrator executes the key regeneration function in Google Apps Script.
2. A new cryptographically secure key is generated.
3. The new key replaces the old value in Google Sheets.
4. All subsequent requests using the old key are rejected.
5. Existing users are automatically redirected to the login screen when their next backend request is rejected.
6. Users receive the new key from the administrator and authenticate again.

Do not implement automatic key regeneration.

Do not retain previously generated keys as valid credentials.

The spreadsheet administrator must be the only party responsible for key replacement.

## 10. Apps Script Implementation Requirements

Use a centralized backend request dispatcher.

For example:

```javascript
function doPost(e) {
  const request = JSON.parse(e.postData.contents);

  const accessKey = request.accessKey;

  if (!validateAccessKey(accessKey)) {
    return createJsonResponse({
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "Invalid access key",
      },
    });
  }

  return handleAuthorizedRequest(request);
}
```

The example illustrates the architecture only. Adapt it to the existing API structure.

Important:

- All protected actions must pass through the same authentication check.
- Never allow an API action to bypass validation.
- Keep key generation separate from public API handlers.
- Use `PropertiesService` or project configuration for the spreadsheet ID and key cell reference, as appropriate.
- Use `LockService` where necessary to prevent conflicts during key regeneration.
- Do not expose administrative functions through the public Web App API.

## 11. Implementation Guidelines for GitHub Copilot

Before implementing authentication:

1. Inspect the existing React project structure.
2. Inspect the current Apps Script backend structure.
3. Identify the existing API communication mechanism.
4. Reuse existing conventions and utilities where possible.
5. Avoid unnecessary dependencies.

Implement the authentication system with minimal changes to the existing application.

Do not rewrite unrelated components or business logic.

Ensure that:

- All protected API operations require a valid access key.
- Application startup performs authentication validation.
- Login and logout work correctly.
- Local storage persistence works.
- PWA reopening preserves authentication.
- URL-based authentication works where supported.
- Invalidated keys are rejected.
- The application handles network errors separately from invalid credentials.

**Important distinction:** A network error must not automatically be treated as an invalid key. If the backend is temporarily unavailable, show an appropriate connection error and do not silently erase the stored key.

After implementation, provide a short summary of:

- Files created or modified.
- Backend functions added.
- Google Sheets configuration required.
- How to generate or regenerate the key.
- How to test login, logout, PWA persistence and key invalidation.
