import { type ChangeEvent, useCallback, useEffect, useRef, useState } from 'react'
import { MAX_COVER_FILE_SIZE, SUPPORTED_COVER_MIME_TYPES } from '@/app/shared/constants'
import type { TrackMetadata } from '@/app/shared/interface'
import type { SuccessfulTrackReadItem, TrackSaveResult } from '../../../../home.types'
import type { AudioProcessingCoverOperation } from '../../../../workers/audio-processing.types'
import { TRACK_METADATA_FIELDS } from '../../metadata-editor.constants'
import type { TrackMetadataField, TrackMetadataInputValues } from '../../metadata-editor.types'
import { createTrackMetadataValues, parseTrackMetadataValues } from '../../metadata-editor.utils'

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

type UseTrackMetadataFormHookOptions = {
  track: SuccessfulTrackReadItem | undefined
  isSaveBlocked: boolean
  useAlbumMetadata: boolean
  useAlbumCover: boolean
  albumCoverPreviewUrl: string | null
  individualCoverPreviewUrl?: string | null
  onIndividualCoverChange: (
    trackId: string,
    coverOperation: Exclude<AudioProcessingCoverOperation, { mode: 'keep' }>
  ) => void
  onSave: (
    trackId: string,
    fileName: string,
    metadata: TrackMetadata,
    coverOperation: AudioProcessingCoverOperation,
    downloadAfterSave: boolean
  ) => Promise<TrackSaveResult | null>
}

export function useTrackMetadataFormHook({
  track,
  isSaveBlocked,
  useAlbumMetadata,
  useAlbumCover,
  albumCoverPreviewUrl,
  individualCoverPreviewUrl,
  onIndividualCoverChange,
  onSave,
}: UseTrackMetadataFormHookOptions) {
  const [fileName, setFileName] = useState(() => createFileNameValue(track?.fileName))
  const [savedFileName, setSavedFileName] = useState(() => createFileNameValue(track?.fileName))
  const [metadataValues, setMetadataValues] = useState<TrackMetadataInputValues>(() =>
    createTrackMetadataValues(track?.metadata)
  )
  const [savedMetadataValues, setSavedMetadataValues] = useState<TrackMetadataInputValues>(() =>
    createTrackMetadataValues(track?.metadata)
  )
  const [validationError, setValidationError] = useState<string | null>(null)
  const [coverMode, setCoverMode] = useState<'keep' | 'remove' | 'replace'>('keep')
  const [hasSavedCover, setHasSavedCover] = useState(Boolean(track?.coverPreviewUrl))
  const [replacementCover, setReplacementCover] = useState<{
    file: File
    previewUrl: string
  } | null>(null)
  const coverInputRef = useRef<HTMLInputElement>(null)
  const onSaveRef = useRef(onSave)
  const onIndividualCoverChangeRef = useRef(onIndividualCoverChange)

  useEffect(() => {
    onSaveRef.current = onSave
  }, [onSave])

  useEffect(() => {
    onIndividualCoverChangeRef.current = onIndividualCoverChange
  }, [onIndividualCoverChange])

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
    void saveWithValidation(false, { mode: 'replace', coverFile: file })
  }

  const handleRemoveCover = () => {
    const coverOperation: AudioProcessingCoverOperation = hasSavedCover
      ? { mode: 'remove' }
      : { mode: 'keep' }

    setValidationError(null)
    setReplacementCover(null)
    setCoverMode(hasSavedCover ? 'remove' : 'keep')

    if (coverOperation.mode === 'remove') {
      void saveWithValidation(false, coverOperation)
    }
  }

  const isDirty =
    fileName !== savedFileName ||
    (Object.keys(TRACK_METADATA_FIELDS) as TrackMetadataField[]).some(
      (field) => metadataValues[field] !== savedMetadataValues[field]
    ) ||
    coverMode !== 'keep'

  const saveTrack = useCallback(
    async (
      downloadAfterSave: boolean,
      coverOperationOverride?: AudioProcessingCoverOperation
    ): Promise<boolean> => {
      if (!track) {
        throw new Error('Select a processed track before saving')
      }

      const coverOperation: AudioProcessingCoverOperation =
        coverOperationOverride ??
        (coverMode === 'replace' && replacementCover
          ? { mode: 'replace', coverFile: replacementCover.file }
          : { mode: coverMode === 'remove' ? 'remove' : 'keep' })
      const normalizedFileName = parseFileName(fileName, track.fileName)
      const saveResult = await onSaveRef.current(
        track.id,
        normalizedFileName,
        parseTrackMetadataValues(metadataValues),
        coverOperation,
        downloadAfterSave
      )

      if (!saveResult) {
        return false
      }

      if (downloadAfterSave && (useAlbumMetadata || useAlbumCover)) {
        return true
      }

      const verifiedValues = createTrackMetadataValues(saveResult.metadata)
      const verifiedFileName = createFileNameValue(normalizedFileName)

      setFileName(verifiedFileName)
      setSavedFileName(verifiedFileName)
      setMetadataValues(verifiedValues)
      setSavedMetadataValues(verifiedValues)

      if (coverOperation.mode !== 'keep') {
        onIndividualCoverChangeRef.current(track.id, coverOperation)
        setHasSavedCover(coverOperation.mode === 'replace')
      }

      setReplacementCover(null)
      setCoverMode('keep')

      return true
    },
    [coverMode, fileName, metadataValues, replacementCover, track, useAlbumCover, useAlbumMetadata]
  )

  const saveWithValidation = useCallback(
    async (downloadAfterSave: boolean, coverOperationOverride?: AudioProcessingCoverOperation) => {
      setValidationError(null)

      try {
        await saveTrack(downloadAfterSave, coverOperationOverride)
      } catch (error) {
        setValidationError(error instanceof Error ? error.message : 'Metadata is invalid')
      }
    },
    [saveTrack]
  )

  const handleFieldBlur = () => {
    if (!isDirty || isSaveBlocked) {
      return
    }

    void saveWithValidation(false)
  }

  const handleDownload = () => {
    void saveWithValidation(true)
  }

  const savedIndividualCoverPreviewUrl =
    individualCoverPreviewUrl === undefined
      ? (track?.coverPreviewUrl ?? null)
      : individualCoverPreviewUrl
  const coverPreviewUrl = useAlbumCover
    ? albumCoverPreviewUrl
    : coverMode === 'remove'
      ? null
      : (replacementCover?.previewUrl ?? savedIndividualCoverPreviewUrl)

  return {
    fileName,
    metadataValues,
    validationError,
    coverInputRef,
    coverPreviewUrl,
    canRemoveCover: Boolean(coverPreviewUrl),
    handleFileNameChange,
    handleMetadataChange,
    handleFieldBlur,
    handleCoverFileChange,
    handleRemoveCover,
    handleDownload,
  }
}
