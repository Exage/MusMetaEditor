import type { TrackMetadata } from '@/app/shared/interface'
import { TRACK_METADATA_NUMBER_MAXIMUMS } from '../../metadata-limits'
import { ALBUM_METADATA_FIELDS, TRACK_METADATA_FIELDS } from './metadata-editor.constants'
import type {
  AlbumMetadataField,
  AlbumMetadataInputValues,
  TrackMetadataField,
  TrackMetadataInputValues,
} from './metadata-editor.types'

export type AlbumMetadata = Pick<
  TrackMetadata,
  'album' | 'albumArtist' | 'year' | 'totalTracks' | 'totalDiscs' | 'language'
>

const parseOptionalText = (value: string): string | undefined => value.trim() || undefined

const parsePositiveInteger = (
  value: string,
  label: string,
  maximum: number
): number | undefined => {
  const normalized = value.trim()

  if (!normalized) {
    return undefined
  }

  if (!/^\d+$/.test(normalized)) {
    throw new Error(`${label} must be a positive integer`)
  }

  const parsed = Number(normalized)

  if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed > maximum) {
    throw new Error(`${label} must be a positive integer no greater than ${maximum}`)
  }

  return parsed
}

export const createTrackMetadataValues = (metadata?: TrackMetadata): TrackMetadataInputValues =>
  (Object.keys(TRACK_METADATA_FIELDS) as TrackMetadataField[]).reduce((values, field) => {
    values[field] = String(metadata?.[field] ?? '')

    return values
  }, {} as TrackMetadataInputValues)

export const createAlbumMetadataValues = (metadata?: TrackMetadata): AlbumMetadataInputValues =>
  (Object.keys(ALBUM_METADATA_FIELDS) as AlbumMetadataField[]).reduce((values, field) => {
    values[field] = String(metadata?.[field] ?? '')

    return values
  }, {} as AlbumMetadataInputValues)

export const parseTrackMetadataValues = (values: TrackMetadataInputValues): TrackMetadata => {
  const metadata: TrackMetadata = {
    title: values.title.trim(),
    artist: values.artist.trim(),
    album: parseOptionalText(values.album),
    albumArtist: parseOptionalText(values.albumArtist),
    genre: parseOptionalText(values.genre),
    year: parsePositiveInteger(values.year, 'Year', TRACK_METADATA_NUMBER_MAXIMUMS.year),
    trackNumber: parsePositiveInteger(
      values.trackNumber,
      'Track number',
      TRACK_METADATA_NUMBER_MAXIMUMS.trackNumber
    ),
    totalTracks: parsePositiveInteger(
      values.totalTracks,
      'Total tracks',
      TRACK_METADATA_NUMBER_MAXIMUMS.totalTracks
    ),
    discNumber: parsePositiveInteger(
      values.discNumber,
      'Disc number',
      TRACK_METADATA_NUMBER_MAXIMUMS.discNumber
    ),
    totalDiscs: parsePositiveInteger(
      values.totalDiscs,
      'Total discs',
      TRACK_METADATA_NUMBER_MAXIMUMS.totalDiscs
    ),
    comment: parseOptionalText(values.comment),
    composer: parseOptionalText(values.composer),
    copyright: parseOptionalText(values.copyright),
    bpm: parsePositiveInteger(values.bpm, 'BPM', TRACK_METADATA_NUMBER_MAXIMUMS.bpm),
    language: parseOptionalText(values.language),
  }

  if (metadata.totalTracks && !metadata.trackNumber) {
    throw new Error('Track number is required when total tracks is set')
  }

  if (metadata.trackNumber && metadata.totalTracks && metadata.trackNumber > metadata.totalTracks) {
    throw new Error('Track number cannot exceed total tracks')
  }

  if (metadata.totalDiscs && !metadata.discNumber) {
    throw new Error('Disc number is required when total discs is set')
  }

  if (metadata.discNumber && metadata.totalDiscs && metadata.discNumber > metadata.totalDiscs) {
    throw new Error('Disc number cannot exceed total discs')
  }

  return metadata
}

export const parseAlbumMetadataValues = (values: AlbumMetadataInputValues): AlbumMetadata => ({
  album: parseOptionalText(values.album),
  albumArtist: parseOptionalText(values.albumArtist),
  year: parsePositiveInteger(values.year, 'Year', TRACK_METADATA_NUMBER_MAXIMUMS.year),
  totalTracks: parsePositiveInteger(
    values.totalTracks,
    'Total tracks',
    TRACK_METADATA_NUMBER_MAXIMUMS.totalTracks
  ),
  totalDiscs: parsePositiveInteger(
    values.totalDiscs,
    'Total discs',
    TRACK_METADATA_NUMBER_MAXIMUMS.totalDiscs
  ),
  language: parseOptionalText(values.language),
})

export const mergeAlbumMetadata = (
  trackMetadata: TrackMetadata,
  albumMetadata: AlbumMetadata
): TrackMetadata => ({
  ...trackMetadata,
  ...albumMetadata,
})
