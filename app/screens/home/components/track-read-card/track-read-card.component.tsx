import type { TrackReadItem } from '../../home.types'
import { TrackErrorCard } from './track-error-card.component'
import { TrackQueuedCard } from './track-queued-card.component'
import { TrackReadingCard } from './track-reading-card.component'
import { TrackSuccessCard } from './track-success-card.component'

type TrackReadCardProps = {
  track: TrackReadItem
  onSelect: (trackId: string) => void
}

export function TrackReadCard({ track, onSelect }: TrackReadCardProps) {
  if (track.status === 'queued') {
    return <TrackQueuedCard track={track} />
  }

  if (track.status === 'reading') {
    return <TrackReadingCard track={track} />
  }

  if (track.status === 'error') {
    return <TrackErrorCard track={track} />
  }

  return <TrackSuccessCard track={track} onSelect={onSelect} />
}
