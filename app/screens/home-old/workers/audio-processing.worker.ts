/// <reference lib="webworker" />

import MP3Tag from 'mp3tag.js'
import { parseBlob } from 'music-metadata'
import type { IAudioMetadata } from 'music-metadata'
import type { TrackMetadata } from '@/app/shared/interface'
import type {
  AudioProcessingCoverMimeType,
  AudioProcessingCoverOperation,
  AudioProcessingCoverSummary,
  AudioProcessingObservedId3Version,
  AudioProcessingReadRequest,
  AudioProcessingReadResult,
  AudioProcessingWorkerRequest,
  AudioProcessingWorkerResponse,
  AudioProcessingWriteRequest,
} from './audio-processing.types'

const workerScope = self as DedicatedWorkerGlobalScope

const TRACKED_FRAME_IDS = [
  'TIT2',
  'TPE1',
  'TALB',
  'TPE2',
  'TCON',
  'TYER',
  'TDRC',
  'TRCK',
  'TPOS',
  'COMM',
  'TCOM',
  'TCOP',
  'TBPM',
  'TLAN',
  'APIC',
  'PIC',
] as const

const getFirst = (value?: string[]): string | undefined => value?.[0]

const getFirstCommentText = (
  value?: Array<{
    text?: string
  }>
): string | undefined => value?.find((comment) => comment.text?.trim())?.text

const normalizeCoverMimeType = (format?: string): AudioProcessingCoverMimeType | undefined => {
  switch (format?.toLowerCase()) {
    case 'image/jpeg':
    case 'image/jpg':
      return 'image/jpeg'
    case 'image/png':
      return 'image/png'
    case 'image/webp':
      return 'image/webp'
    default:
      return undefined
  }
}

const mapMetadata = (metadata: IAudioMetadata['common']): TrackMetadata => ({
  title: metadata.title ?? '',
  artist: metadata.artist ?? '',
  album: metadata.album,
  albumArtist: metadata.albumartist,
  genre: getFirst(metadata.genre),
  year: metadata.year,
  trackNumber: metadata.track.no ?? undefined,
  totalTracks: metadata.track.of ?? undefined,
  discNumber: metadata.disk.no ?? undefined,
  totalDiscs: metadata.disk.of ?? undefined,
  comment: getFirstCommentText(metadata.comment),
  composer: getFirst(metadata.composer),
  copyright: metadata.copyright,
  bpm: metadata.bpm,
  language: metadata.language,
})

const toObservedVersion = (value?: Array<number>): AudioProcessingObservedId3Version => {
  switch (value?.[0]) {
    case 2:
      return '2.2'
    case 3:
      return '2.3'
    case 4:
      return '2.4'
    default:
      return value ? 'unknown' : 'none'
  }
}

const createCoverSummary = (picture?: {
  data: Uint8Array
  format?: string
  description?: string
}): AudioProcessingCoverSummary | null => {
  if (!picture) {
    return null
  }

  return {
    mimeType: normalizeCoverMimeType(picture.format),
    description: picture.description,
    byteLength: picture.data.byteLength,
    data: new Uint8Array(picture.data).buffer,
  }
}

const createObservedFrameIds = (mp3tag: MP3Tag): string[] => {
  const v2Tags = mp3tag.tags.v2

  if (!v2Tags) {
    return []
  }

  return TRACKED_FRAME_IDS.filter((frameId) => Boolean(v2Tags[frameId]))
}

const toArrayBuffer = (buffer: ArrayBuffer | ArrayBufferView): ArrayBuffer => {
  if (buffer instanceof ArrayBuffer) {
    return buffer
  }

  return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength).slice().buffer
}

const formatCountPair = (current?: number, total?: number) => {
  if (!current && !total) {
    return undefined
  }

  if (!total) {
    return String(current)
  }

  return `${current ?? ''}/${total}`
}

const deleteFrame = (frames: Record<string, unknown>, frameId: string) => {
  delete frames[frameId]
}

const assignTextFrame = (
  frames: Record<string, unknown>,
  frameId: string,
  value?: string | number
) => {
  const normalizedValue = typeof value === 'string' ? value.trim() : value

  if (normalizedValue === undefined || normalizedValue === '') {
    deleteFrame(frames, frameId)

    return
  }

  frames[frameId] = String(normalizedValue)
}

const createApicFramesFromSource = (mp3tag: MP3Tag) => {
  const v2Tags = mp3tag.tags.v2
  const sourceApic = v2Tags?.APIC ?? v2Tags?.PIC

  if (!sourceApic?.length) {
    return undefined
  }

  return sourceApic.map((frame) => ({
    format: frame.format,
    type: frame.type,
    description: frame.description,
    data: [...frame.data],
  }))
}

const MAX_COVER_DIMENSION = 500
const COVER_JPEG_QUALITY = 0.82

const normalizeCoverImage = async (
  coverFile: File
): Promise<{ buffer: ArrayBuffer; mimeType: string }> => {
  const canNormalize =
    typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined'

  if (!canNormalize) {
    const rawBuffer = await coverFile.arrayBuffer()

    return { buffer: rawBuffer, mimeType: coverFile.type }
  }

  const imageBitmap = await createImageBitmap(coverFile)
  const canvas = new OffscreenCanvas(MAX_COVER_DIMENSION, MAX_COVER_DIMENSION)
  const context = canvas.getContext('2d')

  if (!context) {
    const rawBuffer = await coverFile.arrayBuffer()

    return { buffer: rawBuffer, mimeType: coverFile.type }
  }

  const scale = Math.min(
    MAX_COVER_DIMENSION / imageBitmap.width,
    MAX_COVER_DIMENSION / imageBitmap.height,
    1
  )
  const width = Math.round(imageBitmap.width * scale)
  const height = Math.round(imageBitmap.height * scale)
  const x = Math.round((MAX_COVER_DIMENSION - width) / 2)
  const y = Math.round((MAX_COVER_DIMENSION - height) / 2)

  context.fillStyle = 'white'
  context.fillRect(0, 0, MAX_COVER_DIMENSION, MAX_COVER_DIMENSION)
  context.drawImage(imageBitmap, x, y, width, height)

  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: COVER_JPEG_QUALITY })
  const buffer = await blob.arrayBuffer()

  imageBitmap.close()

  return { buffer, mimeType: 'image/jpeg' }
}

const createReplacementApicFrames = async (coverFile: File, description?: string) => {
  const { buffer, mimeType } = await normalizeCoverImage(coverFile)

  return [
    {
      format: mimeType,
      type: 3,
      description: description?.trim() ?? '',
      data: Array.from(new Uint8Array(buffer)),
    },
  ]
}

const buildWriteFrames = async (
  sourceMp3Tag: MP3Tag,
  metadata: TrackMetadata,
  outputVersion: 3 | 4,
  coverOperation: AudioProcessingCoverOperation
) => {
  const nextFrames: Record<string, unknown> = {
    ...(sourceMp3Tag.tags.v2 ?? {}),
  }

  assignTextFrame(nextFrames, 'TIT2', metadata.title)
  assignTextFrame(nextFrames, 'TPE1', metadata.artist)
  assignTextFrame(nextFrames, 'TALB', metadata.album)
  assignTextFrame(nextFrames, 'TPE2', metadata.albumArtist)
  assignTextFrame(nextFrames, 'TCON', metadata.genre)
  assignTextFrame(nextFrames, 'TRCK', formatCountPair(metadata.trackNumber, metadata.totalTracks))
  assignTextFrame(nextFrames, 'TPOS', formatCountPair(metadata.discNumber, metadata.totalDiscs))
  assignTextFrame(nextFrames, 'TCOM', metadata.composer)
  assignTextFrame(nextFrames, 'TCOP', metadata.copyright)
  assignTextFrame(nextFrames, 'TBPM', metadata.bpm)
  assignTextFrame(nextFrames, 'TLAN', metadata.language)

  if (outputVersion === 4) {
    deleteFrame(nextFrames, 'TYER')
    assignTextFrame(nextFrames, 'TDRC', metadata.year)
  } else {
    deleteFrame(nextFrames, 'TDRC')
    assignTextFrame(nextFrames, 'TYER', metadata.year)
  }

  if (metadata.comment?.trim()) {
    nextFrames.COMM = [
      {
        language: 'eng',
        descriptor: '',
        text: metadata.comment.trim(),
      },
    ]
  } else {
    deleteFrame(nextFrames, 'COMM')
  }

  deleteFrame(nextFrames, 'APIC')
  deleteFrame(nextFrames, 'PIC')

  if (coverOperation.mode === 'keep') {
    const sourceApicFrames = createApicFramesFromSource(sourceMp3Tag)

    if (sourceApicFrames?.length) {
      nextFrames.APIC = sourceApicFrames
    }
  }

  if (coverOperation.mode === 'replace') {
    nextFrames.APIC = await createReplacementApicFrames(
      coverOperation.coverFile,
      coverOperation.description
    )
  }

  return nextFrames
}

const readFile = async (
  request: AudioProcessingReadRequest
): Promise<AudioProcessingReadResult> => {
  const parsed = await parseBlob(request.file)
  const fileBuffer = await request.file.arrayBuffer()
  const mp3tag = new MP3Tag(fileBuffer)

  mp3tag.read()

  if (mp3tag.error) {
    throw new Error(mp3tag.error)
  }

  return {
    trackId: request.trackId,
    metadata: mapMetadata(parsed.common),
    id3Version: toObservedVersion(mp3tag.tags.v2Details?.version),
    presentFrameIds: createObservedFrameIds(mp3tag),
    cover: createCoverSummary(parsed.common.picture?.[0]),
  }
}

const saveTags = async (request: AudioProcessingWriteRequest): Promise<ArrayBuffer> => {
  const sourceBuffer = await request.file.arrayBuffer()
  const mp3tag = new MP3Tag(sourceBuffer)

  mp3tag.read()

  if (mp3tag.error) {
    throw new Error(mp3tag.error)
  }

  mp3tag.tags.v2 = await buildWriteFrames(
    mp3tag,
    request.metadata,
    request.outputVersion,
    request.coverOperation
  )

  const savedBuffer = toArrayBuffer(
    mp3tag.save({
      strict: request.strict ?? false,
      id3v1: {
        include: false,
      },
      id3v2: {
        include: true,
        version: request.outputVersion,
        padding: 2048,
        unsupported: request.includeUnsupported ?? false,
      },
    })
  )

  if (mp3tag.error) {
    throw new Error(mp3tag.error)
  }

  return savedBuffer
}

const verifySavedFile = async (savedBuffer: ArrayBuffer, fileName: string, fileType: string) => {
  const outputFile = new File([savedBuffer], fileName, {
    type: fileType || 'audio/mpeg',
  })
  const reparsed = await parseBlob(outputFile)
  const savedMp3Tag = new MP3Tag(savedBuffer)

  savedMp3Tag.read()

  if (savedMp3Tag.error) {
    throw new Error(savedMp3Tag.error)
  }

  return {
    metadata: mapMetadata(reparsed.common),
    id3Version: toObservedVersion(savedMp3Tag.tags.v2Details?.version),
    presentFrameIds: createObservedFrameIds(savedMp3Tag),
    cover: createCoverSummary(reparsed.common.picture?.[0]),
  }
}

const postMessage = (message: AudioProcessingWorkerResponse, transfer: Transferable[] = []) => {
  workerScope.postMessage(message, transfer)
}

workerScope.onmessage = async (event: MessageEvent<AudioProcessingWorkerRequest>) => {
  const request = event.data

  try {
    postMessage({
      type: 'progress',
      jobId: request.jobId,
      trackId: request.trackId,
      stage: 'reading-source',
    })

    if (request.type === 'read') {
      const result = await readFile(request)
      const transferables: Transferable[] = result.cover?.data ? [result.cover.data] : []

      postMessage(
        {
          type: 'success',
          requestType: 'read',
          jobId: request.jobId,
          trackId: request.trackId,
          result,
        },
        transferables
      )

      return
    }

    postMessage({
      type: 'progress',
      jobId: request.jobId,
      trackId: request.trackId,
      stage: 'loading-binary',
    })

    postMessage({
      type: 'progress',
      jobId: request.jobId,
      trackId: request.trackId,
      stage: 'writing-tags',
    })

    const savedBuffer = await saveTags(request)

    postMessage({
      type: 'progress',
      jobId: request.jobId,
      trackId: request.trackId,
      stage: 'verifying-output',
    })

    const verifyResult = await verifySavedFile(savedBuffer, request.file.name, request.file.type)

    const transferables: Transferable[] = [savedBuffer]

    if (verifyResult.cover?.data) {
      transferables.push(verifyResult.cover.data)
    }

    postMessage(
      {
        type: 'success',
        requestType: 'write',
        jobId: request.jobId,
        trackId: request.trackId,
        result: {
          trackId: request.trackId,
          outputBuffer: savedBuffer,
          ...verifyResult,
        },
      },
      transferables
    )
  } catch (error) {
    postMessage({
      type: 'failure',
      jobId: request.jobId,
      trackId: request.trackId,
      error: error instanceof Error ? error.message : 'Audio processing failed',
    })
  }
}
