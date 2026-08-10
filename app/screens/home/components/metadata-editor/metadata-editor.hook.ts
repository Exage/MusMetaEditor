import { type ChangeEvent, useEffect, useRef, useState } from 'react'
import { MAX_COVER_FILE_SIZE, SUPPORTED_COVER_MIME_TYPES } from '@/app/shared/constants'
import type { TrackMetadata } from '@/app/shared/interface'
import type {
  SuccessfulTrackReadItem,
  TrackBatchUpdate,
  TrackReadItem,
  TrackSaveResult,
} from '../../home.types'
import type { AudioProcessingCoverOperation } from '../../workers/audio-processing.types'
import type {
  AlbumMetadataField,
  AlbumMetadataInputValues,
  TrackAlbumSyncSettings,
} from './metadata-editor.types'
import {
  createAlbumMetadataValues,
  mergeAlbumMetadata,
  parseAlbumMetadataValues,
} from './metadata-editor.utils'

const DEFAULT_TRACK_ALBUM_SYNC_SETTINGS: TrackAlbumSyncSettings = {
  useAlbumMetadata: false,
  useAlbumCover: false,
}

const SINGLE_TRACK_ALBUM_SYNC_SETTINGS: TrackAlbumSyncSettings = {
  useAlbumMetadata: false,
  useAlbumCover: false,
}

type AlbumCover = {
  file: File
  previewUrl: string
}

type AlbumSyncKind = 'metadata' | 'cover'

type IndividualCoverOperation = Exclude<AudioProcessingCoverOperation, { mode: 'keep' }>

type UseMetadataEditorHookOptions = {
  tracks: TrackReadItem[]
  onSave: (
    trackId: string,
    fileName: string,
    metadata: TrackMetadata,
    coverOperation: AudioProcessingCoverOperation,
    downloadAfterSave: boolean
  ) => Promise<TrackSaveResult | null>
  onDownloadAllTracks: (updates: TrackBatchUpdate[]) => Promise<void>
}

const getCoverFileExtension = (mimeType: string): string => {
  if (mimeType === 'image/png') {
    return 'png'
  }

  if (mimeType === 'image/webp') {
    return 'webp'
  }

  return 'jpg'
}

const getDefaultTrackAlbumSyncSettings = (trackCount: number): TrackAlbumSyncSettings =>
  trackCount > 1 ? DEFAULT_TRACK_ALBUM_SYNC_SETTINGS : SINGLE_TRACK_ALBUM_SYNC_SETTINGS

export function useMetadataEditorHook({
  tracks,
  onSave,
  onDownloadAllTracks,
}: UseMetadataEditorHookOptions) {
  const [albumMetadataValues, setAlbumMetadataValues] = useState<AlbumMetadataInputValues>(() =>
    createAlbumMetadataValues()
  )
  const [albumCover, setAlbumCover] = useState<AlbumCover | null>(null)
  const [albumValidationError, setAlbumValidationError] = useState<string | null>(null)
  const [batchValidationError, setBatchValidationError] = useState<string | null>(null)
  const [bulkAlbumSyncSetting, setBulkAlbumSyncSetting] = useState<
    keyof TrackAlbumSyncSettings | null
  >(null)
  const [trackAlbumSyncSettings, setTrackAlbumSyncSettings] = useState<
    Record<string, TrackAlbumSyncSettings>
  >({})
  const [individualCoverPreviewUrls, setIndividualCoverPreviewUrls] = useState<
    Record<string, string | null>
  >({})
  const isMountedRef = useRef(true)
  const albumMetadataValuesRef = useRef(albumMetadataValues)
  const albumCoverRef = useRef(albumCover)
  const trackAlbumSyncSettingsRef = useRef(trackAlbumSyncSettings)
  const tracksRef = useRef(tracks)
  const onSaveRef = useRef(onSave)
  const albumSyncQueueRef = useRef<Promise<void>>(Promise.resolve())
  const albumMetadataSyncTimerRef = useRef<number | null>(null)
  const individualCoverOperationsRef = useRef(new Map<string, IndividualCoverOperation>())
  const individualCoverPreviewUrlsRef = useRef(new Map<string, string | null>())

  useEffect(() => {
    isMountedRef.current = true
    const individualCoverPreviewUrls = individualCoverPreviewUrlsRef.current

    return () => {
      isMountedRef.current = false

      if (albumMetadataSyncTimerRef.current !== null) {
        window.clearTimeout(albumMetadataSyncTimerRef.current)
      }

      for (const previewUrl of individualCoverPreviewUrls.values()) {
        if (previewUrl) {
          URL.revokeObjectURL(previewUrl)
        }
      }

      individualCoverPreviewUrls.clear()
    }
  }, [])

  useEffect(() => {
    tracksRef.current = tracks

    const currentTrackIds = new Set(tracks.map((track) => track.id))
    const removedTrackIds = Array.from(individualCoverPreviewUrlsRef.current.keys()).filter(
      (trackId) => !currentTrackIds.has(trackId)
    )

    if (removedTrackIds.length === 0) {
      return
    }

    for (const trackId of removedTrackIds) {
      const previewUrl = individualCoverPreviewUrlsRef.current.get(trackId)

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }

      individualCoverPreviewUrlsRef.current.delete(trackId)
      individualCoverOperationsRef.current.delete(trackId)
    }

    setIndividualCoverPreviewUrls((currentPreviewUrls) => {
      const nextPreviewUrls = { ...currentPreviewUrls }

      for (const trackId of removedTrackIds) {
        delete nextPreviewUrls[trackId]
      }

      return nextPreviewUrls
    })
  }, [tracks])

  const resetMetadataEditor = () => {
    const emptyAlbumMetadataValues = createAlbumMetadataValues()

    if (albumMetadataSyncTimerRef.current !== null) {
      window.clearTimeout(albumMetadataSyncTimerRef.current)
      albumMetadataSyncTimerRef.current = null
    }

    for (const previewUrl of individualCoverPreviewUrlsRef.current.values()) {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }

    albumMetadataValuesRef.current = emptyAlbumMetadataValues
    albumCoverRef.current = null
    trackAlbumSyncSettingsRef.current = {}
    individualCoverOperationsRef.current.clear()
    individualCoverPreviewUrlsRef.current.clear()
    setAlbumMetadataValues(emptyAlbumMetadataValues)
    setAlbumCover(null)
    setAlbumValidationError(null)
    setBatchValidationError(null)
    setBulkAlbumSyncSetting(null)
    setTrackAlbumSyncSettings({})
    setIndividualCoverPreviewUrls({})
  }

  useEffect(() => {
    onSaveRef.current = onSave
  }, [onSave])

  useEffect(() => {
    const previewUrl = albumCover?.previewUrl

    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [albumCover?.previewUrl])

  const getTrackAlbumSyncSettings = (trackId: string): TrackAlbumSyncSettings =>
    trackAlbumSyncSettings[trackId] ?? getDefaultTrackAlbumSyncSettings(tracks.length)

  const createAlbumCoverOperation = (): AudioProcessingCoverOperation =>
    albumCoverRef.current
      ? { mode: 'replace', coverFile: albumCoverRef.current.file }
      : { mode: 'remove' }

  const enqueueSaveTask = (saveTask: () => Promise<void>) => {
    albumSyncQueueRef.current = albumSyncQueueRef.current.then(saveTask, saveTask)

    return albumSyncQueueRef.current
  }

  const updateIndividualCoverPreview = (trackId: string, coverFile: File | null) => {
    const previousPreviewUrl = individualCoverPreviewUrlsRef.current.get(trackId)

    if (previousPreviewUrl) {
      URL.revokeObjectURL(previousPreviewUrl)
    }

    const previewUrl = coverFile ? URL.createObjectURL(coverFile) : null

    individualCoverPreviewUrlsRef.current.set(trackId, previewUrl)
    setIndividualCoverPreviewUrls((currentPreviewUrls) => ({
      ...currentPreviewUrls,
      [trackId]: previewUrl,
    }))
  }

  const clearIndividualCoverPreview = (trackId: string) => {
    const previousPreviewUrl = individualCoverPreviewUrlsRef.current.get(trackId)

    if (previousPreviewUrl) {
      URL.revokeObjectURL(previousPreviewUrl)
    }

    individualCoverPreviewUrlsRef.current.delete(trackId)
    setIndividualCoverPreviewUrls((currentPreviewUrls) => {
      if (!(trackId in currentPreviewUrls)) {
        return currentPreviewUrls
      }

      const nextPreviewUrls = { ...currentPreviewUrls }

      delete nextPreviewUrls[trackId]

      return nextPreviewUrls
    })
  }

  const enqueueAlbumSync = (kind: AlbumSyncKind, targetTrackIds?: Set<string>) => {
    const saveSyncedTracks = async () => {
      try {
        const albumMetadata =
          kind === 'metadata' ? parseAlbumMetadataValues(albumMetadataValuesRef.current) : null
        const tracksToSave = tracksRef.current.filter(
          (track): track is SuccessfulTrackReadItem => track.status === 'success'
        )

        for (const trackSnapshot of tracksToSave) {
          if (targetTrackIds && !targetTrackIds.has(trackSnapshot.id)) {
            continue
          }

          const settings =
            trackAlbumSyncSettingsRef.current[trackSnapshot.id] ??
            getDefaultTrackAlbumSyncSettings(tracksRef.current.length)
          const shouldSave =
            kind === 'metadata' ? settings.useAlbumMetadata : settings.useAlbumCover

          if (!shouldSave) {
            continue
          }

          const track =
            tracksRef.current.find(
              (currentTrack): currentTrack is SuccessfulTrackReadItem =>
                currentTrack.id === trackSnapshot.id && currentTrack.status === 'success'
            ) ?? trackSnapshot

          if (kind === 'cover') {
            await rememberIndividualCover(track)
          }

          const saveResult = await onSaveRef.current(
            track.id,
            track.fileName,
            albumMetadata ? mergeAlbumMetadata(track.metadata, albumMetadata) : track.metadata,
            kind === 'cover' ? createAlbumCoverOperation() : { mode: 'keep' },
            false
          )

          if (!saveResult) {
            if (isMountedRef.current) {
              setAlbumValidationError(`Failed to apply album changes to "${track.fileName}"`)
            }

            return
          }

          tracksRef.current = tracksRef.current.map((currentTrack) =>
            currentTrack.id === track.id && currentTrack.status === 'success'
              ? { ...currentTrack, metadata: saveResult.metadata }
              : currentTrack
          )
        }
      } catch (error) {
        if (isMountedRef.current) {
          setAlbumValidationError(
            error instanceof Error ? error.message : 'Failed to apply album changes'
          )
        }
      }
    }

    return enqueueSaveTask(saveSyncedTracks)
  }

  const rememberIndividualCover = async (
    track: SuccessfulTrackReadItem
  ): Promise<IndividualCoverOperation> => {
    const rememberedCover = individualCoverOperationsRef.current.get(track.id)

    if (rememberedCover && individualCoverPreviewUrlsRef.current.has(track.id)) {
      return rememberedCover
    }

    if (!track.coverPreviewUrl) {
      const removeOperation = { mode: 'remove' } as const

      individualCoverOperationsRef.current.set(track.id, removeOperation)
      updateIndividualCoverPreview(track.id, null)

      return removeOperation
    }

    const response = await fetch(track.coverPreviewUrl)
    const blob = await response.blob()

    if (
      !SUPPORTED_COVER_MIME_TYPES.includes(blob.type as (typeof SUPPORTED_COVER_MIME_TYPES)[number])
    ) {
      throw new Error(`The individual cover for "${track.fileName}" has an unsupported format`)
    }

    if (blob.size > MAX_COVER_FILE_SIZE) {
      throw new Error(
        `The individual cover for "${track.fileName}" exceeds the 5 MB replacement limit`
      )
    }

    const coverFile = new File([blob], `${track.id}-cover.${getCoverFileExtension(blob.type)}`, {
      type: blob.type,
    })
    const replaceOperation = { mode: 'replace', coverFile } as const

    individualCoverOperationsRef.current.set(track.id, replaceOperation)
    updateIndividualCoverPreview(track.id, coverFile)

    return replaceOperation
  }

  const enableAlbumCoverSync = async (trackId: string) => {
    const track = tracksRef.current.find(
      (currentTrack): currentTrack is SuccessfulTrackReadItem =>
        currentTrack.id === trackId && currentTrack.status === 'success'
    )

    if (!track) {
      return
    }

    try {
      await rememberIndividualCover(track)

      if (trackAlbumSyncSettingsRef.current[trackId]?.useAlbumCover) {
        enqueueAlbumSync('cover', new Set([trackId]))
      }
    } catch (error) {
      const currentSettings =
        trackAlbumSyncSettingsRef.current[trackId] ??
        getDefaultTrackAlbumSyncSettings(tracksRef.current.length)
      const revertedSettings = {
        ...trackAlbumSyncSettingsRef.current,
        [trackId]: { ...currentSettings, useAlbumCover: false },
      }

      trackAlbumSyncSettingsRef.current = revertedSettings
      setTrackAlbumSyncSettings(revertedSettings)
      setAlbumValidationError(
        error instanceof Error ? error.message : 'Failed to preserve the individual cover'
      )
    }
  }

  const restoreIndividualCover = (trackId: string, coverOperation: IndividualCoverOperation) => {
    const saveIndividualCover = async () => {
      const track = tracksRef.current.find(
        (currentTrack): currentTrack is SuccessfulTrackReadItem =>
          currentTrack.id === trackId && currentTrack.status === 'success'
      )

      if (!track) {
        return
      }

      const saveResult = await onSaveRef.current(
        track.id,
        track.fileName,
        track.metadata,
        coverOperation,
        false
      )

      if (saveResult) {
        clearIndividualCoverPreview(track.id)
      } else if (isMountedRef.current) {
        setAlbumValidationError(`Failed to restore the individual cover for "${track.fileName}"`)
      }
    }

    return enqueueSaveTask(saveIndividualCover)
  }

  const setTrackAlbumSyncSetting = (
    trackId: string,
    setting: keyof TrackAlbumSyncSettings,
    checked: boolean
  ) => {
    const nextSettings = {
      ...trackAlbumSyncSettingsRef.current,
      [trackId]: {
        ...(trackAlbumSyncSettingsRef.current[trackId] ??
          getDefaultTrackAlbumSyncSettings(tracksRef.current.length)),
        [setting]: checked,
      },
    }

    trackAlbumSyncSettingsRef.current = nextSettings
    setTrackAlbumSyncSettings(nextSettings)

    if (setting === 'useAlbumCover') {
      if (checked) {
        setAlbumValidationError(null)
        void enableAlbumCoverSync(trackId)
      } else {
        const individualCoverOperation = individualCoverOperationsRef.current.get(trackId)

        if (individualCoverOperation) {
          restoreIndividualCover(trackId, individualCoverOperation)
        }
      }

      return
    }

    if (checked) {
      setAlbumValidationError(null)
      enqueueAlbumSync('metadata', new Set([trackId]))
    }
  }

  const toggleAllTrackAlbumSyncSettings = async (setting: keyof TrackAlbumSyncSettings) => {
    const successfulTracks = tracksRef.current.filter(
      (track): track is SuccessfulTrackReadItem => track.status === 'success'
    )

    if (successfulTracks.length === 0 || bulkAlbumSyncSetting !== null) {
      return
    }

    setBulkAlbumSyncSetting(setting)
    setAlbumValidationError(null)

    try {
      const shouldEnable = successfulTracks.some(
        (track) =>
          !(trackAlbumSyncSettingsRef.current[track.id] ??
            getDefaultTrackAlbumSyncSettings(tracksRef.current.length))[setting]
      )

      if (setting === 'useAlbumCover' && shouldEnable) {
        for (const track of successfulTracks) {
          await rememberIndividualCover(track)
        }
      }

      const nextSettings = { ...trackAlbumSyncSettingsRef.current }
      const targetTrackIds = new Set<string>()

      for (const track of successfulTracks) {
        nextSettings[track.id] = {
          ...(nextSettings[track.id] ?? getDefaultTrackAlbumSyncSettings(tracksRef.current.length)),
          [setting]: shouldEnable,
        }
        targetTrackIds.add(track.id)
      }

      trackAlbumSyncSettingsRef.current = nextSettings
      setTrackAlbumSyncSettings(nextSettings)

      if (shouldEnable) {
        await enqueueAlbumSync(
          setting === 'useAlbumMetadata' ? 'metadata' : 'cover',
          targetTrackIds
        )
      } else if (setting === 'useAlbumCover') {
        for (const track of successfulTracks) {
          const individualCoverOperation = individualCoverOperationsRef.current.get(track.id)

          if (individualCoverOperation) {
            await restoreIndividualCover(track.id, individualCoverOperation)
          }
        }
      }
    } catch (error) {
      if (isMountedRef.current) {
        setAlbumValidationError(
          error instanceof Error ? error.message : 'Failed to apply album changes'
        )
      }
    } finally {
      if (isMountedRef.current) {
        setBulkAlbumSyncSetting(null)
      }
    }
  }

  const handleIndividualCoverChange = (
    trackId: string,
    coverOperation: IndividualCoverOperation
  ) => {
    individualCoverOperationsRef.current.set(trackId, coverOperation)
    clearIndividualCoverPreview(trackId)
  }

  const handleAlbumMetadataChange = (field: AlbumMetadataField, value: string) => {
    const nextValues = { ...albumMetadataValuesRef.current, [field]: value }

    albumMetadataValuesRef.current = nextValues
    setAlbumValidationError(null)
    setBatchValidationError(null)
    setAlbumMetadataValues(nextValues)

    if (albumMetadataSyncTimerRef.current !== null) {
      window.clearTimeout(albumMetadataSyncTimerRef.current)
      albumMetadataSyncTimerRef.current = null
    }

    try {
      parseAlbumMetadataValues(nextValues)
    } catch (error) {
      setAlbumValidationError(error instanceof Error ? error.message : 'Album metadata is invalid')

      return
    }

    const hasSyncedTracks = tracksRef.current.some(
      (track) =>
        track.status === 'success' &&
        (
          trackAlbumSyncSettingsRef.current[track.id] ??
          getDefaultTrackAlbumSyncSettings(tracksRef.current.length)
        ).useAlbumMetadata
    )

    if (hasSyncedTracks) {
      albumMetadataSyncTimerRef.current = window.setTimeout(() => {
        albumMetadataSyncTimerRef.current = null
        enqueueAlbumSync('metadata')
      }, 400)
    }
  }

  const handleAlbumMetadataBlur = () => {
    setAlbumValidationError(null)

    try {
      parseAlbumMetadataValues(albumMetadataValues)

      if (albumMetadataSyncTimerRef.current !== null) {
        window.clearTimeout(albumMetadataSyncTimerRef.current)
        albumMetadataSyncTimerRef.current = null
        enqueueAlbumSync('metadata')
      }
    } catch (error) {
      setAlbumValidationError(error instanceof Error ? error.message : 'Album metadata is invalid')
    }
  }

  const handleAlbumCoverFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]

    event.currentTarget.value = ''

    if (!file) {
      return
    }

    if (file.size > MAX_COVER_FILE_SIZE) {
      setAlbumValidationError('Cover exceeds the 5 MB limit')

      return
    }

    if (
      !SUPPORTED_COVER_MIME_TYPES.includes(file.type as (typeof SUPPORTED_COVER_MIME_TYPES)[number])
    ) {
      setAlbumValidationError('Cover must be a JPEG, PNG, or WebP image')

      return
    }

    const nextAlbumCover = { file, previewUrl: URL.createObjectURL(file) }

    albumCoverRef.current = nextAlbumCover
    setAlbumValidationError(null)
    setBatchValidationError(null)
    setAlbumCover(nextAlbumCover)
    enqueueAlbumSync('cover')
  }

  const handleRemoveAlbumCover = () => {
    albumCoverRef.current = null
    setAlbumValidationError(null)
    setBatchValidationError(null)
    setAlbumCover(null)
    enqueueAlbumSync('cover')
  }

  const handleSaveTrack = async (
    trackId: string,
    fileName: string,
    metadata: TrackMetadata,
    coverOperation: AudioProcessingCoverOperation,
    downloadAfterSave: boolean
  ): Promise<TrackSaveResult | null> => {
    const settings = getTrackAlbumSyncSettings(trackId)

    if (!downloadAfterSave) {
      return onSave(trackId, fileName, metadata, coverOperation, false)
    }

    if (settings.useAlbumCover) {
      const track = tracksRef.current.find(
        (currentTrack): currentTrack is SuccessfulTrackReadItem =>
          currentTrack.id === trackId && currentTrack.status === 'success'
      )

      if (track) {
        await rememberIndividualCover(track)
      }
    }

    const effectiveMetadata = settings.useAlbumMetadata
      ? mergeAlbumMetadata(metadata, parseAlbumMetadataValues(albumMetadataValues))
      : metadata
    const effectiveCoverOperation = settings.useAlbumCover
      ? createAlbumCoverOperation()
      : coverOperation

    return onSave(trackId, fileName, effectiveMetadata, effectiveCoverOperation, true)
  }

  const handleDownloadAllTracks = async () => {
    setBatchValidationError(null)

    try {
      const shouldUseAlbumMetadata = tracks.some(
        (track) =>
          track.status === 'success' && getTrackAlbumSyncSettings(track.id).useAlbumMetadata
      )
      const albumMetadata = shouldUseAlbumMetadata
        ? parseAlbumMetadataValues(albumMetadataValues)
        : null
      const albumCoverOperation = createAlbumCoverOperation()
      const updates = tracks.reduce<TrackBatchUpdate[]>((trackUpdates, track) => {
        if (track.status !== 'success') {
          return trackUpdates
        }

        const settings = getTrackAlbumSyncSettings(track.id)

        trackUpdates.push({
          trackId: track.id,
          metadata:
            settings.useAlbumMetadata && albumMetadata
              ? mergeAlbumMetadata(track.metadata, albumMetadata)
              : track.metadata,
          coverOperation: settings.useAlbumCover ? albumCoverOperation : { mode: 'keep' },
        })

        return trackUpdates
      }, [])

      await onDownloadAllTracks(updates)
    } catch (error) {
      setBatchValidationError(error instanceof Error ? error.message : 'Album metadata is invalid')
    }
  }

  const successfulTracks = tracks.filter(
    (track): track is SuccessfulTrackReadItem => track.status === 'success'
  )
  const allTracksUseAlbumMetadata =
    successfulTracks.length > 0 &&
    successfulTracks.every((track) => getTrackAlbumSyncSettings(track.id).useAlbumMetadata)
  const allTracksUseAlbumCover =
    successfulTracks.length > 0 &&
    successfulTracks.every((track) => getTrackAlbumSyncSettings(track.id).useAlbumCover)

  return {
    albumMetadataValues,
    albumCoverPreviewUrl: albumCover?.previewUrl ?? null,
    individualCoverPreviewUrls,
    albumValidationError,
    batchValidationError,
    bulkAlbumSyncSetting,
    allTracksUseAlbumMetadata,
    allTracksUseAlbumCover,
    resetMetadataEditor,
    getTrackAlbumSyncSettings,
    setTrackAlbumSyncSetting,
    toggleAllTrackAlbumSyncSettings,
    handleIndividualCoverChange,
    handleAlbumMetadataChange,
    handleAlbumMetadataBlur,
    handleAlbumCoverFileChange,
    handleRemoveAlbumCover,
    handleSaveTrack,
    handleDownloadAllTracks,
  }
}

export type MetadataEditorHookResult = ReturnType<typeof useMetadataEditorHook>
