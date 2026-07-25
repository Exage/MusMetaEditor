import type { TrackMetadata } from '@/app/shared/interface'

export type AudioProcessingReadRequest = {
  type: 'read'
  jobId: string
  file: File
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

export type AudioProcessingReadSuccessMessage = {
  type: 'success'
  requestType: 'read'
  jobId: string
  result: AudioProcessingReadResult
}

export type AudioProcessingFailureMessage = {
  type: 'failure'
  jobId: string
  error: string
}

export type AudioProcessingWorkerRequest = AudioProcessingReadRequest

export type AudioProcessingWorkerResponse =
  | AudioProcessingReadSuccessMessage
  | AudioProcessingFailureMessage
