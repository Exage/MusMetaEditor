import type { TRACK_METADATA_FIELDS } from './metadata-editor.constants'

export type TrackMetadataField = keyof typeof TRACK_METADATA_FIELDS
export type TrackMetadataInputValues = Record<TrackMetadataField, string>
