---
name: client-server-boundary
description: Use when working with server-only code, client imports, shared utility barrels, API routes, Web Workers, browser file APIs, Node-only modules, Buffer, node-id3, or browser bundle safety.
---

# Skill: Client/server boundary

Use this skill when moving code into shared utilities, adding imports, working with API routes, Web Workers, browser file APIs, or Node-only modules.

## Goal

Keep server-only code out of client bundles and avoid accidental imports from Client Components.

## Server-only code

Server-only code includes anything using:

- Node built-ins such as `node:fs`, `node:path`, `fs`, or `path`
- `Buffer`
- `node-id3`
- `sharp`
- server secrets
- server runtime assumptions
- direct file-system access
- metadata writing that depends on Node-only packages

Server-only utility files must start with:

```ts
import 'server-only'
```

## Shared utility barrel rule

`app/shared/utils/index.ts` is not automatically safe.

Only export browser-safe or universal utilities from:

```txt
app/shared/utils/index.ts
```

Do not export server-only utilities from the shared barrel.

Server-only utilities must be imported directly from their file path. There are currently no
server-only utilities in `app/`; do not create placeholder folders or exports for them.

Client and Worker reachability is transitive. Before adding an export, inspect the module's full
import graph, not only whether that file contains `'use client'`.

## Browser Worker code

Selected MP3 files are processed locally. Client Components must not upload selected audio, embedded covers, or generated archives to API routes.

Keep a screen-owned worker in `app/screens/<screen>/workers/`. Use a separate `*.worker.ts` entry
point and a `*.worker-client.ts` main-thread bridge. The bridge may create and terminate a Worker,
correlate `jobId` messages, cancel work, and dispose resources; it must not contain audio parsing
or writing logic.

Worker code may use browser APIs such as `File`, `Blob`, `ArrayBuffer`, `Worker`, and browser image APIs. It must not import Node-only code, secrets, API routes, or server-only utilities. Do not export worker entry points from `app/shared/utils/index.ts`.

Transfer binary data between the worker and the UI where possible. The UI must revoke `blob:` preview URLs and dispose the worker when the owning screen unmounts.

## Before moving code to shared utilities

Ask:

- Can this code run in the browser?
- Does it import Node-only modules?
- Does it use `Buffer`, file-system APIs, secrets, or server runtime assumptions?
- Can a Client Component or Worker reach it directly or transitively?

If the answer is uncertain, keep the code close to its server owner and import it directly from
its server-only file.

## API route rule

There are currently no API routes or client API request functions. When an approved server
feature adds an endpoint, its route may call server-only utilities.

For features that require a server endpoint, client-side code must call API endpoints through functions in:

```txt
app/shared/api/requests/
```

Client-side code must not directly import server-only utilities. Local audio processing uses the
screen worker client directly and must never be redirected through a request wrapper.

## Before finishing

Check:

- Server-only files include `import 'server-only'`.
- Server-only utilities are not exported from `app/shared/utils/index.ts`.
- Client Components do not import Node-only code.
- Shared barrels expose only browser-safe or universal code.
- Selected MP3 files do not pass through API routes.
- Worker code has a separate entry point and is disposed by its owner.
