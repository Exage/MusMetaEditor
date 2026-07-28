import type { TrackMetadata } from '@/app/shared/interface'

export type AudioProcessingReadRequest = {
  type: 'read'
  jobId: string
  file: File
}

export type AudioProcessingCoverOperation =
  | { mode: 'keep' }
  | { mode: 'remove' }
  | { mode: 'replace'; coverFile: File; description?: string }

export type AudioProcessingWriteRequest = {
  type: 'write'
  jobId: string
  file: File
  metadata: TrackMetadata
  coverOperation: AudioProcessingCoverOperation
}

export type AudioProcessingArchiveRequest = {
  type: 'archive'
  jobId: string
  files: File[]
}

export type AudioProcessingCover = {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
  data: ArrayBuffer
}

export type AudioProcessingReadResult = {
  fileName: string
  fileSize: number
  mimeType: string
  metadata: TrackMetadata
  cover: AudioProcessingCover | null
}

export type AudioProcessingWriteResult = {
  metadata: TrackMetadata
  outputBuffer: ArrayBuffer
  cover: AudioProcessingCover | null
}

export type AudioProcessingArchiveResult = {
  outputBuffer: ArrayBuffer
}

export type AudioProcessingReadSuccessMessage = {
  type: 'success'
  requestType: 'read'
  jobId: string
  result: AudioProcessingReadResult
}

export type AudioProcessingWriteSuccessMessage = {
  type: 'success'
  requestType: 'write'
  jobId: string
  result: AudioProcessingWriteResult
}

export type AudioProcessingArchiveSuccessMessage = {
  type: 'success'
  requestType: 'archive'
  jobId: string
  result: AudioProcessingArchiveResult
}

export type AudioProcessingFailureMessage = {
  type: 'failure'
  jobId: string
  error: string
}

export type AudioProcessingWorkerRequest =
  | AudioProcessingReadRequest
  | AudioProcessingWriteRequest
  | AudioProcessingArchiveRequest

export type AudioProcessingWorkerResponse =
  | AudioProcessingReadSuccessMessage
  | AudioProcessingWriteSuccessMessage
  | AudioProcessingArchiveSuccessMessage
  | AudioProcessingFailureMessage
