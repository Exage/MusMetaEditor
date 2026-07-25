import type { TrackReadItem } from '../../home.types'
import { TrackErrorCard } from './track-error-card'
import { TrackQueuedCard } from './track-queued-card'
import { TrackReadingCard } from './track-reading-card'
import { TrackSuccessCard } from './track-success-card'

type TrackReadCardProps = {
  track: TrackReadItem
}

export function TrackReadCard({ track }: TrackReadCardProps) {
  if (track.status === 'queued') {
    return <TrackQueuedCard track={track} />
  }

  if (track.status === 'reading') {
    return <TrackReadingCard track={track} />
  }

  if (track.status === 'error') {
    return <TrackErrorCard track={track} />
  }

  return <TrackSuccessCard track={track} />
}
