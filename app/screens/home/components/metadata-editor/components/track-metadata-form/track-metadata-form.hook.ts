import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react'
import { MAX_COVER_FILE_SIZE, SUPPORTED_COVER_MIME_TYPES } from '@/app/shared/constants'
import type { TrackMetadata } from '@/app/shared/interface'
import type { SuccessfulTrackReadItem } from '../../../../home.types'
import type { AudioProcessingCoverOperation } from '../../../../workers/audio-processing.types'
import { TRACK_METADATA_NUMBER_MAXIMUMS } from '../../../../metadata-limits'
import { TRACK_METADATA_FIELDS } from '../../metadata-editor.constants'
import type { TrackMetadataField, TrackMetadataInputValues } from '../../metadata-editor.types'

const createMetadataValues = (metadata?: TrackMetadata): TrackMetadataInputValues =>
  (Object.keys(TRACK_METADATA_FIELDS) as TrackMetadataField[]).reduce((values, field) => {
    values[field] = String(metadata?.[field] ?? '')

    return values
  }, {} as TrackMetadataInputValues)

const parseOptionalText = (value: string): string | undefined => value.trim() || undefined

const createFileNameValue = (fileName?: string): string => fileName?.replace(/\.mp3$/i, '') ?? ''

const parseFileName = (value: string, fallbackFileName: string): string => {
  const normalized = value
    .trim()
    .replace(/\.mp3$/i, '')
    .trim()

  if (!normalized) {
    return fallbackFileName
  }

  if (normalized.includes('/') || normalized.includes('\\')) {
    throw new Error('Filename cannot contain path separators')
  }

  return `${normalized}.mp3`
}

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

const parseMetadata = (values: TrackMetadataInputValues): TrackMetadata => {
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

type UseTrackMetadataFormHookOptions = {
  track: SuccessfulTrackReadItem | undefined
  onSave: (
    trackId: string,
    fileName: string,
    metadata: TrackMetadata,
    coverOperation: AudioProcessingCoverOperation
  ) => Promise<TrackMetadata | null>
}

export function useTrackMetadataFormHook({ track, onSave }: UseTrackMetadataFormHookOptions) {
  const [fileName, setFileName] = useState(() => createFileNameValue(track?.fileName))
  const [savedFileName, setSavedFileName] = useState(() => createFileNameValue(track?.fileName))
  const [metadataValues, setMetadataValues] = useState<TrackMetadataInputValues>(() =>
    createMetadataValues(track?.metadata)
  )
  const [savedMetadataValues, setSavedMetadataValues] = useState<TrackMetadataInputValues>(() =>
    createMetadataValues(track?.metadata)
  )
  const [validationError, setValidationError] = useState<string | null>(null)
  const [coverMode, setCoverMode] = useState<'keep' | 'remove' | 'replace'>('keep')
  const [hasSavedCover, setHasSavedCover] = useState(Boolean(track?.coverPreviewUrl))
  const [replacementCover, setReplacementCover] = useState<{
    file: File
    previewUrl: string
  } | null>(null)
  const coverInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const previewUrl = replacementCover?.previewUrl

    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [replacementCover?.previewUrl])

  const handleFileNameChange = (value: string) => {
    setValidationError(null)
    setFileName(value)
  }

  const handleMetadataChange = (field: TrackMetadataField, value: string) => {
    setValidationError(null)
    setMetadataValues((currentValues) => ({ ...currentValues, [field]: value }))
  }

  const handleCoverFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]

    event.currentTarget.value = ''

    if (!file) {
      return
    }

    if (file.size > MAX_COVER_FILE_SIZE) {
      setValidationError('Cover exceeds the 5 MB limit')

      return
    }

    if (
      !SUPPORTED_COVER_MIME_TYPES.includes(file.type as (typeof SUPPORTED_COVER_MIME_TYPES)[number])
    ) {
      setValidationError('Cover must be a JPEG, PNG, or WebP image')

      return
    }

    setValidationError(null)
    setReplacementCover({ file, previewUrl: URL.createObjectURL(file) })
    setCoverMode('replace')
  }

  const handleRemoveCover = () => {
    setValidationError(null)
    setReplacementCover(null)
    setCoverMode(hasSavedCover ? 'remove' : 'keep')
  }

  const isDirty =
    fileName !== savedFileName ||
    (Object.keys(TRACK_METADATA_FIELDS) as TrackMetadataField[]).some(
      (field) => metadataValues[field] !== savedMetadataValues[field]
    ) ||
    coverMode !== 'keep'

  const saveTrack = async (): Promise<boolean> => {
    if (!track) {
      throw new Error('Select a processed track before saving')
    }

    const coverOperation: AudioProcessingCoverOperation =
      coverMode === 'replace' && replacementCover
        ? { mode: 'replace', coverFile: replacementCover.file }
        : { mode: coverMode === 'remove' ? 'remove' : 'keep' }
    const normalizedFileName = parseFileName(fileName, track.fileName)
    const verifiedMetadata = await onSave(
      track.id,
      normalizedFileName,
      parseMetadata(metadataValues),
      coverOperation
    )

    if (!verifiedMetadata) {
      return false
    }

    const verifiedValues = createMetadataValues(verifiedMetadata)
    const verifiedFileName = createFileNameValue(normalizedFileName)

    setFileName(verifiedFileName)
    setSavedFileName(verifiedFileName)
    setMetadataValues(verifiedValues)
    setSavedMetadataValues(verifiedValues)

    if (coverOperation.mode !== 'keep') {
      setHasSavedCover(coverOperation.mode === 'replace')
    }

    setReplacementCover(null)
    setCoverMode('keep')

    return true
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setValidationError(null)

    try {
      await saveTrack()
    } catch (error) {
      setValidationError(error instanceof Error ? error.message : 'Metadata is invalid')
    }
  }

  const coverPreviewUrl =
    coverMode === 'remove' ? null : (replacementCover?.previewUrl ?? track?.coverPreviewUrl ?? null)

  return {
    fileName,
    metadataValues,
    validationError,
    isDirty,
    coverInputRef,
    coverPreviewUrl,
    canRemoveCover: Boolean(coverPreviewUrl),
    handleFileNameChange,
    handleMetadataChange,
    handleCoverFileChange,
    handleRemoveCover,
    handleSubmit,
  }
}
