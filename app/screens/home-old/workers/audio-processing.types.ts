import type { TrackCover, TrackMetadata } from '@/app/shared/interface'

export type AudioProcessingCoverMimeType = Exclude<TrackCover['mimeType'], undefined>

export type AudioProcessingObservedId3Version = '2.2' | '2.3' | '2.4' | 'none' | 'unknown'

export type AudioProcessingProgressStage =
  | 'reading-source'
  | 'loading-binary'
  | 'writing-tags'
  | 'verifying-output'

export type AudioProcessingCoverSummary = {
  mimeType?: AudioProcessingCoverMimeType
  description?: string
  byteLength: number
  data?: ArrayBuffer
}

export type AudioProcessingReadResult = {
  trackId: string
  metadata: TrackMetadata
  id3Version: AudioProcessingObservedId3Version
  presentFrameIds: string[]
  cover: AudioProcessingCoverSummary | null
}

export type AudioProcessingCoverOperation =
  | {
      mode: 'keep'
    }
  | {
      mode: 'remove'
    }
  | {
      mode: 'replace'
      coverFile: File
      description?: string
    }

export type AudioProcessingWriteResult = {
  trackId: string
  metadata: TrackMetadata
  id3Version: AudioProcessingObservedId3Version
  presentFrameIds: string[]
  cover: AudioProcessingCoverSummary | null
  outputBuffer: ArrayBuffer
}

export type AudioProcessingReadRequest = {
  type: 'read'
  jobId: string
  trackId: string
  file: File
}

export type AudioProcessingWriteRequest = {
  type: 'write'
  jobId: string
  trackId: string
  file: File
  metadata: TrackMetadata
  coverOperation: AudioProcessingCoverOperation
  outputVersion: 3 | 4
  strict?: boolean
  includeUnsupported?: boolean
}

export type AudioProcessingWorkerRequest = AudioProcessingReadRequest | AudioProcessingWriteRequest

export type AudioProcessingProgressMessage = {
  type: 'progress'
  jobId: string
  trackId: string
  stage: AudioProcessingProgressStage
}

export type AudioProcessingReadSuccessMessage = {
  type: 'success'
  requestType: 'read'
  jobId: string
  trackId: string
  result: AudioProcessingReadResult
}

export type AudioProcessingWriteSuccessMessage = {
  type: 'success'
  requestType: 'write'
  jobId: string
  trackId: string
  result: AudioProcessingWriteResult
}

export type AudioProcessingFailureMessage = {
  type: 'failure'
  jobId: string
  trackId: string
  error: string
}

export type AudioProcessingWorkerResponse =
  | AudioProcessingProgressMessage
  | AudioProcessingReadSuccessMessage
  | AudioProcessingWriteSuccessMessage
  | AudioProcessingFailureMessage
