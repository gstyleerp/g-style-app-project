# Project Instructions

## 1. Project Overview

Build a mobile-first Progressive Web Application (PWA).

The application is technically a web application but must provide a native-like mobile experience.

### Architecture

The project uses a monorepo structure with two independent applications:

- `frontend/` — React application.
- `backend/` — Google Apps Script Web App.

Database: Google Sheets.

Backend development and deployment: Google clasp.

Frontend and backend must remain logically independent and communicate exclusively through a centralized API layer.

## 2. Technology Stack

### Frontend

- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- Zustand
- React Hook Form
- Zod
- idb-keyval
- Lucide React
- vite-plugin-pwa
- Fetch API

### Backend

- Google Apps Script
- JavaScript compatible with the Apps Script V8 runtime
- Google clasp
- Google Sheets
- SpreadsheetApp
- ContentService
- CacheService

Do not introduce additional dependencies without a clear technical reason.

## 3. Project Structure

Maintain the following logical structure:

- `frontend/` — frontend application.
- `backend/` — Apps Script source and configuration.
- `.github/` — Copilot instructions.
- `README.md` — project documentation.

Keep frontend and backend code separated.

Do not import backend source files into the frontend or vice versa.

Frontend and backend may share API contracts conceptually, but their runtime implementations must remain independent.

## 4. General Development Principles

- Prioritize simplicity and maintainability.
- Use modular and feature-oriented architecture.
- Avoid unnecessary abstractions.
- Keep business logic separate from presentation.
- Avoid code duplication.
- Prefer reusable components and utilities.
- Use explicit types and predictable data structures.
- Preserve existing functionality when modifying code.
- Do not modify unrelated files unnecessarily.
- Follow existing project conventions.

Before implementing a large feature, inspect the existing implementation and propose a reasonable approach.

## 5. API Architecture

All frontend/backend communication must go through a centralized API client.

Use JSON request and response payloads.

Google Apps Script exposes two entry points:

- `doGet(e)` for GET requests.
- `doPost(e)` for POST requests.

Implement application-level routing using an action identifier.

Example actions:

- `users.list`
- `users.get`
- `users.create`
- `users.update`
- `users.delete`

Do not assume that Google Apps Script supports a conventional REST server with arbitrary HTTP methods.

Use GET for read operations and POST for mutations.

Define a consistent API response structure:

Success:

{
"success": true,
"data": {},
"error": null
}

Failure:

{
"success": false,
"data": null,
"error": {
"code": "ERROR_CODE",
"message": "Error description"
}
}

Keep API request and response contracts explicit.

Centralize API URL configuration and error handling.

Do not make direct network requests from UI components.

Do not use `mode: "no-cors"` as a workaround for API communication because it prevents reading the response.

Verify actual browser communication with the deployed Apps Script Web App early in development, including redirects, CORS and request content types.

## 6. Database Architecture

Google Sheets is the primary persistent data store.

Treat each worksheet as a logical database table.

Use the Repository Pattern to isolate spreadsheet operations.

Examples:

- UserRepository
- SettingsRepository
- TaskRepository

Repositories are responsible for:

- Reading records.
- Finding records by ID.
- Creating records.
- Updating records.
- Deleting records.
- Mapping spreadsheet rows to application objects.

Use stable record IDs instead of spreadsheet row numbers.

Avoid hardcoded column indexes throughout the application.

Define schemas and column mappings centrally.

Use batch operations whenever possible.

Avoid repeated spreadsheet access inside loops.

Do not assume Google Sheets provides SQL, transactions, relational constraints or database-level locking.

Consider concurrency, caching and spreadsheet quotas.

## 7. PWA and Mobile UX

The application must be mobile-first.

Requirements:

- Responsive layouts.
- Touch-friendly controls.
- Native-like navigation.
- Safe-area support.
- Appropriate mobile spacing.
- Installable PWA.
- Web App Manifest.
- Service Worker.
- Basic offline support.
- Loading, empty, error and success states.

Do not assume all application functionality works offline.

Separate static asset caching from dynamic data caching.

Avoid caching sensitive or frequently changing data without a clear strategy.

## 8. HTML Template Conversion

Existing HTML, CSS and JavaScript templates may be provided for conversion into React components.

When processing templates:

1. Inspect the complete source structure.
2. Identify layout sections and reusable components.
3. Preserve the original visual appearance.
4. Convert HTML into valid JSX.
5. Migrate styling to Tailwind CSS where practical.
6. Migrate JavaScript interactions to React.
7. Extract reusable components.
8. Preserve assets and iconography.
9. Implement responsive behavior.
10. Verify the resulting interface.

Do not blindly convert entire HTML pages into one large component.

Do not redesign the source template unless explicitly requested.

When functionality or design intent is unclear, ask before making significant assumptions.

## 9. Security

- Never expose private credentials in frontend code.
- Never commit authentication tokens or secrets.
- Validate all backend input.
- Never trust frontend validation alone.
- Protect sensitive backend operations.
- Do not expose unnecessary spreadsheet configuration.
- Avoid logging sensitive user data.

Remember that Apps Script Web App deployment settings do not automatically provide application-level authorization.

## 10. Copilot Agent Rules

When working on the project:

1. Inspect existing files before making changes.
2. Identify which application layer is affected.
3. Understand dependencies and existing patterns.
4. Explain the approach before major architectural changes.
5. Implement changes in small logical steps.
6. Avoid unnecessary rewrites.
7. Preserve backward compatibility where practical.
8. Check imports and TypeScript types.
9. Run relevant lint, type-check and build commands.
10. Explain important changes and assumptions.

When implementing a feature, consider its effects on the frontend, API, backend and database.

Do not invent existing functionality, configuration or API endpoints.

Do not create unnecessary files or abstractions.

## 11. Documentation

Maintain README.md with:

- Project overview.
- Technology stack.
- Directory structure.
- Installation instructions.
- Local development instructions.
- Frontend build and deployment.
- Apps Script setup.
- clasp configuration and deployment.
- Environment variables.

Update documentation when significant architecture or development workflow changes are introduced.

## 12. Development Philosophy

Prioritize:

1. Maintainability.
2. Simplicity.
3. Reusability.
4. Performance.
5. Mobile usability.
6. Clear separation of responsibilities.

Prefer practical solutions over unnecessary complexity.

Keep the application easy to extend with additional features and modules.
