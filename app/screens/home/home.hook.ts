'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_AUDIO_FILE_SIZE,
  MAX_AUDIO_FILES,
  MAX_AUDIO_TOTAL_SIZE,
  SUPPORTED_AUDIO_FORMATS,
} from '@/app/shared/constants'
import type { TrackMetadata } from '@/app/shared/interface'
import { logger } from '@/app/shared/utils'
import type {
  TrackBatchUpdate,
  TrackDownloadState,
  TrackReadItem,
  TrackSaveResult,
  TrackSaveState,
} from './home.types'
import {
  clearStoredTracks,
  deleteStoredTrack,
  loadStoredTracks,
  requestPersistentTrackStorage,
  saveStoredTracks,
} from './tracks-storage'
import { AudioProcessingWorkerClient } from './workers/audio-processing.worker-client'
import type { AudioProcessingCoverOperation } from './workers/audio-processing.types'
import { useMetadataEditorHook } from './components/metadata-editor/metadata-editor.hook'

let trackIdCounter = 0
const RESTORE_RELOAD_DELAY_MS = 5_000

const createTrackId = () => `track_${Date.now()}_${++trackIdCounter}`

const isSupportedAudioFile = (file: File) => {
  const hasSupportedMimeType = SUPPORTED_AUDIO_FORMATS.mp3.mimeTypes.includes(
    file.type as (typeof SUPPORTED_AUDIO_FORMATS.mp3.mimeTypes)[number]
  )
  const hasSupportedExtension = SUPPORTED_AUDIO_FORMATS.mp3.extensions.some((ext) =>
    file.name.toLowerCase().endsWith(`.${ext}`)
  )

  return hasSupportedMimeType || hasSupportedExtension
}

const logQueue = (event: string, details: Record<string, unknown> = {}) => {
  logger.info('[Home audio queue]', event, details)
}

const logTrackRestore = (event: string, details: Record<string, unknown> = {}) => {
  logger.warn('[Home track restore]', event, details)
}

const downloadFile = (file: Blob, fileName: string) => {
  const downloadUrl = URL.createObjectURL(file)
  const link = document.createElement('a')

  link.href = downloadUrl
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
}

export function useHomeScreenHook() {
  const [tracks, setTracks] = useState<TrackReadItem[]>([])
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null)
  const [metadataEditorTab, setMetadataEditorTab] = useState<'single' | 'album'>('single')
  const [saveState, setSaveState] = useState<TrackSaveState>(null)
  const [downloadState, setDownloadState] = useState<TrackDownloadState>(null)
  const [isRestoringTracks, setIsRestoringTracks] = useState(true)
  const [isRestoreReloadAvailable, setIsRestoreReloadAvailable] = useState(false)
  const [isClearingTracks, setIsClearingTracks] = useState(false)
  const [removingTrackId, setRemovingTrackId] = useState<string | null>(null)
  const [storageError, setStorageError] = useState<string | null>(null)

  const workerClientRef = useRef<AudioProcessingWorkerClient | null>(null)
  const filesByTrackIdRef = useRef(new Map<string, File>())
  const trackOrderByIdRef = useRef(new Map<string, number>())
  const pendingTrackIdsRef = useRef<string[]>([])
  const isQueueRunningRef = useRef(false)
  const coverPreviewUrlsRef = useRef(new Map<string, string>())
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve())
  const trackStorageQueueRef = useRef<Promise<void>>(Promise.resolve())
  const isScreenMountedRef = useRef(true)

  const reportTrackStorageError = useCallback((error: unknown) => {
    if (!isScreenMountedRef.current) {
      return
    }

    logger.error('[Home track storage] operation failed', {
      errorType: error instanceof Error ? error.name : typeof error,
    })
    setStorageError(
      error instanceof Error ? error.message : 'Tracks could not be saved in browser storage'
    )
  }, [])

  const enqueueTrackStorageOperation = useCallback((operation: () => Promise<void>) => {
    const queuedOperation = trackStorageQueueRef.current.then(operation, operation)

    trackStorageQueueRef.current = queuedOperation.catch(() => undefined)

    return queuedOperation
  }, [])

  const processQueuedTracks = useCallback(async (): Promise<void> => {
    const client = workerClientRef.current

    if (!client) {
      logQueue('cannot start: worker client is unavailable')

      return
    }

    if (isQueueRunningRef.current) {
      logQueue('start skipped: queue is already running', {
        pendingCount: pendingTrackIdsRef.current.length,
      })

      return
    }

    isQueueRunningRef.current = true
    logQueue('started', { pendingCount: pendingTrackIdsRef.current.length })

    try {
      while (pendingTrackIdsRef.current.length > 0) {
        const trackId = pendingTrackIdsRef.current[0]
        const file = filesByTrackIdRef.current.get(trackId)

        if (!file) {
          pendingTrackIdsRef.current.shift()
          logger.warn('[Home audio queue] removed missing track file', { trackId })
          continue
        }

        pendingTrackIdsRef.current.shift()
        logQueue('reading started', {
          trackId,
          pendingCount: pendingTrackIdsRef.current.length,
        })

        setTracks((prev) =>
          prev.map((track) =>
            track.id === trackId
              ? {
                  id: track.id,
                  fileName: track.fileName,
                  fileSize: track.fileSize,
                  status: 'reading' as const,
                }
              : track
          )
        )

        try {
          const result = await client.read(file)
          logQueue('reading succeeded', { trackId })

          const previewUrl = result.cover
            ? URL.createObjectURL(new Blob([result.cover.data], { type: result.cover.mimeType }))
            : null

          if (previewUrl) {
            coverPreviewUrlsRef.current.set(trackId, previewUrl)
          }

          setTracks((prev) =>
            prev.map((track) =>
              track.id === trackId
                ? {
                    id: trackId,
                    fileName: result.fileName,
                    fileSize: result.fileSize,
                    status: 'success' as const,
                    editStatus: 'unchanged' as const,
                    mimeType: result.mimeType,
                    metadata: result.metadata,
                    coverPreviewUrl: previewUrl,
                  }
                : track
            )
          )
        } catch (error) {
          if (
            error instanceof Error &&
            (error.message === 'Audio processing was cancelled' ||
              error.message === 'Audio reading was cancelled' ||
              error.message === 'Audio worker was disposed' ||
              error.message === 'Audio worker was restarted')
          ) {
            if (isScreenMountedRef.current && filesByTrackIdRef.current.has(trackId)) {
              pendingTrackIdsRef.current.unshift(trackId)
              setTracks((currentTracks) =>
                currentTracks.map((track) =>
                  track.id === trackId
                    ? {
                        id: track.id,
                        fileName: track.fileName,
                        fileSize: track.fileSize,
                        status: 'queued' as const,
                      }
                    : track
                )
              )
            }

            logger.warn('[Home audio queue] reading interrupted', {
              trackId,
              reason: error.message,
              requeued: pendingTrackIdsRef.current[0] === trackId,
            })

            continue
          }

          logger.error('[Home audio queue] reading failed', {
            trackId,
            errorType: error instanceof Error ? error.name : typeof error,
          })

          setTracks((prev) =>
            prev.map((track) =>
              track.id === trackId
                ? {
                    id: trackId,
                    fileName: track.fileName,
                    fileSize: track.fileSize,
                    status: 'error' as const,
                    message: error instanceof Error ? error.message : 'Failed to read metadata',
                  }
                : track
            )
          )
        }
      }
    } finally {
      isQueueRunningRef.current = false
      logQueue('stopped', { pendingCount: pendingTrackIdsRef.current.length })
    }
  }, [])

  const handleAddTracks = (fileList: FileList) => {
    if (isRestoringTracks || isClearingTracks || removingTrackId) {
      return
    }

    const files = Array.from(fileList)
    logQueue('files selected', { selectedCount: files.length })

    const currentFiles = Array.from(filesByTrackIdRef.current.values())
    let pendingTotalSize = currentFiles.reduce((size, file) => size + file.size, 0)
    let acceptedTrackCount = currentFiles.length
    let nextTrackOrder = Math.max(-1, ...Array.from(trackOrderByIdRef.current.values())) + 1
    const acceptedTracks: TrackReadItem[] = []
    const tracksToStore: { id: string; file: File; order: number }[] = []

    for (const file of files) {
      if (acceptedTrackCount >= MAX_AUDIO_FILES) {
        break
      }

      if (!isSupportedAudioFile(file)) {
        continue
      }

      if (file.size > MAX_AUDIO_FILE_SIZE) {
        continue
      }

      pendingTotalSize += file.size

      if (pendingTotalSize > MAX_AUDIO_TOTAL_SIZE) {
        continue
      }

      const trackId = createTrackId()
      const trackOrder = nextTrackOrder

      filesByTrackIdRef.current.set(trackId, file)
      trackOrderByIdRef.current.set(trackId, trackOrder)
      pendingTrackIdsRef.current.push(trackId)
      logQueue('track queued', {
        trackId,
        pendingCount: pendingTrackIdsRef.current.length,
      })

      acceptedTracks.push({
        id: trackId,
        fileName: file.name,
        fileSize: file.size,
        status: 'queued',
      })
      tracksToStore.push({ id: trackId, file, order: trackOrder })

      acceptedTrackCount += 1
      nextTrackOrder += 1
    }

    logQueue('selection accepted', {
      acceptedCount: acceptedTracks.length,
      pendingCount: pendingTrackIdsRef.current.length,
    })

    if (acceptedTracks.length > 0) {
      setTracks((prev) => [...prev, ...acceptedTracks])
      setStorageError(null)

      void enqueueTrackStorageOperation(() => saveStoredTracks(tracksToStore, true)).catch(
        reportTrackStorageError
      )
      void requestPersistentTrackStorage().catch(() => false)
    }

    if (currentFiles.length === 0 && acceptedTracks.length === 1) {
      setSelectedTrackId(acceptedTracks[0].id)
    }

    if (!isQueueRunningRef.current && pendingTrackIdsRef.current.length > 0) {
      logQueue('starting queue after selection', {
        pendingCount: pendingTrackIdsRef.current.length,
      })
      processQueuedTracks()
    }
  }

  const handleSelectTrack = (trackId: string) => {
    setSelectedTrackId(trackId)
    setMetadataEditorTab('single')
  }

  const handleMetadataEditorTabChange = (tab: 'single' | 'album') => {
    setMetadataEditorTab(tab)
  }

  const saveTrack = async (
    trackId: string,
    fileName: string,
    metadata: TrackMetadata,
    coverOperation: AudioProcessingCoverOperation,
    downloadAfterSave: boolean
  ): Promise<TrackSaveResult | null> => {
    const client = workerClientRef.current
    const sourceFile = filesByTrackIdRef.current.get(trackId)

    if (!client || !sourceFile) {
      setSaveState({
        trackId,
        status: 'error',
        message: 'The source MP3 is no longer available',
      })

      return null
    }

    if (
      isQueueRunningRef.current ||
      downloadState?.status === 'downloading' ||
      isClearingTracks ||
      removingTrackId
    ) {
      setSaveState({
        trackId,
        status: 'error',
        message: 'Wait until audio processing finishes',
      })

      return null
    }

    setDownloadState(null)
    setSaveState({ trackId, status: 'saving' })

    try {
      const result = await client.write(sourceFile, metadata, coverOperation)
      const outputFile = new File([result.outputBuffer], fileName, {
        type: sourceFile.type || 'audio/mpeg',
        lastModified: Date.now(),
      })

      filesByTrackIdRef.current.set(trackId, outputFile)
      const trackOrder = trackOrderByIdRef.current.get(trackId)

      if (trackOrder !== undefined) {
        try {
          await enqueueTrackStorageOperation(() =>
            saveStoredTracks([{ id: trackId, file: outputFile, order: trackOrder }])
          )
          setStorageError(null)
        } catch (error) {
          reportTrackStorageError(error)
        }
      }

      let updatedCoverPreviewUrl: string | null = null

      if (coverOperation.mode !== 'keep') {
        const previousCoverPreviewUrl = coverPreviewUrlsRef.current.get(trackId)

        if (previousCoverPreviewUrl) {
          URL.revokeObjectURL(previousCoverPreviewUrl)
        }

        if (result.cover) {
          updatedCoverPreviewUrl = URL.createObjectURL(
            new Blob([result.cover.data], { type: result.cover.mimeType })
          )
          coverPreviewUrlsRef.current.set(trackId, updatedCoverPreviewUrl)
        } else {
          coverPreviewUrlsRef.current.delete(trackId)
        }
      }

      setTracks((currentTracks) =>
        currentTracks.map((track) =>
          track.id === trackId && track.status === 'success'
            ? {
                ...track,
                fileName: outputFile.name,
                fileSize: outputFile.size,
                mimeType: outputFile.type,
                metadata: result.metadata,
                editStatus: 'unchanged',
                coverPreviewUrl:
                  coverOperation.mode === 'keep' ? track.coverPreviewUrl : updatedCoverPreviewUrl,
              }
            : track
        )
      )

      if (downloadAfterSave) {
        downloadFile(outputFile, outputFile.name)
      }

      setSaveState(null)

      return {
        metadata: result.metadata,
        coverPreviewUrl:
          coverOperation.mode === 'keep'
            ? (coverPreviewUrlsRef.current.get(trackId) ?? null)
            : updatedCoverPreviewUrl,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save MP3 metadata'

      setSaveState({ trackId, status: 'error', message })

      return null
    }
  }

  const handleSaveTrack = (
    trackId: string,
    fileName: string,
    metadata: TrackMetadata,
    coverOperation: AudioProcessingCoverOperation,
    downloadAfterSave: boolean
  ): Promise<TrackSaveResult | null> =>
    new Promise((resolve) => {
      const runSave = async () => {
        resolve(await saveTrack(trackId, fileName, metadata, coverOperation, downloadAfterSave))
      }

      saveQueueRef.current = saveQueueRef.current.then(runSave, runSave)
    })

  const handleDownloadAllTracks = async (updates: TrackBatchUpdate[]) => {
    const client = workerClientRef.current

    if (!client) {
      setDownloadState({ status: 'error', message: 'Audio processing worker is not ready' })

      return
    }

    if (
      isQueueRunningRef.current ||
      saveState?.status === 'saving' ||
      downloadState?.status === 'downloading' ||
      isClearingTracks ||
      removingTrackId
    ) {
      setDownloadState({
        status: 'error',
        message: 'Wait until audio processing finishes',
      })

      return
    }

    if (updates.length === 0) {
      setDownloadState({
        status: 'error',
        message: 'There are no tracks to download',
      })

      return
    }

    setDownloadState({ status: 'downloading' })

    try {
      const updatesByTrackId = new Map(updates.map((update) => [update.trackId, update]))
      const outputFiles: File[] = []
      const downloadedTrackIds = new Set<string>()

      for (const track of tracks) {
        if (track.status !== 'success') {
          continue
        }

        const sourceFile = filesByTrackIdRef.current.get(track.id)
        const update = updatesByTrackId.get(track.id)

        if (!sourceFile || !update) {
          throw new Error('A processed MP3 is no longer available')
        }

        const result = await client.write(sourceFile, update.metadata, update.coverOperation)

        outputFiles.push(
          new File([result.outputBuffer], sourceFile.name, {
            type: sourceFile.type || 'audio/mpeg',
            lastModified: Date.now(),
          })
        )
        downloadedTrackIds.add(track.id)
      }

      const result = await client.archive(outputFiles)
      downloadFile(new Blob([result.outputBuffer], { type: 'application/zip' }), 'tracks.zip')
      setTracks((currentTracks) =>
        currentTracks.map((track) =>
          track.status === 'success' && downloadedTrackIds.has(track.id)
            ? { ...track, editStatus: 'unchanged' }
            : track
        )
      )
      setDownloadState(null)
    } catch (error) {
      setDownloadState({
        status: 'error',
        message: error instanceof Error ? error.message : 'Failed to download tracks',
      })
    }
  }

  const handleRemoveTrack = async (trackId: string) => {
    if (
      isQueueRunningRef.current ||
      saveState?.status === 'saving' ||
      downloadState?.status === 'downloading' ||
      isRestoringTracks ||
      isClearingTracks ||
      removingTrackId
    ) {
      return
    }

    const removedTrackIndex = tracks.findIndex((track) => track.id === trackId)

    if (removedTrackIndex === -1) {
      return
    }

    const nextSelectedTrack = [
      ...tracks.slice(removedTrackIndex + 1),
      ...tracks.slice(0, removedTrackIndex),
    ].find((track) => track.id !== trackId && track.status === 'success')

    setRemovingTrackId(trackId)

    try {
      await enqueueTrackStorageOperation(() => deleteStoredTrack(trackId))

      const coverPreviewUrl = coverPreviewUrlsRef.current.get(trackId)

      if (coverPreviewUrl) {
        URL.revokeObjectURL(coverPreviewUrl)
      }

      coverPreviewUrlsRef.current.delete(trackId)
      filesByTrackIdRef.current.delete(trackId)
      trackOrderByIdRef.current.delete(trackId)
      pendingTrackIdsRef.current = pendingTrackIdsRef.current.filter(
        (pendingTrackId) => pendingTrackId !== trackId
      )

      if (tracks.length === 1) {
        metadataEditor.resetMetadataEditor()
      }

      setTracks((currentTracks) => currentTracks.filter((track) => track.id !== trackId))
      setSelectedTrackId((currentSelectedTrackId) =>
        currentSelectedTrackId === trackId
          ? (nextSelectedTrack?.id ?? null)
          : currentSelectedTrackId
      )
      setSaveState((currentSaveState) =>
        currentSaveState?.trackId === trackId ? null : currentSaveState
      )
      setStorageError(null)
    } catch (error) {
      reportTrackStorageError(error)
    } finally {
      if (isScreenMountedRef.current) {
        setRemovingTrackId(null)
      }
    }
  }

  const handleClearTracks = async () => {
    if (
      isQueueRunningRef.current ||
      saveState?.status === 'saving' ||
      downloadState?.status === 'downloading' ||
      isRestoringTracks ||
      isClearingTracks ||
      removingTrackId
    ) {
      return
    }

    const shouldClearTracks = window.confirm(
      'Remove all tracks from this editor and browser storage? Your original files will not be deleted.'
    )

    if (!shouldClearTracks) {
      return
    }

    setIsClearingTracks(true)

    try {
      await enqueueTrackStorageOperation(clearStoredTracks)

      for (const url of coverPreviewUrlsRef.current.values()) {
        URL.revokeObjectURL(url)
      }

      coverPreviewUrlsRef.current.clear()
      filesByTrackIdRef.current.clear()
      trackOrderByIdRef.current.clear()
      pendingTrackIdsRef.current = []
      metadataEditor.resetMetadataEditor()
      setTracks([])
      setSelectedTrackId(null)
      setMetadataEditorTab('single')
      setSaveState(null)
      setDownloadState(null)
      setStorageError(null)
    } catch (error) {
      reportTrackStorageError(error)
    } finally {
      if (isScreenMountedRef.current) {
        setIsClearingTracks(false)
      }
    }
  }

  useEffect(() => {
    const client = new AudioProcessingWorkerClient()
    const currentCoverUrls = coverPreviewUrlsRef.current
    const currentFiles = filesByTrackIdRef.current
    const currentTrackOrders = trackOrderByIdRef.current
    let isDisposed = false
    let restoreAttempt = 0

    isScreenMountedRef.current = true
    workerClientRef.current = client
    logQueue('worker client initialized')

    const restoreTracks = async (reason: 'initial' | 'pageshow') => {
      const currentRestoreAttempt = ++restoreAttempt
      const startedAt = performance.now()
      setIsRestoreReloadAvailable(false)

      const reloadAvailabilityTimeoutId = window.setTimeout(() => {
        if (!isDisposed && currentRestoreAttempt === restoreAttempt) {
          setIsRestoreReloadAvailable(true)
          logTrackRestore('reload action shown', {
            attempt: currentRestoreAttempt,
            elapsedMs: Math.round(performance.now() - startedAt),
          })
        }
      }, RESTORE_RELOAD_DELAY_MS)

      logTrackRestore('attempt started', {
        attempt: currentRestoreAttempt,
        reason,
        fileReferenceCount: currentFiles.size,
      })

      try {
        const storedTracks = await loadStoredTracks()

        if (isDisposed || currentRestoreAttempt !== restoreAttempt) {
          logTrackRestore('attempt result ignored', {
            attempt: currentRestoreAttempt,
            isDisposed,
            isSuperseded: currentRestoreAttempt !== restoreAttempt,
            elapsedMs: Math.round(performance.now() - startedAt),
          })
          return
        }

        const restoredTracks: TrackReadItem[] = []
        let restoredTotalSize = 0
        let skippedTrackCount = 0

        for (const storedTrack of storedTracks) {
          const nextTotalSize = restoredTotalSize + storedTrack.file.size

          if (
            restoredTracks.length >= MAX_AUDIO_FILES ||
            !isSupportedAudioFile(storedTrack.file) ||
            storedTrack.file.size > MAX_AUDIO_FILE_SIZE ||
            nextTotalSize > MAX_AUDIO_TOTAL_SIZE
          ) {
            skippedTrackCount += 1
            continue
          }

          currentFiles.set(storedTrack.id, storedTrack.file)
          currentTrackOrders.set(storedTrack.id, storedTrack.order)
          pendingTrackIdsRef.current.push(storedTrack.id)
          restoredTracks.push({
            id: storedTrack.id,
            fileName: storedTrack.file.name,
            fileSize: storedTrack.file.size,
            status: 'queued',
          })
          restoredTotalSize = nextTotalSize
        }

        if (restoredTracks.length > 0) {
          setTracks(restoredTracks)

          if (restoredTracks.length === 1) {
            setSelectedTrackId(restoredTracks[0].id)
          }

          void processQueuedTracks()
        }

        if (skippedTrackCount > 0) {
          setStorageError('Some saved tracks could not be restored because they exceed file limits')
        }

        logTrackRestore('attempt succeeded', {
          attempt: currentRestoreAttempt,
          storedCount: storedTracks.length,
          restoredCount: restoredTracks.length,
          skippedCount: skippedTrackCount,
          elapsedMs: Math.round(performance.now() - startedAt),
        })

        void requestPersistentTrackStorage().catch(() => false)
      } catch (error) {
        if (!isDisposed && currentRestoreAttempt === restoreAttempt) {
          logger.error('[Home track restore] attempt failed', {
            attempt: currentRestoreAttempt,
            elapsedMs: Math.round(performance.now() - startedAt),
            errorType: error instanceof Error ? error.name : typeof error,
          })
          reportTrackStorageError(error)
        } else {
          logTrackRestore('attempt error ignored', {
            attempt: currentRestoreAttempt,
            isDisposed,
            isSuperseded: currentRestoreAttempt !== restoreAttempt,
            elapsedMs: Math.round(performance.now() - startedAt),
          })
        }
      } finally {
        window.clearTimeout(reloadAvailabilityTimeoutId)

        if (!isDisposed && currentRestoreAttempt === restoreAttempt) {
          setIsRestoringTracks(false)
          setIsRestoreReloadAvailable(false)
          logTrackRestore('restoring state cleared', {
            attempt: currentRestoreAttempt,
            elapsedMs: Math.round(performance.now() - startedAt),
          })
        }
      }
    }

    const handlePageShow = (event: PageTransitionEvent) => {
      logTrackRestore('pageshow', {
        persisted: event.persisted,
        fileReferenceCount: currentFiles.size,
        pendingCount: pendingTrackIdsRef.current.length,
        isQueueRunning: isQueueRunningRef.current,
      })

      if (!event.persisted) {
        return
      }

      workerClientRef.current?.restart()

      if (currentFiles.size > 0) {
        setIsRestoringTracks(false)
        setIsRestoreReloadAvailable(false)
        return
      }

      setIsRestoringTracks(true)
      void restoreTracks('pageshow')
    }

    const handlePageHide = (event: PageTransitionEvent) => {
      logTrackRestore('pagehide', {
        persisted: event.persisted,
        fileReferenceCount: currentFiles.size,
        pendingCount: pendingTrackIdsRef.current.length,
        isQueueRunning: isQueueRunningRef.current,
      })
    }

    window.addEventListener('pageshow', handlePageShow)
    window.addEventListener('pagehide', handlePageHide)
    void restoreTracks('initial')

    return () => {
      isDisposed = true
      restoreAttempt += 1
      isScreenMountedRef.current = false
      window.removeEventListener('pageshow', handlePageShow)
      window.removeEventListener('pagehide', handlePageHide)
      logTrackRestore('screen effect disposed', {
        finalAttempt: restoreAttempt,
        fileReferenceCount: currentFiles.size,
        pendingCount: pendingTrackIdsRef.current.length,
        isQueueRunning: isQueueRunningRef.current,
      })

      for (const url of currentCoverUrls.values()) {
        URL.revokeObjectURL(url)
      }

      currentCoverUrls.clear()
      currentFiles.clear()
      currentTrackOrders.clear()
      pendingTrackIdsRef.current = []
      client.dispose()
      workerClientRef.current = null
      logQueue('worker client disposed')
    }
  }, [processQueuedTracks, reportTrackStorageError])

  const isSaving = saveState?.status === 'saving'
  const isDownloading = downloadState?.status === 'downloading'
  const hasPendingReads = tracks.some(
    (track) => track.status === 'queued' || track.status === 'reading'
  )
  const hasSuccessfulTracks = tracks.some((track) => track.status === 'success')
  const saveError =
    saveState?.status === 'error' && saveState.trackId === selectedTrackId
      ? saveState.message
      : null
  const downloadError = downloadState?.status === 'error' ? downloadState.message : null
  const metadataEditor = useMetadataEditorHook({
    tracks,
    onSave: handleSaveTrack,
    onDownloadAllTracks: handleDownloadAllTracks,
  })

  return {
    tracks,
    selectedTrackId,
    metadataEditorTab,
    isRestoringTracks,
    isRestoreReloadAvailable,
    isSaving,
    isSaveBlocked:
      isSaving || isDownloading || hasPendingReads || isClearingTracks || Boolean(removingTrackId),
    saveError,
    isDownloading,
    isDownloadAllBlocked:
      isSaving ||
      isDownloading ||
      hasPendingReads ||
      isClearingTracks ||
      Boolean(removingTrackId) ||
      !hasSuccessfulTracks,
    downloadError,
    isClearingTracks,
    removingTrackId,
    isTrackRemovalBlocked:
      isSaving || isDownloading || hasPendingReads || isClearingTracks || Boolean(removingTrackId),
    isClearTracksBlocked:
      isSaving || isDownloading || hasPendingReads || isClearingTracks || Boolean(removingTrackId),
    storageError,
    metadataEditor,
    handleReloadPage: () => window.location.reload(),
    handleAddTracks,
    handleClearTracks,
    handleDownloadAllTracks,
    handleMetadataEditorTabChange,
    handleRemoveTrack,
    handleSaveTrack,
    handleSelectTrack,
  }
}
