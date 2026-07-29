---
name: api-routes
description: Use when creating or changing Next.js API route handlers, route.ts files, API response types, or client API request wrappers in MusMetaEdit.
---

# Skill: API routes

Use this skill when creating or changing Next.js API route handlers or client API request wrappers.

## Goal

Keep future API routes explicit, readable, and aligned with the project structure.

There are currently no executable API routes and no `app/shared/api/` layer. Create them only
for an approved server feature. Selected MP3 files, embedded covers, file names, tag values, and
generated archives remain local to the browser; never proxy them through a Route Handler or
Vercel Function.

## Location

API route handlers live in:

```txt
app/(api)/api/<segments>/route.ts
```

The `(api)` route group does not affect the URL path. Choose segments from the endpoint URL;
do not require an artificial feature/action pair.

## Route handler responsibilities

A route handler should:

- accept the request,
- parse request data,
- validate authentication, parameters, and request data,
- call focused server-side utilities,
- return a clear response.

A route handler should not become a large place for unrelated business logic.

## Types

If request or response contracts are shared with a browser caller, put them in:

```txt
app/shared/api/types/
```

Rules:

- Shared response body types must not depend on `NextResponse`.
- Route handlers may use `NextResponse<...>` locally.
- Do not change an existing public response shape unless the task explicitly requires it.

## Client API functions

If an endpoint has a browser caller, put its request function in:

```txt
app/shared/api/requests/
```

Rules:

- Keep endpoint functions explicit.
- Do not create a generic overloaded API client for one or two endpoints.
- UI code should call request functions, not `fetch` directly, when the endpoint already has a request wrapper.
- A screen hook imports the request function; components receive its state and callbacks. Never
  import a Route Handler or server-only dependency into frontend code.

The intended connection is:

```txt
screen hook -> app/shared/api/requests/<endpoint>.ts -> fetch('/api/<segments>')
            -> app/(api)/api/<segments>/route.ts
```

## Error handling

Validate endpoint-specific input explicitly and return a clear status and response body for
invalid requests. Handle expected server failures without exposing internal implementation
details.

Do not leak internal stack traces to the client.

## Local audio boundary

Local audio-processing limits and format contracts belong to the `audio-metadata` skill, not to
an HTTP request contract. Do not create API validation or request wrappers for the browser-only
MP3 workflow.

## Before finishing

Check:

- The route lives under `app/(api)/api/`.
- The URL path is correct.
- Validation is explicit.
- Server-only utilities stay server-only.
- Shared response types do not import `NextResponse`.
- Client request wrappers are updated when needed.
- The route does not proxy local audio-processing input or output.
