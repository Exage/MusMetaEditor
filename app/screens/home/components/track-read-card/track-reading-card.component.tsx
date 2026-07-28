import { formatFileSize } from '@/app/shared/utils'

import type { TrackReadItem } from '../../home.types'
import { SvgIcon, SvgIconId } from '../svg-sprites'

type TrackReadingCardProps = {
  track: TrackReadItem & { status: 'reading' }
}

export function TrackReadingCard({ track }: TrackReadingCardProps) {
  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-[#1b1a1c] p-4 opacity-25 select-none pointer-events-none">
      <div className="flex items-start gap-4">
        <div className="size-[140px] shrink-0 overflow-hidden rounded-2xl bg-indigo-800/10 flex justify-center items-center">
          <SvgIcon className="size-[72px] text-indigo-400" id={SvgIconId.audioLines} />
        </div>

        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="truncate text-lg font-semibold">your track reading...</h2>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
        <span>{formatFileSize(track.fileSize)}</span>
      </div>
    </div>
  )
}
