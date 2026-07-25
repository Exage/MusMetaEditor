import type { TrackMetadata } from '@/app/shared/interface'

type TrackReadItemBase = {
  id: string
  fileName: string
  fileSize: number
}

export type TrackReadItem =
  | (TrackReadItemBase & { status: 'queued' })
  | (TrackReadItemBase & { status: 'reading' })
  | (TrackReadItemBase & {
      status: 'success'
      mimeType: string
      metadata: TrackMetadata
      coverPreviewUrl: string | null
    })
  | (TrackReadItemBase & { status: 'error'; message: string })
