import type { TrackMetadata } from '@/app/shared/interface'
import { TRACK_METADATA_NUMBER_MAXIMUMS } from '../../metadata-limits'

export const TRACK_METADATA_FIELDS = {
  title: { label: 'Title', placeholder: 'Bohemian Rhapsody', inputType: 'text' },
  artist: { label: 'Artist', placeholder: 'Queen', inputType: 'text' },
  album: { label: 'Album', placeholder: 'A Night at the Opera', inputType: 'text' },
  albumArtist: { label: 'Album Artist', placeholder: 'Queen', inputType: 'text' },
  genre: { label: 'Genre', placeholder: 'Rock', inputType: 'text' },
  year: {
    label: 'Year',
    placeholder: '1975',
    inputType: 'number',
    max: TRACK_METADATA_NUMBER_MAXIMUMS.year,
  },
  trackNumber: {
    label: 'Track Number',
    placeholder: '11',
    inputType: 'number',
    max: TRACK_METADATA_NUMBER_MAXIMUMS.trackNumber,
  },
  totalTracks: {
    label: 'Total Tracks',
    placeholder: '12',
    inputType: 'number',
    max: TRACK_METADATA_NUMBER_MAXIMUMS.totalTracks,
  },
  discNumber: {
    label: 'Disc Number',
    placeholder: '1',
    inputType: 'number',
    max: TRACK_METADATA_NUMBER_MAXIMUMS.discNumber,
  },
  totalDiscs: {
    label: 'Total Discs',
    placeholder: '1',
    inputType: 'number',
    max: TRACK_METADATA_NUMBER_MAXIMUMS.totalDiscs,
  },
  comment: { label: 'Comment', placeholder: 'Remastered 2011', inputType: 'text' },
  composer: { label: 'Composer', placeholder: 'Freddie Mercury', inputType: 'text' },
  copyright: { label: 'Copyright', placeholder: '(c) 1975 Queen', inputType: 'text' },
  bpm: {
    label: 'BPM',
    placeholder: '72',
    inputType: 'number',
    max: TRACK_METADATA_NUMBER_MAXIMUMS.bpm,
  },
  language: { label: 'Language', placeholder: 'English', inputType: 'text' },
} as const satisfies Record<
  keyof TrackMetadata,
  { label: string; placeholder: string; inputType: 'text' | 'number'; max?: number }
>

export const ALBUM_METADATA_FIELDS = {
  album: TRACK_METADATA_FIELDS.album,
  albumArtist: TRACK_METADATA_FIELDS.albumArtist,
  year: TRACK_METADATA_FIELDS.year,
  totalTracks: TRACK_METADATA_FIELDS.totalTracks,
  totalDiscs: TRACK_METADATA_FIELDS.totalDiscs,
  language: TRACK_METADATA_FIELDS.language,
} as const
