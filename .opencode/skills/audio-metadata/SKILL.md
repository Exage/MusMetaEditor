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

Use `mp3tag.js` to write ID3 metadata in that Worker. Preserve the current output policy unless
an explicit compatibility requirement changes it: ID3v2.3, UTF-16, no ID3v1, and 2048 bytes of
padding.

Before replacing or upgrading the writer, verify ID3v2.3 and ID3v2.4 inputs, Unicode fields,
track/disc fields, comments, and APIC cover operations. Do not use `node-id3`, `sharp`, `Buffer`,
or Node-only image APIs in the client-side workflow.

## Metadata rules

`TrackMetadata.title` and `TrackMetadata.artist` are always present as strings but may be empty.
The remaining fields are optional:

- album
- album artist
- genre
- year
- track number
- total tracks
- disc number
- total discs
- comment
- composer
- copyright
- BPM
- language

Cover data is not part of `TrackMetadata`; treat it as a separate cover operation or read result.
Do not invent missing metadata.

Numeric metadata values must be positive safe integers. Year, track/disc numbers, and totals
must not exceed 9999; BPM must not exceed 999. A total requires its corresponding current number,
and a current number must not exceed its total. Validate in both the form and Worker; UI
validation does not replace Worker validation.

## Cover rules

Replacement cover inputs support:

- JPEG
- PNG
- WebP

Replacement cover file limit:

- 5 MB

Validate replacement cover MIME on the main thread and its signature in the Worker. Apply image
orientation, fit within 500 x 500 without enlargement, flatten transparency to white, and encode
the output as JPEG at quality 82. Report a clear error when `OffscreenCanvas` or
`createImageBitmap` is unavailable; do not bypass normalization or upload the image.

Cover write modes have distinct contracts:

- `keep` preserves all original APIC/PIC frames, including their bytes and descriptions.
- `remove` removes all APIC/PIC frames.
- `replace` writes exactly one JPEG front-cover APIC frame.

Embedded cover previews support recognized JPEG, PNG, and WebP signatures. The 5 MB replacement
limit does not apply separately to an existing embedded cover; the containing MP3 is subject to
the audio file limit.

## File limits

Audio file limit:

- 20 MB

Batch limits:

- 20 audio files
- 200 MB total selected input

The batch limit is a client memory policy, not a server-upload allowance. Process audio files
sequentially.

Generate batch ZIP files in the Worker with `jszip` and `STORE` compression because MP3 is
already compressed. Sanitize entry names and resolve collisions case-insensitively with numeric
suffixes. Do not retain the resulting archive buffer in React state.

## Browser Worker workflow

Keep MP3 processing in `app/screens/<screen>/workers/audio-processing.worker.ts`. The main-thread
worker client owns low-level Worker creation, one pending job, message correlation, cancellation
by termination/recreation, errors, and disposal. It must not parse or write audio itself.

Read metadata and embedded cover data from one `parseBlob` result. Return cover bytes as an `ArrayBuffer` and create the preview `Blob`/object URL on the main thread.

Transfer buffers instead of copying them where possible. Never retain generated output buffers in React state. Revoke preview object URLs when they are superseded, removed, or unmounted.

The current worker client is single-flight. The screen hook owns the client instance, serializes
the read queue, and prevents overlapping read, write, and archive operations.

## Validation and privacy

Use two validation layers. Perform lightweight count, size, MIME, and extension checks before
queueing on the main thread. Validate file contents, metadata invariants, and cover signatures in
the Worker. Accept an MP3 candidate when its MIME type or `.mp3` extension is supported because
browser MIME values can be empty; successful parsing determines final validity. Treat parsed
metadata as untrusted text and do not render it as HTML.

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
- Every generated MP3 is re-read and its metadata and cover operation are verified before the
  Worker returns it to the main thread.
