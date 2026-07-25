'use client'

import { useEffect, useRef, useState } from 'react'
import {
  MAX_AUDIO_FILE_SIZE,
  MAX_AUDIO_FILES,
  MAX_AUDIO_TOTAL_SIZE,
  SUPPORTED_AUDIO_FORMATS,
} from '@/app/shared/constants'
import type { TrackReadItem } from './home.types'
import { AudioProcessingWorkerClient } from './workers/audio-processing.worker-client'

let trackIdCounter = 0

const createTrackId = () => `track_${Date.now()}_${++trackIdCounter}`

const logQueue = (event: string, details: Record<string, unknown> = {}) => {
  console.info('[Home audio queue]', event, details)
}

export function useHomeScreenHook() {
  const [tracks, setTracks] = useState<TrackReadItem[]>([])

  console.log(tracks)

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

  return {
    tracks,
    handleAddTracks,
  }
}
