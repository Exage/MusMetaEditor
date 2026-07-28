/// <reference lib="webworker" />

import MP3Tag from 'mp3tag.js'
import JSZip from 'jszip'
import { parseBlob } from 'music-metadata'
import type { IAudioMetadata } from 'music-metadata'
import {
  MAX_AUDIO_FILE_SIZE,
  MAX_COVER_FILE_SIZE,
  SUPPORTED_AUDIO_FORMATS,
  SUPPORTED_COVER_MIME_TYPES,
} from '@/app/shared/constants'
import type { TrackMetadata } from '@/app/shared/interface'
import { TRACK_METADATA_NUMBER_MAXIMUMS } from '../metadata-limits'
import type {
  AudioProcessingArchiveRequest,
  AudioProcessingArchiveResult,
  AudioProcessingCover,
  AudioProcessingCoverOperation,
  AudioProcessingReadResult,
  AudioProcessingWorkerRequest,
  AudioProcessingWorkerResponse,
  AudioProcessingWriteRequest,
  AudioProcessingWriteResult,
} from './audio-processing.types'

const workerScope = self as DedicatedWorkerGlobalScope

const MAX_COVER_DIMENSION = 500
const COVER_JPEG_QUALITY = 0.82
const METADATA_FIELDS = [
  'title',
  'artist',
  'album',
  'albumArtist',
  'genre',
  'year',
  'trackNumber',
  'totalTracks',
  'discNumber',
  'totalDiscs',
  'comment',
  'composer',
  'copyright',
  'bpm',
  'language',
] as const satisfies ReadonlyArray<keyof TrackMetadata>

class AudioProcessingError extends Error {}

const getFirst = (value?: string[]): string | undefined => value?.[0]

const getFirstCommentText = (
  value?: Array<{
    text?: string
  }>
): string | undefined => value?.find((comment) => comment.text?.trim())?.text

const mapMetadata = (common: IAudioMetadata['common']): TrackMetadata => ({
  title: common.title ?? '',
  artist: common.artist ?? '',
  album: common.album,
  albumArtist: common.albumartist,
  genre: getFirst(common.genre),
  year: common.year,
  trackNumber: common.track.no ?? undefined,
  totalTracks: common.track.of ?? undefined,
  discNumber: common.disk.no ?? undefined,
  totalDiscs: common.disk.of ?? undefined,
  comment: getFirstCommentText(common.comment),
  composer: getFirst(common.composer),
  copyright: common.copyright,
  bpm: common.bpm,
  language: common.language,
})

const detectCoverMimeType = (data: Uint8Array): AudioProcessingCover['mimeType'] | null => {
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return 'image/jpeg'
  }

  if (
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47 &&
    data[4] === 0x0d &&
    data[5] === 0x0a &&
    data[6] === 0x1a &&
    data[7] === 0x0a
  ) {
    return 'image/png'
  }

  if (
    data[0] === 0x52 &&
    data[1] === 0x49 &&
    data[2] === 0x46 &&
    data[3] === 0x46 &&
    data[8] === 0x57 &&
    data[9] === 0x45 &&
    data[10] === 0x42 &&
    data[11] === 0x50
  ) {
    return 'image/webp'
  }

  return null
}

const extractCover = (
  picture?: IAudioMetadata['common']['picture']
): AudioProcessingCover | null => {
  const first = picture?.[0]
  const mimeType = first ? detectCoverMimeType(first.data) : null

  if (!first || !mimeType || !SUPPORTED_COVER_MIME_TYPES.includes(mimeType)) {
    return null
  }

  return {
    mimeType,
    data: first.data.slice().buffer as ArrayBuffer,
  }
}

const validateFile = (file: File): string | null => {
  const hasSupportedMimeType = SUPPORTED_AUDIO_FORMATS.mp3.mimeTypes.includes(
    file.type as (typeof SUPPORTED_AUDIO_FORMATS.mp3.mimeTypes)[number]
  )
  const hasSupportedExtension = SUPPORTED_AUDIO_FORMATS.mp3.extensions.some((extension) =>
    file.name.toLowerCase().endsWith(`.${extension}`)
  )

  if (!hasSupportedMimeType && !hasSupportedExtension) {
    return `"${file.name}" is not a supported audio format`
  }

  if (file.size > MAX_AUDIO_FILE_SIZE) {
    return `"${file.name}" exceeds the 20 MB limit`
  }

  return null
}

const normalizeOptionalText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined
  }

  return value.trim() || undefined
}

const normalizePositiveInteger = (
  value: unknown,
  fieldName: string,
  maximum: number
): number | undefined => {
  if (value === undefined) {
    return undefined
  }

  if (!Number.isSafeInteger(value) || (value as number) <= 0 || (value as number) > maximum) {
    throw new AudioProcessingError(
      `${fieldName} must be a positive integer no greater than ${maximum}`
    )
  }

  return value as number
}

const normalizeMetadata = (metadata: TrackMetadata): TrackMetadata => {
  const normalized: TrackMetadata = {
    title: normalizeOptionalText(metadata.title) ?? '',
    artist: normalizeOptionalText(metadata.artist) ?? '',
    album: normalizeOptionalText(metadata.album),
    albumArtist: normalizeOptionalText(metadata.albumArtist),
    genre: normalizeOptionalText(metadata.genre),
    year: normalizePositiveInteger(metadata.year, 'Year', TRACK_METADATA_NUMBER_MAXIMUMS.year),
    trackNumber: normalizePositiveInteger(
      metadata.trackNumber,
      'Track number',
      TRACK_METADATA_NUMBER_MAXIMUMS.trackNumber
    ),
    totalTracks: normalizePositiveInteger(
      metadata.totalTracks,
      'Total tracks',
      TRACK_METADATA_NUMBER_MAXIMUMS.totalTracks
    ),
    discNumber: normalizePositiveInteger(
      metadata.discNumber,
      'Disc number',
      TRACK_METADATA_NUMBER_MAXIMUMS.discNumber
    ),
    totalDiscs: normalizePositiveInteger(
      metadata.totalDiscs,
      'Total discs',
      TRACK_METADATA_NUMBER_MAXIMUMS.totalDiscs
    ),
    comment: normalizeOptionalText(metadata.comment),
    composer: normalizeOptionalText(metadata.composer),
    copyright: normalizeOptionalText(metadata.copyright),
    bpm: normalizePositiveInteger(metadata.bpm, 'BPM', TRACK_METADATA_NUMBER_MAXIMUMS.bpm),
    language: normalizeOptionalText(metadata.language),
  }

  if (normalized.totalTracks && !normalized.trackNumber) {
    throw new AudioProcessingError('Track number is required when total tracks is set')
  }

  if (
    normalized.trackNumber &&
    normalized.totalTracks &&
    normalized.trackNumber > normalized.totalTracks
  ) {
    throw new AudioProcessingError('Track number cannot exceed total tracks')
  }

  if (normalized.totalDiscs && !normalized.discNumber) {
    throw new AudioProcessingError('Disc number is required when total discs is set')
  }

  if (
    normalized.discNumber &&
    normalized.totalDiscs &&
    normalized.discNumber > normalized.totalDiscs
  ) {
    throw new AudioProcessingError('Disc number cannot exceed total discs')
  }

  return normalized
}

const toArrayBuffer = (buffer: ArrayBuffer | ArrayBufferView): ArrayBuffer => {
  if (buffer instanceof ArrayBuffer) {
    return buffer
  }

  return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength).slice().buffer
}

const formatCountPair = (current?: number, total?: number): string | undefined => {
  if (current === undefined) {
    return undefined
  }

  return total === undefined ? String(current) : `${current}/${total}`
}

const assignTextFrame = (
  frames: Record<string, unknown>,
  frameId: string,
  value?: string | number
) => {
  if (value === undefined || value === '') {
    delete frames[frameId]

    return
  }

  frames[frameId] = String(value)
}

const normalizeApicFormat = (format: string): string => {
  switch (format.toLowerCase()) {
    case 'jpg':
    case 'jpeg':
    case 'image/jpg':
    case 'image/jpeg':
      return 'image/jpeg'
    case 'png':
    case 'image/png':
      return 'image/png'
    case 'webp':
    case 'image/webp':
      return 'image/webp'
    default:
      return format
  }
}

const createSourceApicFrames = (mp3tag: MP3Tag) => {
  const sourceFrames = mp3tag.tags.v2?.APIC ?? mp3tag.tags.v2?.PIC

  return sourceFrames?.map((frame) => ({
    format: normalizeApicFormat(frame.format),
    type: frame.type,
    description: frame.description,
    data: [...frame.data],
  }))
}

const normalizeCoverImage = async (coverFile: File): Promise<ArrayBuffer> => {
  if (coverFile.size > MAX_COVER_FILE_SIZE) {
    throw new AudioProcessingError('Cover exceeds the 5 MB limit')
  }

  if (
    !SUPPORTED_COVER_MIME_TYPES.includes(
      coverFile.type as (typeof SUPPORTED_COVER_MIME_TYPES)[number]
    )
  ) {
    throw new AudioProcessingError('Cover must be a JPEG, PNG, or WebP image')
  }

  const sourceBuffer = await coverFile.arrayBuffer()
  const detectedMimeType = detectCoverMimeType(new Uint8Array(sourceBuffer))

  if (!detectedMimeType || detectedMimeType !== coverFile.type) {
    throw new AudioProcessingError('Cover content does not match its image type')
  }

  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
    throw new AudioProcessingError('This browser cannot normalize cover images')
  }

  let imageBitmap: ImageBitmap

  try {
    imageBitmap = await createImageBitmap(coverFile, { imageOrientation: 'from-image' })
  } catch {
    throw new AudioProcessingError('Failed to decode the replacement cover')
  }

  try {
    if (!imageBitmap.width || !imageBitmap.height) {
      throw new AudioProcessingError('Replacement cover has invalid dimensions')
    }

    const scale = Math.min(
      MAX_COVER_DIMENSION / imageBitmap.width,
      MAX_COVER_DIMENSION / imageBitmap.height,
      1
    )
    const width = Math.max(1, Math.round(imageBitmap.width * scale))
    const height = Math.max(1, Math.round(imageBitmap.height * scale))
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')

    if (!context) {
      throw new AudioProcessingError('This browser cannot process cover images')
    }

    context.fillStyle = 'white'
    context.fillRect(0, 0, width, height)
    context.drawImage(imageBitmap, 0, 0, width, height)

    const blob = await canvas.convertToBlob({
      type: 'image/jpeg',
      quality: COVER_JPEG_QUALITY,
    })
    const outputBuffer = await blob.arrayBuffer()

    if (detectCoverMimeType(new Uint8Array(outputBuffer)) !== 'image/jpeg') {
      throw new AudioProcessingError('Failed to encode the replacement cover')
    }

    return outputBuffer
  } finally {
    imageBitmap.close()
  }
}

type WriteFramesResult = {
  frames: NonNullable<MP3Tag['tags']['v2']>
  replacementCover: ArrayBuffer | null
}

const buildWriteFrames = async (
  sourceMp3Tag: MP3Tag,
  metadata: TrackMetadata,
  coverOperation: AudioProcessingCoverOperation
): Promise<WriteFramesResult> => {
  const frames = {
    ...(sourceMp3Tag.tags.v2 ?? {}),
  } as NonNullable<MP3Tag['tags']['v2']> & Record<string, unknown>

  assignTextFrame(frames, 'TIT2', metadata.title)
  assignTextFrame(frames, 'TPE1', metadata.artist)
  assignTextFrame(frames, 'TALB', metadata.album)
  assignTextFrame(frames, 'TPE2', metadata.albumArtist)
  assignTextFrame(frames, 'TCON', metadata.genre)
  assignTextFrame(frames, 'TYER', metadata.year)
  assignTextFrame(frames, 'TRCK', formatCountPair(metadata.trackNumber, metadata.totalTracks))
  assignTextFrame(frames, 'TPOS', formatCountPair(metadata.discNumber, metadata.totalDiscs))
  assignTextFrame(frames, 'TCOM', metadata.composer)
  assignTextFrame(frames, 'TCOP', metadata.copyright)
  assignTextFrame(frames, 'TBPM', metadata.bpm)
  assignTextFrame(frames, 'TLAN', metadata.language)
  delete frames.TDRC

  if (metadata.comment) {
    frames.COMM = [{ language: 'eng', descriptor: '', text: metadata.comment }]
  } else {
    delete frames.COMM
  }

  delete frames.APIC
  delete frames.PIC

  if (coverOperation.mode === 'keep') {
    const sourceFrames = createSourceApicFrames(sourceMp3Tag)

    if (sourceFrames?.length) {
      frames.APIC = sourceFrames
    }

    return { frames, replacementCover: null }
  }

  if (coverOperation.mode === 'replace') {
    const replacementCover = await normalizeCoverImage(coverOperation.coverFile)

    frames.APIC = [
      {
        format: 'image/jpeg',
        type: 3,
        description: coverOperation.description?.trim() ?? '',
        data: Array.from(new Uint8Array(replacementCover)),
      },
    ]

    return { frames, replacementCover }
  }

  return { frames, replacementCover: null }
}

const buffersEqual = (left: Uint8Array, right: Uint8Array): boolean => {
  if (left.byteLength !== right.byteLength) {
    return false
  }

  for (let index = 0; index < left.byteLength; index += 1) {
    if (left[index] !== right[index]) {
      return false
    }
  }

  return true
}

const metadataMatches = (expected: TrackMetadata, actual: TrackMetadata): boolean =>
  METADATA_FIELDS.every((field) => expected[field] === actual[field])

const coversMatch = (
  expected: IAudioMetadata['common']['picture'],
  actual: IAudioMetadata['common']['picture']
): boolean => {
  if ((expected?.length ?? 0) !== (actual?.length ?? 0)) {
    return false
  }

  return (expected ?? []).every((picture, index) => {
    const outputPicture = actual?.[index]

    if (!outputPicture) {
      return false
    }

    return (
      detectCoverMimeType(picture.data) === detectCoverMimeType(outputPicture.data) &&
      (picture.description ?? '') === (outputPicture.description ?? '') &&
      buffersEqual(picture.data, outputPicture.data)
    )
  })
}

const verifySavedFile = async (
  savedBuffer: ArrayBuffer,
  metadata: TrackMetadata,
  coverOperation: AudioProcessingCoverOperation,
  sourcePictures: IAudioMetadata['common']['picture'],
  replacementCover: ArrayBuffer | null
): Promise<TrackMetadata> => {
  try {
    const reparsed = await parseBlob(new Blob([savedBuffer], { type: 'audio/mpeg' }))
    const savedMp3Tag = new MP3Tag(savedBuffer)

    savedMp3Tag.read()

    if (savedMp3Tag.error || savedMp3Tag.tags.v2Details?.version?.[0] !== 3) {
      throw new Error('Invalid ID3 output')
    }

    const verifiedMetadata = mapMetadata(reparsed.common)

    if (!metadataMatches(metadata, verifiedMetadata)) {
      throw new Error('Metadata mismatch')
    }

    if (coverOperation.mode === 'keep' && !coversMatch(sourcePictures, reparsed.common.picture)) {
      throw new Error('Cover mismatch')
    }

    if (coverOperation.mode === 'remove' && reparsed.common.picture?.length) {
      throw new Error('Cover was not removed')
    }

    if (coverOperation.mode === 'replace') {
      const outputPicture = reparsed.common.picture?.[0]
      const expectedDescription = coverOperation.description?.trim() ?? ''

      if (
        !replacementCover ||
        reparsed.common.picture?.length !== 1 ||
        !outputPicture ||
        detectCoverMimeType(outputPicture.data) !== 'image/jpeg' ||
        (outputPicture.description ?? '') !== expectedDescription ||
        !buffersEqual(outputPicture.data, new Uint8Array(replacementCover))
      ) {
        throw new Error('Replacement cover mismatch')
      }
    }

    return verifiedMetadata
  } catch {
    throw new AudioProcessingError('Generated MP3 failed verification')
  }
}

const writeFile = async (
  request: AudioProcessingWriteRequest
): Promise<AudioProcessingWriteResult> => {
  const metadata = normalizeMetadata(request.metadata)
  const sourceParsed = await parseBlob(request.file)
  const sourceBuffer = await request.file.arrayBuffer()
  const mp3tag = new MP3Tag(sourceBuffer)

  mp3tag.read()

  if (mp3tag.error) {
    throw new AudioProcessingError('Failed to read source MP3 tags')
  }

  const { frames, replacementCover } = await buildWriteFrames(
    mp3tag,
    metadata,
    request.coverOperation
  )

  mp3tag.tags.v2 = frames

  const savedBuffer = toArrayBuffer(
    mp3tag.save({
      strict: false,
      id3v1: { include: false },
      id3v2: {
        include: true,
        version: 3,
        padding: 2048,
        unsupported: false,
        unsynch: false,
        encoding: 'utf-16',
      },
    })
  )

  if (mp3tag.error) {
    throw new AudioProcessingError('Failed to write MP3 metadata')
  }

  const verifiedMetadata = await verifySavedFile(
    savedBuffer,
    metadata,
    request.coverOperation,
    sourceParsed.common.picture,
    replacementCover
  )

  return {
    metadata: verifiedMetadata,
    outputBuffer: savedBuffer,
    cover: replacementCover
      ? {
          mimeType: 'image/jpeg',
          data: replacementCover,
        }
      : null,
  }
}

const createUniqueArchiveEntryName = (fileName: string, usedNames: Set<string>): string => {
  const safeName = fileName.replace(/[\\/:*?"<>|]/g, '_').trim() || 'track.mp3'
  const dotIndex = safeName.lastIndexOf('.')
  const baseName = dotIndex > 0 ? safeName.slice(0, dotIndex) : safeName
  const extension = dotIndex > 0 ? safeName.slice(dotIndex) : ''
  let candidate = safeName
  let suffix = 2

  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${baseName} (${suffix})${extension}`
    suffix += 1
  }

  usedNames.add(candidate.toLowerCase())

  return candidate
}

const createArchive = async (
  request: AudioProcessingArchiveRequest
): Promise<AudioProcessingArchiveResult> => {
  if (request.files.length === 0) {
    throw new AudioProcessingError('There are no modified tracks to download')
  }

  const zip = new JSZip()
  const usedNames = new Set<string>()

  for (const file of request.files) {
    const validationError = validateFile(file)

    if (validationError) {
      throw new AudioProcessingError(validationError)
    }

    zip.file(createUniqueArchiveEntryName(file.name, usedNames), await file.arrayBuffer())
  }

  return {
    // MP3 data is already compressed, so STORE avoids wasting CPU without reducing the archive.
    outputBuffer: await zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' }),
  }
}

workerScope.onmessage = async (event: MessageEvent<AudioProcessingWorkerRequest>) => {
  const request = event.data

  try {
    if (request.type === 'archive') {
      const result = await createArchive(request)
      const message: AudioProcessingWorkerResponse = {
        type: 'success',
        requestType: 'archive',
        jobId: request.jobId,
        result,
      }

      workerScope.postMessage(message, [result.outputBuffer])

      return
    }

    const validationError = validateFile(request.file)

    if (validationError) {
      throw new AudioProcessingError(validationError)
    }

    if (request.type === 'read') {
      const parsed = await parseBlob(request.file)
      const cover = extractCover(parsed.common.picture)
      const result: AudioProcessingReadResult = {
        fileName: request.file.name,
        fileSize: request.file.size,
        mimeType: request.file.type || 'audio/mpeg',
        metadata: mapMetadata(parsed.common),
        cover,
      }
      const message: AudioProcessingWorkerResponse = {
        type: 'success',
        requestType: 'read',
        jobId: request.jobId,
        result,
      }

      workerScope.postMessage(message, cover ? [cover.data] : [])

      return
    }

    const result = await writeFile(request)
    const message: AudioProcessingWorkerResponse = {
      type: 'success',
      requestType: 'write',
      jobId: request.jobId,
      result,
    }

    workerScope.postMessage(
      message,
      result.cover ? [result.outputBuffer, result.cover.data] : [result.outputBuffer]
    )
  } catch (error) {
    const message: AudioProcessingWorkerResponse = {
      type: 'failure',
      jobId: request.jobId,
      error:
        error instanceof AudioProcessingError
          ? error.message
          : request.type === 'read'
            ? 'Failed to read MP3 metadata'
            : request.type === 'write'
              ? 'Failed to write MP3 metadata'
              : 'Failed to create the track archive',
    }

    workerScope.postMessage(message)
  }
}
