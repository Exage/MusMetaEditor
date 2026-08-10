import { formatFileSize, mergeClassNames, truncateMiddle } from '@/app/shared/utils'
import { ButtonSecondary } from '@/app/shared/components/button-secondary'

import type { TrackReadItem } from '../../home.types'
import { SvgIcon, SvgIconId } from '../svg-sprites'

type TrackReadCardProps = {
  track: TrackReadItem
  isSelected: boolean
  isRemoveDisabled: boolean
  isRemoving: boolean
  onRemove: (trackId: string) => void
  onSelect: (trackId: string) => void
}

export function TrackReadCard({
  track,
  isSelected,
  isRemoveDisabled,
  isRemoving,
  onRemove,
  onSelect,
}: TrackReadCardProps) {
  const isSuccess = track.status === 'success'
  // const isSuccess = false
  const isError = track.status === 'error'
  // const isError = true

  return (
    <div
      className={mergeClassNames(
        'relative rounded-3xl',
        isSuccess &&
          'bg-[#1b1a1c] outline outline-violet-300/0 transition duration-300 hover:bg-[#1c181f] hover:outline-violet-300',
        isSuccess && isSelected && 'bg-[#1c181f] outline-violet-300',
        isError && 'bg-rose-500/5',
        !isSuccess && !isError && 'bg-[#1b1a1c]'
      )}
    >
      <button
        type="button"
        className={mergeClassNames(
          'flex w-full flex-col gap-4 rounded-3xl p-4 pr-28 text-left',
          isSuccess ? 'cursor-pointer' : 'pointer-events-none select-none',
          !isSuccess && !isError && 'opacity-25'
        )}
        aria-pressed={isSuccess ? isSelected : undefined}
        disabled={!isSuccess}
        onClick={() => isSuccess && onSelect(track.id)}
      >
        <div className="flex gap-4">
          {isSuccess && track.coverPreviewUrl ? (
            <div className="size-[140px] shrink-0 overflow-hidden rounded-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={track.coverPreviewUrl} alt="Cover" className="size-full object-cover" />
            </div>
          ) : (
            <div
              className={mergeClassNames(
                'flex size-[140px] shrink-0 items-center justify-center overflow-hidden rounded-2xl',
                isError ? 'bg-rose-700/20' : 'bg-indigo-800/10'
              )}
            >
              <SvgIcon
                className={mergeClassNames(
                  'size-[72px]',
                  isError ? 'text-rose-800' : 'text-indigo-400'
                )}
                id={isError ? SvgIconId.audioError : SvgIconId.audioLines}
              />
            </div>
          )}

          <div
            className={mergeClassNames('flex min-w-0 flex-col gap-1 h-full', isSuccess && 'flex-1')}
          >
            {isSuccess ? (
              <>
                <div className="flex items-center gap-2">
                  <h2 className="min-w-0 truncate text-lg font-semibold">
                    {track.metadata.title || '—'}
                  </h2>
                  {track.editStatus === 'modified' && (
                    <span className="shrink-0 rounded-full bg-indigo-400/15 px-2 py-0.5 text-xs font-medium text-indigo-300">
                      Modified
                    </span>
                  )}
                </div>
                <p className="truncate text-sm text-gray-400">{track.metadata.artist || '—'}</p>

                {(track.metadata.album || track.metadata.year) && (
                  <p className="truncate text-sm text-gray-400">
                    {track.metadata.album || ''}
                    {track.metadata.album && track.metadata.year ? ' · ' : ''}
                    {track.metadata.year ?? ''}
                  </p>
                )}
              </>
            ) : (
              <>
                <h2 className="truncate text-lg font-semibold">
                  {isError ? track.fileName : `your track ${track.status}...`}
                </h2>
                {isError && <p className="text-xs text-rose-400">{track.message}</p>}
              </>
            )}

            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 mt-auto">
              {isSuccess && (
                <span className="whitespace-nowrap" title={track.fileName}>
                  {truncateMiddle(track.fileName, 12)}
                </span>
              )}
              <span>{formatFileSize(track.fileSize)}</span>
              {isSuccess && track.metadata.genre && <span>{track.metadata.genre}</span>}
              {isSuccess && track.metadata.trackNumber && (
                <span>
                  Track {track.metadata.trackNumber}
                  {track.metadata.totalTracks ? ` of ${track.metadata.totalTracks}` : ''}
                </span>
              )}
            </div>
          </div>
        </div>
      </button>

      <ButtonSecondary
        className="absolute right-4 top-4 px-3 py-1 text-xs"
        variant="danger"
        disabled={isRemoveDisabled}
        aria-label={`Remove ${track.fileName}`}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => void onRemove(track.id)}
      >
        {isRemoving ? 'Removing...' : 'Remove'}
      </ButtonSecondary>
    </div>
  )
}
