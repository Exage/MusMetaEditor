'use client'

import { useEffect, useRef, useState } from 'react'
import {
  MAX_AUDIO_FILE_SIZE,
  MAX_AUDIO_FILES,
  MAX_AUDIO_TOTAL_SIZE,
  SUPPORTED_AUDIO_FORMATS,
} from '@/app/shared/constants'
import type { TrackMetadata } from '@/app/shared/interface'
import type { TrackDownloadState, TrackReadItem, TrackSaveState } from './home.types'
import { AudioProcessingWorkerClient } from './workers/audio-processing.worker-client'
import type { AudioProcessingCoverOperation } from './workers/audio-processing.types'

let trackIdCounter = 0

const createTrackId = () => `track_${Date.now()}_${++trackIdCounter}`

const logQueue = (event: string, details: Record<string, unknown> = {}) => {
  console.info('[Home audio queue]', event, details)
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
  const [saveState, setSaveState] = useState<TrackSaveState>(null)
  const [downloadState, setDownloadState] = useState<TrackDownloadState>(null)

  const workerClientRef = useRef<AudioProcessingWorkerClient | null>(null)
  const filesByTrackIdRef = useRef(new Map<string, File>())
  const pendingTrackIdsRef = useRef<string[]>([])
  const isQueueRunningRef = useRef(false)
  const coverPreviewUrlsRef = useRef(new Map<string, string>())

  const processQueuedTracks = async () => {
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
          console.warn('[Home audio queue] removed missing track file', { trackId })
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
            (error.message === 'Audio reading was cancelled' ||
              error.message === 'Audio worker was disposed')
          ) {
            console.warn('[Home audio queue] reading interrupted', { trackId })

            return
          }

          console.error('[Home audio queue] reading failed', {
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

      // A track can be queued after the loop sees an empty queue but before this flag resets.
      if (pendingTrackIdsRef.current.length > 0) {
        logQueue('restarting to process tracks added during shutdown', {
          pendingCount: pendingTrackIdsRef.current.length,
        })
        void processQueuedTracks()
      }
    }
  }

  const handleAddTracks = (fileList: FileList) => {
    const files = Array.from(fileList)
    logQueue('files selected', { selectedCount: files.length })

    const currentFiles = Array.from(filesByTrackIdRef.current.values())
    let pendingTotalSize = currentFiles.reduce((size, file) => size + file.size, 0)
    let candidateIndex = currentFiles.length
    const acceptedTracks: TrackReadItem[] = []

    for (const file of files) {
      if (candidateIndex >= MAX_AUDIO_FILES) {
        break
      }

      const hasSupportedMimeType = SUPPORTED_AUDIO_FORMATS.mp3.mimeTypes.includes(
        file.type as (typeof SUPPORTED_AUDIO_FORMATS.mp3.mimeTypes)[number]
      )
      const hasSupportedExtension = SUPPORTED_AUDIO_FORMATS.mp3.extensions.some((ext) =>
        file.name.toLowerCase().endsWith(`.${ext}`)
      )

      if (!hasSupportedMimeType && !hasSupportedExtension) {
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

      filesByTrackIdRef.current.set(trackId, file)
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

      candidateIndex += 1
    }

    logQueue('selection accepted', {
      acceptedCount: acceptedTracks.length,
      pendingCount: pendingTrackIdsRef.current.length,
    })

    if (acceptedTracks.length > 0) {
      setTracks((prev) => [...prev, ...acceptedTracks])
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
  }

  const handleSaveTrack = async (
    trackId: string,
    fileName: string,
    metadata: TrackMetadata,
    coverOperation: AudioProcessingCoverOperation
  ): Promise<TrackMetadata | null> => {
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

    if (isQueueRunningRef.current || downloadState?.status === 'downloading') {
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
                editStatus: 'modified',
                coverPreviewUrl:
                  coverOperation.mode === 'keep' ? track.coverPreviewUrl : updatedCoverPreviewUrl,
              }
            : track
        )
      )

      setSaveState(null)

      return result.metadata
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save MP3 metadata'

      setSaveState({ trackId, status: 'error', message })

      return null
    }
  }

  const handleDownloadAllTracks = async () => {
    const client = workerClientRef.current

    if (!client) {
      setDownloadState({ status: 'error', message: 'Audio processing worker is not ready' })

      return
    }

    const files: File[] = []
    const downloadedTrackIds = new Set<string>()

    for (const track of tracks) {
      if (track.status !== 'success') {
        continue
      }

      const file = filesByTrackIdRef.current.get(track.id)

      if (!file) {
        setDownloadState({
          status: 'error',
          message: 'A processed MP3 is no longer available',
        })

        return
      }

      files.push(file)
      downloadedTrackIds.add(track.id)
    }

    if (
      isQueueRunningRef.current ||
      saveState?.status === 'saving' ||
      downloadState?.status === 'downloading'
    ) {
      setDownloadState({
        status: 'error',
        message: 'Wait until audio processing finishes',
      })

      return
    }

    if (files.length === 0) {
      setDownloadState({
        status: 'error',
        message: 'There are no tracks to download',
      })

      return
    }

    setDownloadState({ status: 'downloading' })

    try {
      const result = await client.archive(files)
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

  const handleDownloadTrack = (trackId: string) => {
    const track = tracks.find((item) => item.id === trackId)
    const file = filesByTrackIdRef.current.get(trackId)

    if (!track || track.status !== 'success' || track.editStatus !== 'modified') {
      setDownloadState({
        status: 'error',
        message: 'Save changes before downloading the track',
      })

      return
    }

    if (!file) {
      setDownloadState({
        status: 'error',
        message: 'The selected MP3 is no longer available',
      })

      return
    }

    setDownloadState(null)
    downloadFile(file, file.name)
    setTracks((currentTracks) =>
      currentTracks.map((item) =>
        item.id === trackId && item.status === 'success'
          ? { ...item, editStatus: 'unchanged' }
          : item
      )
    )
  }

  useEffect(() => {
    const client = new AudioProcessingWorkerClient()
    const currentCoverUrls = coverPreviewUrlsRef.current
    const currentFiles = filesByTrackIdRef.current

    workerClientRef.current = client
    logQueue('worker client initialized')

    return () => {
      for (const url of currentCoverUrls.values()) {
        URL.revokeObjectURL(url)
      }

      currentCoverUrls.clear()
      currentFiles.clear()
      pendingTrackIdsRef.current = []
      client.dispose()
      workerClientRef.current = null
      logQueue('worker client disposed')
    }
  }, [])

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

  return {
    tracks,
    selectedTrackId,
    isSaving,
    isSaveBlocked: isSaving || isDownloading || hasPendingReads,
    saveError,
    isDownloading,
    isDownloadBlocked: isSaving || isDownloading || hasPendingReads,
    isDownloadAllBlocked: isSaving || isDownloading || hasPendingReads || !hasSuccessfulTracks,
    downloadError,
    handleAddTracks,
    handleDownloadAllTracks,
    handleDownloadTrack,
    handleSaveTrack,
    handleSelectTrack,
  }
}
