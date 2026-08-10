<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

# MusMetaEdit — audio metadata editor

Next.js 16 App Router + React 19.2, Tailwind CSS v4 (`@tailwindcss/postcss`), TypeScript strict.

## Commands

```
npm run dev         # dev server on :3000
npm run build       # production build
npm run start       # production server after npm run build
npm run lint        # ESLint (flat config) — run before committing
npm run format      # Prettier (no semis, single quotes, trailing commas es5, print 100)
npm run format:check
```

Prefer `lint` then `format:check` before committing. No test framework exists — do not attempt to run tests.

## Project layout

```
app/
  globals.css
  layout.tsx                      # root layout
  (web)/
    page.tsx                      # homepage route
  (api)/
    api/
      <segments>/
        route.ts                  # future API route handler
  screens/
    some-screen/
      index.ts
      some-screen.component.tsx   # component name: SomeScreen
      some-screen.hook.ts         # optional: state, callbacks, and effects
      components/                 # optional
      lib/                        # optional
      workers/                    # optional
        some-feature.worker.ts
        some-feature.worker-client.ts
        some-feature.types.ts
  shared/
    api/                          # future client API layer
      requests/                   # frontend endpoint functions
      types/                      # shared request/response contracts
      lib/                        # internal API helpers
    components/
    constants/
    interface/
    utils/
```

There are currently no executable API routes and no `app/shared/api/` layer. If a future
server feature requires HTTP endpoints, follow the `api-routes` skill and the future API
conventions below.

## Key constraints

- **Only MP3 is supported**. FLAC in `audio-formats.ts` is commented out. Adding a format
  requires generalizing every MP3/ID3-specific parser, writer, MIME type, file name, output,
  verification, and UI assumption; it also requires a browser-compatible writer for that
  format.
- File limits: 20 MB per audio file, 20 audio files, 200 MB total selected input, and 5 MB per
  replacement cover. Replacement covers must be JPEG, PNG, or WebP.
- `@/` path alias maps to project root (not `src/`).
- No `.ts`/`.tsx` extensions on static imports — `moduleResolution: "bundler"` handles it.
  A Worker entry URL such as `new URL('./audio-processing.worker.ts', import.meta.url)` is an
  explicit exception.
- Application source files and folders under `app/` use `kebab-case`. Conventional root
  documentation and configuration file names are exempt.
- Single-track editing is implemented. Album metadata editing is currently a placeholder and
  must not be treated as a completed workflow.

## Client-side audio processing

- MP3 metadata reading and writing run locally in the browser. Do not send selected MP3 files,
  embedded covers, file names, tag values, or generated archives through Next.js API routes,
  analytics, logs, or Vercel Functions.
- Parsing, ID3 writing, cover normalization, output verification, and ZIP generation run in a
  Web Worker. Process one audio file at a time.
- The main thread owns React state, queue serialization, lightweight pre-validation, file
  references, object URLs, and download initiation. It must not parse or write MP3 data.
- Keep worker code local to the owning screen in `app/screens/<screen>/workers/`:

  ```
  workers/
    audio-processing.worker.ts         # worker entry point and audio processing only
    audio-processing.worker-client.ts  # main-thread message bridge and worker lifecycle
    audio-processing.types.ts          # request and response contracts
  ```

- `audio-processing.worker.ts` must stay a separate Worker entry point. Do not generate workers from inline strings or Blob URLs.
- The worker client owns low-level Worker creation, `postMessage`, one pending job, `jobId`
  correlation, errors, cancellation by termination/recreation, and disposal. It must not
  contain MP3 processing logic or React state.
- The screen hook owns the worker-client instance, queue, operation state, and mutual exclusion
  between read, write, and archive jobs. The current worker client is single-flight.
- Transfer `ArrayBuffer` values between the worker and main thread when possible. Do not retain generated MP3 bytes in React state.
- Use `Blob` object URLs for cover previews and revoke every URL when a cover is replaced, a track is removed, or the screen unmounts. Do not use base64 for cover previews.
- Browser and worker code must not import `node-id3`, `sharp`, `Buffer`, `server-only`, Node built-ins, secrets, or server-only utilities.

## Skills

Project-specific OpenCode skills live under `.opencode/skills/<name>/SKILL.md`.

Use these skills when relevant:

- `code-organization` — for code structure, refactoring, function extraction, naming, comments, and avoiding unnecessary abstraction.
- `project-structure` — when deciding where files should live.
- `client-server-boundary` — when working with server-only code, shared utilities, barrels, or client imports.
- `api-routes` — when creating or changing API route handlers and client API request wrappers.
- `screens` — when creating or changing browser routes, screens, hooks, and screen-local components.
- `audio-metadata` — when reading, writing, validating, or transforming MP3 metadata and covers.

If several skills match the task, use all relevant skills before editing code.
Do not ignore skills when the task touches their area.

## Future API conventions

No API layer currently exists. Create these folders only when the first approved server feature
needs them:

```
app/shared/api/
  requests/  # exported direct endpoint functions
  types/     # request body, response body, and shared API response types
  lib/       # internal helpers for response parsing, errors, and file downloads
```

Rules:

- Route handlers live under `app/(api)/api/<segments>/route.ts`; the `(api)` route group does not
  affect the URL.
- Keep endpoint functions in `requests/` explicit: each function should call `fetch` directly with its route, method, and body.
- Do not reintroduce a broad generic API client for request construction unless multiple endpoints prove the duplication is real.
- Shared API response body types belong in `types/` and must not depend on `NextResponse`.
- Route handlers may type their return values with `NextResponse<...>` locally, using shared response body types from `app/shared/api/types`.
- Put only small reusable implementation helpers in `lib/`, such as parsing JSON API responses, extracting error messages, or parsing downloaded file metadata.
- UI code should import endpoint functions from `requests/`, not from low-level helpers.
- The frontend connection flow is: a screen hook imports a function from `requests/`; that
  function calls `fetch('/api/<segments>')`; the matching Route Handler validates the request and
  returns a shared response body type. Client code must never import a Route Handler or its
  server-only dependencies directly.
- This API layer is not used for local MP3 processing. Do not create a request wrapper solely to proxy selected audio files through a server route.

## Pages / screens structure

The root browser route lives in `app/(web)/page.tsx`; non-root routes live in
`app/(web)/<route>/page.tsx`. A page file must only import and render its screen component from
`app/screens/`.

### File naming convention inside a screen folder

```
app/screens/<name>/
  index.ts              # barrel export of the screen component
  <name>.component.tsx  # main screen component (exported as named function)
  <name>.hook.ts        # custom hooks (state, callbacks, side effects)
  components/           # optional: smaller UI components used only by this screen
  lib/                  # optional: pure utility functions
  workers/              # optional: Worker entry point, client bridge, and message types
  other files           # optional: types, constants, helpers when the screen grows
```

### Example for `/help`

```
app/
  (web)/
    help/
      page.tsx          # import { HelpScreen } from '@/app/screens/help'; export default ...
  screens/
    help/
      index.ts
      help.component.tsx
      help.hook.ts
      components/
        help-header/
          index.ts
          help-header.component.tsx
        faq-list/
          index.ts
          faq-list.component.tsx
      lib/
        help.utils.ts
```

Rules:

- `page.tsx` never contains JSX beyond `<ScreenComponent />`.
- Screen component names use the `Screen` suffix, for example `HomeScreen` or `HelpScreen`.
- Hooks without JSX live in `.ts`, not `.tsx`.
- Screen hooks use the `Hook` suffix in the function name, for example `useHomeScreenHook` or `useHelpScreenHook`.
- Keep the default screen structure minimal: start with `index.ts` and
  `<name>.component.tsx`. Add `<name>.hook.ts` only when the screen has state, callbacks, or side
  effects.
- Put small local types directly in the component or hook when that keeps the file clearer.
- `components/`, `lib/`, and any extra files are optional — create them only when the screen grows.
- Existing non-trivial local components use
  `components/<name>/index.ts` and `components/<name>/<name>.component.tsx`. Do not create a folder
  and barrel for a component too small to justify extraction.
- Put a browser Worker in `workers/`, not `lib/`. The worker client owns the low-level Worker
  lifecycle; the screen hook owns and disposes the client. Screen components never instantiate a
  Worker directly.
- If you add code comments, write them in English only.
- `app/shared/utils/index.ts` is a shared barrel, but it is not automatically safe for Client Components.
- Only add universal or browser-safe utilities to `app/shared/utils/index.ts`.
- Do not add server-only utilities to the barrel. Server-only includes anything using Node-only modules or APIs such as `fs`, `path`, `node-id3`, `Buffer`, secrets, or server runtime assumptions.
- Mark server-only utility files with `import 'server-only'`.
- Server-only utilities must be imported directly from their file path, not through the barrel.
- Before adding a new export to `app/shared/utils/index.ts`, check whether that module can safely end up in a client bundle. If not, keep it out of the barrel.
