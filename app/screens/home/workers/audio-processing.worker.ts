/// <reference lib="webworker" />

import { parseBlob } from 'music-metadata'
import type { IAudioMetadata } from 'music-metadata'
import {
  MAX_AUDIO_FILE_SIZE,
  SUPPORTED_AUDIO_FORMATS,
  SUPPORTED_COVER_MIME_TYPES,
} from '@/app/shared/constants'
import type { TrackMetadata } from '@/app/shared/interface'
import type {
  AudioProcessingCover,
  AudioProcessingReadRequest,
  AudioProcessingReadResult,
  AudioProcessingWorkerResponse,
} from './audio-processing.types'

const workerScope = self as DedicatedWorkerGlobalScope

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

workerScope.onmessage = async (event: MessageEvent<AudioProcessingReadRequest>) => {
  const request = event.data
  console.info('[Audio worker] read received', { jobId: request.jobId })

  try {
    const validationError = validateFile(request.file)

    if (validationError) {
      console.warn('[Audio worker] validation failed', { jobId: request.jobId })
      const message: AudioProcessingWorkerResponse = {
        type: 'failure',
        jobId: request.jobId,
        error: validationError,
      }

      workerScope.postMessage(message)

      return
    }

    console.info('[Audio worker] metadata parsing started', { jobId: request.jobId })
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
    console.info('[Audio worker] read succeeded', { jobId: request.jobId })
  } catch {
    console.error('[Audio worker] metadata parsing failed', { jobId: request.jobId })
    const message: AudioProcessingWorkerResponse = {
      type: 'failure',
      jobId: request.jobId,
      error: 'Failed to read MP3 metadata',
    }

    workerScope.postMessage(message)
  }
}
