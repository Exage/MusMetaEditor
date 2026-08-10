import type { TrackMetadata } from '@/app/shared/interface'
import type { AudioProcessingCoverOperation } from './workers/audio-processing.types'

type TrackReadItemBase = {
  id: string
  fileName: string
  fileSize: number
}

export type TrackEditStatus = 'unchanged' | 'modified'

export type TrackReadItem =
  | (TrackReadItemBase & { status: 'queued' })
  | (TrackReadItemBase & { status: 'reading' })
  | (TrackReadItemBase & {
      status: 'success'
      editStatus: TrackEditStatus
      mimeType: string
      metadata: TrackMetadata
      coverPreviewUrl: string | null
    })
  | (TrackReadItemBase & { status: 'error'; message: string })

export type SuccessfulTrackReadItem = Extract<TrackReadItem, { status: 'success' }>

export type TrackSaveState =
  | { trackId: string; status: 'saving' }
  | { trackId: string; status: 'error'; message: string }
  | null

export type TrackDownloadState =
  | { status: 'downloading' }
  | { status: 'error'; message: string }
  | null

export type TrackBatchUpdate = {
  trackId: string
  metadata: TrackMetadata
  coverOperation: AudioProcessingCoverOperation
}

export type TrackSaveResult = {
  metadata: TrackMetadata
  coverPreviewUrl: string | null
}
