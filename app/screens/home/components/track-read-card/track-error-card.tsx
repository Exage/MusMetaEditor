import { formatFileSize } from '@/app/shared/utils'

import type { TrackReadItem } from '../../home.types'
import { SvgIcon, SvgIconId } from '../svg-sprites'

type TrackErrorCardProps = {
  track: TrackReadItem & { status: 'error' }
}

export function TrackErrorCard({ track }: TrackErrorCardProps) {
  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-rose-500/5  p-4">
      <div className="flex items-start gap-4">
        <div className="size-[140px] shrink-0 overflow-hidden rounded-2xl bg-rose-700/20 flex justify-center items-center">
          <SvgIcon className="size-[72px] text-rose-800" id={SvgIconId.audioError} />
        </div>

        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="truncate text-lg font-semibold">{track.fileName}</h2>
          <p className="text-xs text-rose-400">{track.message}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
        <span>{formatFileSize(track.fileSize)}</span>
      </div>
    </div>
  )
}
