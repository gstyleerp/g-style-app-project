---
applyTo: "frontend/**/*"
---

# Frontend Development Instructions

## 1. Technology

Use:

- React functional components.
- TypeScript.
- Vite.
- Tailwind CSS.
- React Router.
- Zustand.
- React Hook Form.
- Zod.
- Fetch API.
- Lucide React.
- vite-plugin-pwa.

Prefer native browser APIs and lightweight dependencies.

## 2. Architecture

Use feature-oriented architecture.

Suggested structure:

- src/app/ — application initialization, providers and routing.
- src/components/ui/ — reusable UI primitives.
- src/components/layout/ — application layouts.
- src/features/ — feature modules.
- src/services/api/ — API client and endpoint definitions.
- src/services/storage/ — local storage and IndexedDB.
- src/store/ — Zustand stores.
- src/hooks/ — shared custom Hooks.
- src/types/ — shared TypeScript types.
- src/utils/ — helper functions.
- src/assets/ — application assets.
- src/styles/ — global styles.

Each feature should own its components, hooks, services and types when appropriate.

Avoid creating unnecessary global modules.

## 3. React and TypeScript

- Use functional components and Hooks.
- Enable TypeScript strict mode.
- Prefer interfaces and explicit types for data contracts.
- Avoid `any`.
- Avoid unnecessary prop drilling.
- Use Zustand only for genuinely shared application state.
- Keep local component state local.
- Use custom Hooks for reusable stateful logic.
- Avoid unnecessary effects and duplicated state.
- Use memoization only when it provides a measurable or clear benefit.

## 4. Components

Components must be:

- Focused on one responsibility.
- Reusable where appropriate.
- Easy to understand.
- Properly typed.
- Independent from backend implementation details.

Do not put API calls, complex business logic and large data transformations directly inside presentation components.

Use feature services and custom Hooks.

Extract repeated UI patterns into shared components.

## 5. Styling and Mobile UX

Use Tailwind CSS as the primary styling solution.

Requirements:

- Mobile-first responsive design.
- Consistent spacing and typography.
- Touch-friendly controls.
- Support mobile safe areas.
- Avoid hover-only interactions.
- Avoid unnecessary fixed dimensions.
- Provide accessible focus states.
- Use semantic HTML.
- Avoid excessive inline styles.

Prefer reusable components over large duplicated Tailwind class strings.

The application should feel like a native mobile application.

## 6. Routing and State

Use React Router for application navigation.

Use Zustand for global state.

Do not store every piece of component state globally.

Persist only state that needs to survive application reloads.

Keep authentication, user preferences and application data separated where appropriate.

## 7. Storage

Use:

- localStorage for lightweight persistent settings.
- sessionStorage for temporary session-specific state.
- IndexedDB for structured local data, drafts and offline data.

Access storage through reusable services.

Do not access storage directly throughout unrelated components.

Do not treat local storage as a secure storage mechanism for secrets.

## 8. API Integration

All backend requests must use the centralized API client.

Do not call fetch directly from UI components.

Use typed request and response contracts.

Validate external data where appropriate.

Handle:

- Loading states.
- Network failures.
- Invalid responses.
- Backend errors.
- Empty responses.

Keep API endpoints and request serialization centralized.

Do not couple UI components to Apps Script implementation details.

## 9. HTML Conversion

When converting HTML templates:

- Preserve layout and visual design.
- Convert HTML attributes to JSX.
- Extract reusable components.
- Migrate styles to Tailwind.
- Migrate interactions to React.
- Preserve original assets.
- Avoid unnecessary redesign.
- Verify mobile responsiveness.

Never convert a large page into a single monolithic component when it can be logically divided.

## 10. Quality

After significant modifications:

- Check TypeScript errors.
- Check imports.
- Run linting when configured.
- Run the production build.
- Verify responsive behavior.

Follow the existing naming and formatting conventions.

Avoid unnecessary dependencies and architectural complexity.

## 11. Deployment — GitHub Pages

The frontend application must be deployed to GitHub Pages.

### Build Configuration

- Use Vite production builds.
- Configure the correct Vite `base` path for the GitHub Pages repository URL.
- Do not assume the application is hosted at the domain root.
- Support both repository-based URLs and custom domains where applicable.
- Keep deployment configuration separate from application logic.

Example Vite configuration:

```typescript
export default defineConfig({
  base: "/REPOSITORY_NAME/",
});
```

The base path must match the actual GitHub repository name.

### React Router

Configure React Router to work correctly with GitHub Pages.

- Use `BrowserRouter` with the appropriate `basename`.
- Ensure internal navigation respects the repository base path.
- Avoid hardcoded root-relative application routes.
- Account for GitHub Pages not providing native SPA fallback routing.
- Implement a suitable 404.html fallback strategy if direct navigation to nested routes must work.
- Preserve query parameters and URL fragments during fallback navigation.

### PWA Requirements

Ensure PWA functionality works under the GitHub Pages subpath.

- Configure the Web App Manifest with correct paths.
- Use relative or base-aware paths for icons and static assets.
- Configure the Service Worker scope correctly.
- Ensure the Service Worker is registered under the application base path.
- Verify that installation works on supported mobile browsers.
- Avoid caching incorrect paths or stale application versions.
- Test PWA updates after new deployments.

### Environment Configuration

Use Vite environment variables for environment-specific settings.

Examples:

- `VITE_API_URL` — Google Apps Script Web App URL.
- `VITE_APP_BASE_PATH` — application base path when needed.

Never store secrets or private credentials in Vite environment variables. All `VITE_` variables are exposed to the client.

### GitHub Actions

Prefer automated deployment using GitHub Actions.

Requirements:

- Build the frontend during the deployment workflow.
- Deploy the generated `dist/` directory.
- Use GitHub Actions permissions required for Pages deployment.
- Keep build and deployment steps reproducible.
- Do not commit generated build artifacts unless explicitly required.
- Do not include backend deployment in the frontend Pages workflow.

### Important Limitations

GitHub Pages is static hosting only.

- No backend runtime is available.
- No server-side environment variables are available.
- No server-side authentication or API proxy can be implemented directly on Pages.
- All backend functionality must remain in Google Apps Script.
- Never expose private credentials in the frontend.

### Validation Before Deployment

Before finalizing deployment changes:

1. Run the production build.
2. Verify asset paths under the repository subpath.
3. Test React Router navigation.
4. Test direct navigation and page refresh on nested routes.
5. Verify PWA manifest and Service Worker.
6. Test API communication with the deployed Apps Script Web App.
7. Verify installation and basic functionality on mobile devices.

Always account for GitHub Pages hosting limitations when implementing routing, authentication and PWA functionality.
