import type { TrackReadItem } from '../../../../home.types'

type AlbumMetadataFormProps = {
  tracks: TrackReadItem[]
  track?: TrackReadItem
}

export function AlbumMetadataForm(props: AlbumMetadataFormProps) {
  void props

  return <div>album metadata editor</div>
}
