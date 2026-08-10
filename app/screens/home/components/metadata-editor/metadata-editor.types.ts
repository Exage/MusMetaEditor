import type { ALBUM_METADATA_FIELDS, TRACK_METADATA_FIELDS } from './metadata-editor.constants'

export type TrackMetadataField = keyof typeof TRACK_METADATA_FIELDS
export type TrackMetadataInputValues = Record<TrackMetadataField, string>

export type AlbumMetadataField = keyof typeof ALBUM_METADATA_FIELDS
export type AlbumMetadataInputValues = Record<AlbumMetadataField, string>

export type TrackAlbumSyncSettings = {
  useAlbumMetadata: boolean
  useAlbumCover: boolean
}
