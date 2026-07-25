import { formatFileSize } from '@/app/shared/utils'

import type { TrackReadItem } from '../../home.types'
import { SvgIcon, SvgIconId } from '../svg-sprites'

type TrackSuccessCardProps = {
  track: TrackReadItem & { status: 'success' }
}

export function TrackSuccessCard({ track }: TrackSuccessCardProps) {
  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-[#1b1a1c] p-4">
      <div className="flex items-start gap-4">
        {track.coverPreviewUrl && (
          <div className="size-[140px] shrink-0 overflow-hidden rounded-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={track.coverPreviewUrl} alt="Cover" className="size-full object-cover" />
          </div>
        )}

        {!track.coverPreviewUrl && (
          <div className="size-[140px] shrink-0 overflow-hidden rounded-2xl bg-indigo-800/10 flex justify-center items-center">
            <SvgIcon className="size-[72px] text-indigo-400" id={SvgIconId.audioLines} />
          </div>
        )}

        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="truncate text-lg font-semibold">{track.metadata.title || '—'}</h2>
          <p className="truncate text-sm text-gray-400">{track.metadata.artist || '—'}</p>

          {(track.metadata.album || track.metadata.year) && (
            <p className="truncate text-sm text-gray-400">
              {track.metadata.album || ''}
              {track.metadata.album && track.metadata.year ? ' · ' : ''}
              {track.metadata.year ?? ''}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
        <span>{track.fileName}</span>
        <span>{formatFileSize(track.fileSize)}</span>
        {track.metadata.genre && <span>{track.metadata.genre}</span>}
        {track.metadata.trackNumber && (
          <span>
            Track {track.metadata.trackNumber}
            {track.metadata.totalTracks ? ` of ${track.metadata.totalTracks}` : ''}
          </span>
        )}
      </div>
    </div>
  )
}
