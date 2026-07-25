---
name: audio-metadata
description: Use when reading, writing, validating, or transforming MP3 metadata, ID3 tags, audio files, covers, browser Web Worker processing, file limits, or music-metadata code.
---

# Skill: Audio metadata

Use this skill when reading, writing, validating, or transforming audio metadata.

## Goal

Handle MP3 metadata safely without pretending that other audio formats are supported.

## Current scope

MusMetaEdit currently supports MP3 only.

Supported audio MIME types:

- `audio/mpeg`
- `audio/mp3`

Do not add FLAC, M4A, WAV, or other formats unless the task explicitly asks for it.

## Libraries

Use `music-metadata` `parseBlob(file)` to read browser `File` objects in the audio-processing Worker.

Use a browser-compatible ID3 writer selected by a compatibility proof of concept to write metadata in that Worker. Do not use `node-id3`, `sharp`, `Buffer`, or Node-only image APIs in the client-side workflow.

Before selecting or replacing the writer, verify ID3v2.3 and ID3v2.4 inputs, Unicode fields, track/disc fields, comments, and APIC cover operations.

## Metadata rules

Metadata fields should be treated as optional unless the UI or API contract requires otherwise.

Common fields:

- title
- artist
- album
- year
- genre
- track number
- cover

Do not invent missing metadata.

## Cover rules

Supported cover formats:

- JPEG
- PNG
- WebP

Cover file limit:

- 5 MB

When writing cover metadata, preserve or set correct MIME information when possible.

For replacement covers, preserve the current output policy where browser support allows it: apply orientation, fit within 500 x 500 without enlargement, flatten transparency to white, and encode JPEG at quality 82. Run this work in the Worker with browser image APIs. Report a clear error when a required browser API is unavailable; do not fall back to uploading the image.

## File limits

Audio file limit:

- 20 MB

Batch limits:

- 20 audio files
- 200 MB total selected input

The batch limit is a client memory policy, not a server-upload allowance. Process files sequentially and define an explicitly tested archive policy before generating batch ZIP output.

## Browser Worker workflow

Keep MP3 processing in `app/screens/<screen>/workers/audio-processing.worker.ts`. The main-thread worker client may manage messages, progress, cancellation, and disposal, but it must not parse or write audio itself.

Read metadata and embedded cover data from one `parseBlob` result. Return cover bytes as an `ArrayBuffer` and create the preview `Blob`/object URL on the main thread.

Transfer buffers instead of copying them where possible. Never retain generated output buffers in React state. Revoke preview object URLs when they are superseded, removed, or unmounted.

## Validation and privacy

Validate audio and cover count, size, supported type, and cover signature before queueing work. Treat parsed metadata as untrusted text and do not render it as HTML.

Do not send file data, cover bytes, filenames, or tag values to APIs, analytics, or logs.

## Error behavior

Return clear per-track errors for:

- missing audio file,
- unsupported audio format,
- invalid metadata values,
- unsupported cover format,
- oversized audio file,
- oversized cover file,
- metadata read/write failure.

Do not expose raw worker stack traces in the UI.

## Before finishing

Check:

- MP3 remains the only supported audio format unless explicitly changed.
- File size limits are respected.
- Cover formats are validated.
- One file at a time is processed outside the UI thread.
- No Node-only code is exposed to the client bundle.
- Object URLs and worker resources are released.
- Generated output is re-read during compatibility verification.
