---
name: project-structure
description: Use when deciding where MusMetaEdit files should live, moving code between folders, or preserving app, screens, shared, API, and Web Worker structure.
---

# Skill: Project structure

Use this skill when deciding where new code should live or when moving existing code between folders.

## Goal

Place files according to the MusMetaEdit project structure and avoid accidental architecture drift.

## Project layout

```txt
app/
  (web)/                 # browser routes
  (api)/api/             # future Route Handlers, currently absent
  screens/               # screen-level UI
  shared/
    api/                 # future requests, contracts, and API helpers; currently absent
    components/          # reusable UI components
    constants/           # shared constants
    interface/           # domain interfaces
    utils/               # shared utilities
```

There are currently no API routes and no `app/shared/api/` layer. Create them only for the first
approved server feature that needs them.

## Browser routes

Browser pages live in:

```txt
app/(web)/page.tsx
app/(web)/<route>/page.tsx
```

The first path is the root route; the second is for non-root routes.

Rules:

- `page.tsx` must stay minimal.
- `page.tsx` should only import and render the matching screen component.
- Do not put screen JSX, state, effects, or business logic directly into `page.tsx`.

Example:

```tsx
import { HelpScreen } from '@/app/screens/help'

export default function HelpPage() {
  return <HelpScreen />
}
```

## Screens

Screen code lives in:

```txt
app/screens/<screen-name>/
```

Default screen structure:

```txt
app/screens/<screen-name>/
  index.ts
  <screen-name>.component.tsx
  <screen-name>.hook.ts
```

Start with `index.ts` and `<screen-name>.component.tsx`. Add `<screen-name>.hook.ts` only when the
screen has state, callbacks, or side effects.

Use:

- `<screen-name>.component.tsx` for JSX and screen layout.
- `<screen-name>.hook.ts` for state, callbacks, side effects, and screen logic.
- `components/` only for UI parts used by this screen.
- `lib/` only for pure helpers used by this screen.
- `workers/` only for browser Worker entry points, their client bridge, and their message types.

Screen component names must use the `Screen` suffix, for example `HomeScreen` or `HelpScreen`.

Do not create `components/`, `lib/`, `workers/`, or separate types/constants files by default.
Create them only when the screen actually grows.

Create `workers/` when the screen has genuine CPU-heavy or binary browser work. Keep `*.worker.ts`, `*.worker-client.ts`, and worker message types together there. Do not move a screen-specific Worker into `app/shared/` without a second real consumer.

## API routes

Future API route handlers live in:

```txt
app/(api)/api/<segments>/route.ts
```

The number of segments follows the endpoint URL; a feature/action pair is not mandatory.

Route handlers should:

- parse request data,
- validate inputs,
- call focused server-side utilities,
- return clear API responses.

Do not put large unrelated business logic directly inside the route handler.

## Shared API

When the first endpoint needs a browser caller, create its request functions in:

```txt
app/shared/api/requests/
```

API request and response types live in:

```txt
app/shared/api/types/
```

Create small internal API helpers in the following folder only when real duplication appears:

```txt
app/shared/api/lib/
```

Rules:

- Keep endpoint functions explicit.
- Each endpoint function should call `fetch` directly with its route, method, and body.
- Do not introduce a broad generic API client unless several endpoints prove that the duplication is real.
- UI code should import endpoint functions from `requests/`, not from low-level helpers.
- Shared API response body types must not depend on `NextResponse`.

Connect a future endpoint to the frontend through this dependency direction:

```txt
screen hook -> app/shared/api/requests/<endpoint>.ts -> fetch('/api/<segments>')
            -> app/(api)/api/<segments>/route.ts
```

Frontend code must not import Route Handlers or server-only dependencies directly.

Do not create this API layer for local MP3 processing.

## Shared components

Reusable UI components live in:

```txt
app/shared/components/
```

Keep screen-specific UI in `app/screens/<screen-name>/components/`. Shared component files and
folders use `kebab-case`; established non-trivial components use an `index.ts` barrel and a
`<name>.component.tsx` implementation. Do not promote a component to shared without a real
cross-screen or application-wide use.

## Shared utilities

Shared utilities live in:

```txt
app/shared/utils/
```

Only put code here when it is truly reusable across features.

Do not add feature-specific helpers to `app/shared/utils/` just because they are pure functions.

## Imports

- Use the `@/` alias for project imports.
- `@/` maps to the project root, not to `src/`.
- Do not include `.ts` or `.tsx` extensions in static imports.
- A Worker entry URL such as `new URL('./audio-processing.worker.ts', import.meta.url)` is an
  explicit exception.
- Follow existing import style in nearby files.

## Before finishing

Check:

- New files are in the correct folder.
- `page.tsx` files are minimal.
- Screen folders were not overbuilt too early.
- Shared folders contain only actually shared code.
- API types and route handlers are separated correctly when an API exists.
