import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import JSZip from 'jszip'
import type { TrackMetadataFormValues, TTrackCoverMode } from '@/app/shared/interface'
import {
  MAX_AUDIO_FILE_SIZE,
  MAX_AUDIO_FILES,
  MAX_AUDIO_TOTAL_SIZE,
  MAX_COVER_FILE_SIZE,
  SUPPORTED_COVER_MIME_TYPES,
} from '@/app/shared/constants'
import { AudioProcessingWorkerClient } from './workers/audio-processing.worker-client'
import type {
  AudioProcessingCoverMimeType,
  AudioProcessingObservedId3Version,
  AudioProcessingProgressStage,
  AudioProcessingWriteResult,
} from './workers/audio-processing.types'

const ACCEPTED_AUDIO_MIME_TYPES = new Set(['audio/mpeg', 'audio/mp3'])

export type TrackItem = {
  id: string
  file: File
  fileName: string
  fileSize: number
  metadata: TrackMetadataFormValues['metadata'] | null
  initialMetadata: TrackMetadataFormValues['metadata'] | null
  cover: TrackMetadataFormValues['cover'] | null
  coverPreviewUrl: string | null
  error: string | null
  errorSource: 'read' | 'write' | null
  isMetadataOpen: boolean
  status: 'selected' | 'reading' | 'read' | 'error'
}

type ReadTrackItem = TrackItem & {
  metadata: TrackMetadataFormValues['metadata']
  status: 'read'
}

type ProcessingProgress = {
  phase: 'read' | 'write'
  current: number
  total: number
} | null

let trackIdCounter = 0

const isReadTrack = (track: TrackItem): track is ReadTrackItem =>
  track.status === 'read' && track.metadata !== null

const createTrackFromFile = (file: File, status: TrackItem['status'] = 'selected'): TrackItem => {
  trackIdCounter += 1

  return {
    id: `track_${Date.now()}_${trackIdCounter}`,
    file,
    fileName: file.name,
    fileSize: file.size,
    metadata: null,
    initialMetadata: null,
    cover: null,
    coverPreviewUrl: null,
    error: null,
    errorSource: null,
    isMetadataOpen: false,
    status,
  }
}

const getTrackFileValidationError = (
  file: File,
  nextTotalSizeAfterAdd: number,
  candidateIndex: number
) => {
  if (!ACCEPTED_AUDIO_MIME_TYPES.has(file.type) && !file.name.toLowerCase().endsWith('.mp3')) {
    return `"${file.name}" is not a supported audio format`
  }

  if (file.size > MAX_AUDIO_FILE_SIZE) {
    return `"${file.name}" is too large`
  }

  if (nextTotalSizeAfterAdd > MAX_AUDIO_TOTAL_SIZE) {
    return `"${file.name}" would exceed the batch size limit`
  }

  if (candidateIndex + 1 > MAX_AUDIO_FILES) {
    return 'Track limit exceeded'
  }

  return null
}

export type TAlbumMetadataMode = 'per-track' | 'all-tracks'

type WorkerPocCheck = {
  label: string
  passed: boolean
  details: string
}

type WorkerPocScenarioResult = {
  label: string
  passed: boolean
  checks: WorkerPocCheck[]
}

type WorkerPocReport = {
  inputVersion: AudioProcessingObservedId3Version
  inputCoverLabel: string
  scenarios: WorkerPocScenarioResult[]
}

const POC_TRACK_ID = 'worker-poc'

const POC_EXPECTED_METADATA: TrackMetadataFormValues['metadata'] = {
  title: 'Тестовый трек 🚀 with a longer title for unicode coverage',
  artist: 'Исполнитель 😀',
  album: 'Большой альбом with emoji 🎧 and long text coverage',
  albumArtist: 'Общий артист 🌍',
  genre: 'Electronic / Test',
  year: 2026,
  trackNumber: 7,
  totalTracks: 13,
  discNumber: 2,
  totalDiscs: 3,
  comment: 'Комментарий с кириллицей, emoji 😎 и длинной строкой для проверки.',
  composer: 'Композитор 🎼',
  copyright: '© MusMetaEdit 2026',
  bpm: 128,
  language: 'rus',
}

const formatValue = (value: string | number | undefined | null) => {
  if (value === undefined || value === null || value === '') {
    return 'empty'
  }

  return String(value)
}

const createMetadataFieldCheck = (
  label: string,
  frameId: string,
  expectedValue: string | number | undefined,
  actualValue: string | number | undefined,
  presentFrameIds: string[]
): WorkerPocCheck => {
  const shouldExist = expectedValue !== undefined && expectedValue !== ''
  const frameExists = presentFrameIds.includes(frameId)
  const passed = expectedValue === actualValue && frameExists === shouldExist

  return {
    label,
    passed,
    details: `${frameId}: expected ${formatValue(expectedValue)}, got ${formatValue(actualValue)}`,
  }
}

const createVersionCheck = (
  expectedVersion: AudioProcessingObservedId3Version,
  actualVersion: AudioProcessingObservedId3Version
): WorkerPocCheck => ({
  label: 'ID3 version',
  passed: expectedVersion === actualVersion,
  details: `expected ${expectedVersion}, got ${actualVersion}`,
})

const createCoverCheck = (
  label: string,
  expected: {
    exists: boolean
    mimeType?: AudioProcessingCoverMimeType
  },
  actual: AudioProcessingWriteResult['cover']
): WorkerPocCheck => {
  const actualExists = Boolean(actual)
  const actualMimeType = actual?.mimeType
  const passed =
    expected.exists === actualExists && (!expected.mimeType || expected.mimeType === actualMimeType)

  return {
    label,
    passed,
    details: `expected ${expected.exists ? (expected.mimeType ?? 'cover') : 'no cover'}, got ${
      actualExists ? (actualMimeType ?? 'cover') : 'no cover'
    }`,
  }
}

type WorkerPocCoverExpectation = Parameters<typeof createCoverCheck>[1]

const buildScenarioChecks = (
  outputVersion: 3 | 4,
  result: AudioProcessingWriteResult,
  coverExpectation: WorkerPocCoverExpectation
) => {
  const expectedMetadata = POC_EXPECTED_METADATA
  const expectedVersion = outputVersion === 4 ? '2.4' : '2.3'

  return [
    createVersionCheck(expectedVersion, result.id3Version),
    createMetadataFieldCheck(
      'Title / TIT2',
      'TIT2',
      expectedMetadata.title,
      result.metadata.title,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Artist / TPE1',
      'TPE1',
      expectedMetadata.artist,
      result.metadata.artist,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Album / TALB',
      'TALB',
      expectedMetadata.album,
      result.metadata.album,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Album artist / TPE2',
      'TPE2',
      expectedMetadata.albumArtist,
      result.metadata.albumArtist,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Genre / TCON',
      'TCON',
      expectedMetadata.genre,
      result.metadata.genre,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      outputVersion === 4 ? 'Year / TDRC' : 'Year / TYER',
      outputVersion === 4 ? 'TDRC' : 'TYER',
      expectedMetadata.year,
      result.metadata.year,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Track number / TRCK',
      'TRCK',
      expectedMetadata.trackNumber,
      result.metadata.trackNumber,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Total tracks / TRCK',
      'TRCK',
      expectedMetadata.totalTracks,
      result.metadata.totalTracks,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Disc number / TPOS',
      'TPOS',
      expectedMetadata.discNumber,
      result.metadata.discNumber,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Total discs / TPOS',
      'TPOS',
      expectedMetadata.totalDiscs,
      result.metadata.totalDiscs,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Comment / COMM',
      'COMM',
      expectedMetadata.comment,
      result.metadata.comment,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Composer / TCOM',
      'TCOM',
      expectedMetadata.composer,
      result.metadata.composer,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Copyright / TCOP',
      'TCOP',
      expectedMetadata.copyright,
      result.metadata.copyright,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'BPM / TBPM',
      'TBPM',
      expectedMetadata.bpm,
      result.metadata.bpm,
      result.presentFrameIds
    ),
    createMetadataFieldCheck(
      'Language / TLAN',
      'TLAN',
      expectedMetadata.language,
      result.metadata.language,
      result.presentFrameIds
    ),
    createCoverCheck('Cover', coverExpectation, result.cover),
  ]
}

const createScenarioResult = (
  label: string,
  checks: WorkerPocCheck[]
): WorkerPocScenarioResult => ({
  label,
  passed: checks.every((check) => check.passed),
  checks,
})

const getWorkerPocCoverValidationError = (file: File) => {
  if (
    !SUPPORTED_COVER_MIME_TYPES.includes(file.type as (typeof SUPPORTED_COVER_MIME_TYPES)[number])
  ) {
    return 'Replacement cover must be JPEG, PNG, or WebP'
  }

  if (file.size > MAX_COVER_FILE_SIZE) {
    return 'Replacement cover is too large'
  }

  return null
}

const getProgressLabel = (
  stage: AudioProcessingProgressStage,
  phase?: 'read' | 'write',
  current?: number,
  total?: number
) => {
  const prefix =
    phase && total
      ? phase === 'read'
        ? `Reading ${current} of ${total}`
        : `Saving ${current} of ${total}`
      : ''

  const stageLabel = (() => {
    switch (stage) {
      case 'reading-source':
        return phase === 'write' ? 'Preparing source file' : 'Reading file'
      case 'loading-binary':
        return 'Loading MP3 bytes'
      case 'writing-tags':
        return 'Writing tags'
      case 'verifying-output':
        return 'Verifying output'
      default:
        return 'Processing'
    }
  })()

  return prefix ? `${prefix}: ${stageLabel}` : stageLabel
}

export function useHomeScreenHook() {
  const [tracks, setTracks] = useState<TrackItem[]>([])
  const [coverMode, setCoverMode] = useState<TTrackCoverMode>('keep-per-track')
  const [batchCover, setBatchCover] = useState<TrackMetadataFormValues['cover'] | null>(null)
  const [albumMetadataMode, setAlbumMetadataMode] = useState<TAlbumMetadataMode>('per-track')
  const [batchAlbumTitle, setBatchAlbumTitle] = useState('')
  const [batchAlbumArtist, setBatchAlbumArtist] = useState('')
  const [batchYear, setBatchYear] = useState('')
  const [isSaving, setIsSaving] = useState<boolean>(false)
  const [batchError, setBatchError] = useState<string | null>(null)
  const [processingProgress, setProcessingProgress] = useState<ProcessingProgress>(null)
  const [workerPocAudioFile, setWorkerPocAudioFile] = useState<File | null>(null)
  const [workerPocCoverFile, setWorkerPocCoverFile] = useState<File | null>(null)
  const [workerPocCoverDescription, setWorkerPocCoverDescription] = useState('Worker POC cover')
  const [workerPocIncludeV24, setWorkerPocIncludeV24] = useState(false)
  const [workerPocProgressLabel, setWorkerPocProgressLabel] = useState<string | null>(null)
  const [workerPocError, setWorkerPocError] = useState<string | null>(null)
  const [workerPocReport, setWorkerPocReport] = useState<WorkerPocReport | null>(null)
  const [workerPocIsRunning, setWorkerPocIsRunning] = useState(false)
  const [workerPocDownloadLabel, setWorkerPocDownloadLabel] = useState<string | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  const batchCoverInputRef = useRef<HTMLInputElement>(null)
  const workerClientRef = useRef<AudioProcessingWorkerClient | null>(null)
  const workerPocDownloadUrlRef = useRef<string | null>(null)
  const isCancelledRef = useRef(false)
  const activeTrackIdsRef = useRef(new Set<string>())

  const readTracks = useMemo(() => tracks.filter(isReadTrack), [tracks])
  const canSave =
    readTracks.length > 0 && (coverMode !== 'replace-all' || Boolean(batchCover?.file))

  const createCoverPreviewUrl = useCallback((coverData: ArrayBuffer, mimeType?: string) => {
    const blob = new Blob([coverData], { type: mimeType ?? 'image/jpeg' })
    return URL.createObjectURL(blob)
  }, [])

  const revokeCoverPreviewUrl = useCallback((url: string | null) => {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url)
    }
  }, [])

  const revokeAllCoverUrls = useCallback(
    (trackList: TrackItem[]) => {
      for (const track of trackList) {
        revokeCoverPreviewUrl(track.coverPreviewUrl)
      }
    },
    [revokeCoverPreviewUrl]
  )

  const readTracksSequentially = async (tracksToRead: TrackItem[]) => {
    const workerClient = workerClientRef.current

    if (!workerClient || tracksToRead.length === 0) {
      return
    }

    const activeIds = new Set(tracksToRead.map((t) => t.id))
    const prevActiveIds = activeTrackIdsRef.current

    for (const id of prevActiveIds) {
      activeIds.add(id)
    }

    activeTrackIdsRef.current = activeIds
    isCancelledRef.current = false
    setProcessingProgress({ phase: 'read', current: 0, total: tracksToRead.length })

    for (const [index, track] of tracksToRead.entries()) {
      if (isCancelledRef.current || !activeTrackIdsRef.current.has(track.id)) {
        setTracks((prev) =>
          prev.map((t) =>
            t.id === track.id && t.status === 'reading'
              ? { ...t, status: 'selected' as const, error: null, errorSource: null }
              : t
          )
        )

        continue
      }

      setProcessingProgress({ phase: 'read', current: index + 1, total: tracksToRead.length })

      try {
        const result = await workerClient.read(
          {
            trackId: track.id,
            file: track.file,
          },
          {
            onProgress: () => {
              setProcessingProgress({
                phase: 'read',
                current: index + 1,
                total: tracksToRead.length,
              })
            },
          }
        )

        if (isCancelledRef.current || !activeTrackIdsRef.current.has(track.id)) {
          continue
        }

        const previewUrl = result.cover?.data
          ? createCoverPreviewUrl(result.cover.data, result.cover.mimeType)
          : null

        setTracks((prev) =>
          prev.map((t) => {
            if (t.id !== track.id) {
              return t
            }

            return {
              ...t,
              metadata: result.metadata,
              initialMetadata: result.metadata,
              cover: result.cover
                ? {
                    mimeType: result.cover.mimeType,
                    description: result.cover.description,
                  }
                : null,
              coverPreviewUrl: previewUrl,
              error: null,
              errorSource: null,
              status: 'read' as const,
            }
          })
        )
      } catch (err) {
        if (isCancelledRef.current || !activeTrackIdsRef.current.has(track.id)) {
          continue
        }

        const message = err instanceof Error ? err.message : 'Failed to read metadata'

        setTracks((prev) =>
          prev.map((t) =>
            t.id === track.id
              ? { ...t, error: message, errorSource: 'read' as const, status: 'error' as const }
              : t
          )
        )
      }
    }

    setProcessingProgress(null)
  }

  const handleAddTracks = (files: File[]) => {
    const currentTotalSize = tracks.reduce((size, track) => size + track.file.size, 0)
    let pendingTotalSize = currentTotalSize
    let candidateIndex = tracks.length
    const errors: string[] = []
    const acceptedTracks: TrackItem[] = []

    for (const file of files) {
      const nextTotalSizeAfterAdd = pendingTotalSize + file.size
      const validationError = getTrackFileValidationError(
        file,
        nextTotalSizeAfterAdd,
        candidateIndex
      )

      if (validationError) {
        errors.push(validationError)

        continue
      }

      acceptedTracks.push(createTrackFromFile(file, 'reading'))
      pendingTotalSize = nextTotalSizeAfterAdd
      candidateIndex += 1
    }

    if (errors.length > 0) {
      const uniqueErrors = Array.from(new Set(errors))

      setBatchError(uniqueErrors.join('; '))
    } else {
      setBatchError(null)
    }

    if (acceptedTracks.length > 0) {
      if (tracks.length + acceptedTracks.length === 1) {
        setCoverMode('replace-all')
      }

      setTracks((prev) => [...prev, ...acceptedTracks])
      void readTracksSequentially(acceptedTracks)
    }
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const incomingFiles = Array.from(event.currentTarget.files ?? [])

    handleAddTracks(incomingFiles)
    event.currentTarget.value = ''
  }

  const clearWorkerPocDownload = () => {
    if (workerPocDownloadUrlRef.current) {
      URL.revokeObjectURL(workerPocDownloadUrlRef.current)
      workerPocDownloadUrlRef.current = null
    }

    setWorkerPocDownloadLabel(null)
  }

  const createWorkerPocDownload = (fileName: string, buffer: ArrayBuffer) => {
    clearWorkerPocDownload()

    const url = URL.createObjectURL(
      new Blob([buffer], {
        type: 'audio/mpeg',
      })
    )

    workerPocDownloadUrlRef.current = url
    setWorkerPocDownloadLabel(fileName)
  }

  const runWorkerPocWrite = async (
    file: File,
    label: string,
    outputVersion: 3 | 4,
    coverExpectation: WorkerPocCoverExpectation,
    coverOperation:
      | {
          mode: 'keep'
        }
      | {
          mode: 'remove'
        }
      | {
          mode: 'replace'
          coverFile: File
          description?: string
        },
    shouldKeepDownload: boolean,
    strict?: boolean
  ) => {
    const workerClient = workerClientRef.current

    if (!workerClient) {
      throw new Error('Audio processing worker is not ready')
    }

    const result = await workerClient.write(
      {
        trackId: POC_TRACK_ID,
        file,
        metadata: POC_EXPECTED_METADATA,
        coverOperation,
        outputVersion,
        strict,
        includeUnsupported: false,
      },
      {
        onProgress: (stage) => {
          setWorkerPocProgressLabel(getProgressLabel(stage))
        },
      }
    )

    if (shouldKeepDownload) {
      createWorkerPocDownload(`worker-poc-${label}.mp3`, result.outputBuffer)
    }

    return createScenarioResult(label, buildScenarioChecks(outputVersion, result, coverExpectation))
  }

  const handleWorkerPocAudioFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0] ?? null

    setWorkerPocAudioFile(file)
    setWorkerPocError(null)
    setWorkerPocReport(null)
    clearWorkerPocDownload()
    event.currentTarget.value = ''
  }

  const handleWorkerPocCoverFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0] ?? null

    setWorkerPocCoverFile(file)
    setWorkerPocError(null)
    setWorkerPocReport(null)
    event.currentTarget.value = ''
  }

  const handleWorkerPocRun = async () => {
    if (!workerPocAudioFile || workerPocIsRunning) {
      return
    }

    const audioValidationError = getTrackFileValidationError(
      workerPocAudioFile,
      workerPocAudioFile.size,
      0
    )

    if (audioValidationError) {
      setWorkerPocError(audioValidationError)

      return
    }

    if (workerPocCoverFile) {
      const coverValidationError = getWorkerPocCoverValidationError(workerPocCoverFile)

      if (coverValidationError) {
        setWorkerPocError(coverValidationError)

        return
      }
    }

    const workerClient = workerClientRef.current

    if (!workerClient) {
      setWorkerPocError('Audio processing worker is not ready')

      return
    }

    setWorkerPocIsRunning(true)
    setWorkerPocError(null)
    setWorkerPocReport(null)
    setWorkerPocProgressLabel('Reading source file')
    clearWorkerPocDownload()

    try {
      const sourceReadResult = await workerClient.read(
        {
          trackId: POC_TRACK_ID,
          file: workerPocAudioFile,
        },
        {
          onProgress: (stage) => {
            setWorkerPocProgressLabel(getProgressLabel(stage))
          },
        }
      )

      const scenarios: WorkerPocScenarioResult[] = []
      const inputHasCover = Boolean(sourceReadResult.cover)

      scenarios.push(
        await runWorkerPocWrite(
          workerPocAudioFile,
          'keep-v23',
          3,
          {
            exists: inputHasCover,
            mimeType: sourceReadResult.cover?.mimeType,
          },
          {
            mode: 'keep',
          },
          true
        )
      )

      scenarios.push(
        await runWorkerPocWrite(
          workerPocAudioFile,
          'remove-v23',
          3,
          {
            exists: false,
          },
          {
            mode: 'remove',
          },
          false
        )
      )

      if (workerPocCoverFile) {
        scenarios.push(
          await runWorkerPocWrite(
            workerPocAudioFile,
            'replace-v23',
            3,
            {
              exists: true,
              mimeType: workerPocCoverFile.type as AudioProcessingCoverMimeType,
            },
            {
              mode: 'replace',
              coverFile: workerPocCoverFile,
              description: workerPocCoverDescription,
            },
            false
          )
        )
      }

      if (workerPocIncludeV24) {
        scenarios.push(
          await runWorkerPocWrite(
            workerPocAudioFile,
            'keep-v24',
            4,
            {
              exists: inputHasCover,
              mimeType: sourceReadResult.cover?.mimeType,
            },
            {
              mode: 'keep',
            },
            false
          )
        )

        scenarios.push(
          await runWorkerPocWrite(
            workerPocAudioFile,
            'remove-v24',
            4,
            {
              exists: false,
            },
            {
              mode: 'remove',
            },
            false
          )
        )

        if (workerPocCoverFile) {
          scenarios.push(
            await runWorkerPocWrite(
              workerPocAudioFile,
              'replace-v24',
              4,
              {
                exists: true,
                mimeType: workerPocCoverFile.type as AudioProcessingCoverMimeType,
              },
              {
                mode: 'replace',
                coverFile: workerPocCoverFile,
                description: workerPocCoverDescription,
              },
              false
            )
          )
        }

        scenarios.push(
          await runWorkerPocWrite(
            workerPocAudioFile,
            'strict-keep-v24',
            4,
            {
              exists: inputHasCover,
              mimeType: sourceReadResult.cover?.mimeType,
            },
            {
              mode: 'keep',
            },
            false,
            true
          )
        )
      }

      setWorkerPocReport({
        inputVersion: sourceReadResult.id3Version,
        inputCoverLabel: sourceReadResult.cover
          ? `${sourceReadResult.cover.mimeType ?? 'unknown'} (${sourceReadResult.cover.byteLength} bytes)`
          : 'No embedded cover',
        scenarios,
      })
      setWorkerPocProgressLabel(null)
    } catch (error) {
      setWorkerPocError(error instanceof Error ? error.message : 'Worker POC failed')
      setWorkerPocProgressLabel(null)
    } finally {
      setWorkerPocIsRunning(false)
    }
  }

  const handleWorkerPocCancel = () => {
    workerClientRef.current?.cancel()
    setWorkerPocIsRunning(false)
    setWorkerPocProgressLabel(null)
    setWorkerPocError('Worker POC was cancelled')
  }

  const handleWorkerPocDownload = () => {
    if (!workerPocDownloadUrlRef.current || !workerPocDownloadLabel) {
      return
    }

    const link = document.createElement('a')

    link.href = workerPocDownloadUrlRef.current
    link.download = workerPocDownloadLabel
    link.click()
  }

  const handleTrackClear = (trackId: string) => {
    activeTrackIdsRef.current.delete(trackId)

    setTracks((prev) => {
      const clearedTrack = prev.find((t) => t.id === trackId)

      if (clearedTrack) {
        revokeCoverPreviewUrl(clearedTrack.coverPreviewUrl)
      }

      const remaining = prev.filter((track) => track.id !== trackId)

      if (remaining.length === 1) {
        setCoverMode('replace-all')
      }

      return remaining
    })
  }

  const saveTracksToZip = async () => {
    const workerClient = workerClientRef.current

    if (!workerClient) {
      throw new Error('Audio processing worker is not ready')
    }

    const tracksToWrite = readTracks
    const activeIds = new Set(tracksToWrite.map((t) => t.id))

    activeTrackIdsRef.current = activeIds
    isCancelledRef.current = false
    setIsSaving(true)
    setProcessingProgress({ phase: 'write', current: 0, total: tracksToWrite.length })

    const assembleMetadata = (
      metadata: TrackMetadataFormValues['metadata']
    ): TrackMetadataFormValues['metadata'] => {
      if (readTracks.length === 1) {
        return {
          ...metadata,
          album: metadata.title,
          albumArtist: metadata.artist,
        }
      }

      if (albumMetadataMode !== 'all-tracks') {
        return metadata
      }

      const parsedBatchYear = batchYear.trim() !== '' ? Number(batchYear) : undefined
      const batchYearValue =
        parsedBatchYear !== undefined && Number.isFinite(parsedBatchYear)
          ? parsedBatchYear
          : undefined

      return {
        ...metadata,
        album: batchAlbumTitle,
        albumArtist: batchAlbumArtist,
        ...(batchYearValue !== undefined ? { year: batchYearValue } : {}),
      }
    }

    const outputBuffers: ArrayBuffer[] = []

    try {
      for (const [index, track] of tracksToWrite.entries()) {
        if (isCancelledRef.current) {
          throw new Error('Save was cancelled')
        }

        setProcessingProgress({
          phase: 'write',
          current: index + 1,
          total: tracksToWrite.length,
        })

        const trackCoverOperation = (() => {
          if (coverMode === 'remove-all') {
            return { mode: 'remove' as const }
          }

          if (coverMode === 'replace-all' && batchCover?.file) {
            return {
              mode: 'replace' as const,
              coverFile: batchCover.file,
              description: batchCover.description,
            }
          }

          return { mode: 'keep' as const }
        })()

        const result = await workerClient.write(
          {
            trackId: track.id,
            file: track.file,
            metadata: assembleMetadata(track.metadata),
            coverOperation: trackCoverOperation,
            outputVersion: 3,
            strict: false,
            includeUnsupported: false,
          },
          {
            onProgress: () => {
              setProcessingProgress({
                phase: 'write',
                current: index + 1,
                total: tracksToWrite.length,
              })
            },
          }
        )

        if (isCancelledRef.current) {
          throw new Error('Save was cancelled')
        }

        outputBuffers.push(result.outputBuffer)
      }

      const zip = new JSZip()
      const seenNames = new Map<string, number>()

      for (const [index, buffer] of outputBuffers.entries()) {
        const originalName = tracksToWrite[index].fileName
        const safeName = originalName.replace(/[\\/:*?"<>|]/g, '_')
        const count = seenNames.get(safeName)

        if (count === undefined) {
          seenNames.set(safeName, 0)
          zip.file(safeName, new Uint8Array(buffer))
        } else {
          seenNames.set(safeName, count + 1)
          const dotIndex = safeName.lastIndexOf('.')
          const dedupedName =
            dotIndex === -1 || dotIndex === 0
              ? `${safeName} (${count + 1})`
              : `${safeName.slice(0, dotIndex)} (${count + 1})${safeName.slice(dotIndex)}`
          zip.file(dedupedName, new Uint8Array(buffer))
        }
      }

      let archiveName = 'album'

      if (albumMetadataMode === 'all-tracks' && batchAlbumTitle.trim()) {
        archiveName = batchAlbumTitle.trim()
      } else {
        const firstAlbum = tracksToWrite.find((track) => track.metadata?.album)?.metadata?.album

        if (firstAlbum?.trim()) {
          archiveName = firstAlbum.trim()
        }
      }

      const safeArchiveName =
        archiveName
          .replace(/[\\/:*?"<>|]/g, '_')
          .replace(/\s+/g, ' ')
          .trim() || 'album'
      const zipBlob = await zip.generateAsync({ type: 'blob' })
      const zipUrl = URL.createObjectURL(zipBlob)
      const link = document.createElement('a')

      link.href = zipUrl
      link.download = `${safeArchiveName}.zip`
      link.click()
      URL.revokeObjectURL(zipUrl)

      setTracks((prev) =>
        prev.map((track) => {
          if (!activeIds.has(track.id) || !track.metadata) {
            return track
          }

          const savedMetadata = assembleMetadata(track.metadata)

          return {
            ...track,
            metadata: albumMetadataMode === 'all-tracks' ? savedMetadata : track.metadata,
            initialMetadata: savedMetadata,
            cover:
              coverMode === 'replace-all'
                ? batchCover
                : coverMode === 'remove-all'
                  ? null
                  : track.cover,
            error: null,
            errorSource: null,
          }
        })
      )
    } catch (err) {
      if (!isCancelledRef.current) {
        const message = err instanceof Error ? err.message : 'Failed to save metadata'

        setBatchError(message)
      }
    } finally {
      setIsSaving(false)
      setProcessingProgress(null)
      outputBuffers.length = 0
    }
  }

  const handleTracksSave = () => {
    if (!canSave || isSaving) {
      return
    }

    setBatchError(null)
    void saveTracksToZip()
  }

  const handleCancelProcessing = () => {
    isCancelledRef.current = true
    workerClientRef.current?.cancel()
    setProcessingProgress(null)
    setIsSaving(false)

    setTracks((prev) =>
      prev.map((track) =>
        track.status === 'reading'
          ? { ...track, status: 'selected' as const, error: null, errorSource: null }
          : track
      )
    )
  }

  const handleTrackEditToggle = (trackId: string) => {
    setTracks((prev) =>
      prev.map((track) =>
        track.id === trackId
          ? {
              ...track,
              isMetadataOpen: !track.isMetadataOpen,
            }
          : track
      )
    )
  }

  const handleTrackMetadataChange = (
    trackId: string,
    field: keyof TrackMetadataFormValues['metadata'],
    value: TrackMetadataFormValues['metadata'][keyof TrackMetadataFormValues['metadata']]
  ) => {
    setTracks((prev) =>
      prev.map((track) => {
        if (track.id !== trackId || !track.metadata) {
          return track
        }

        return {
          ...track,
          metadata: {
            ...track.metadata,
            [field]: value,
          },
        }
      })
    )
  }

  const handleTrackMetadataCancel = (trackId: string) => {
    setTracks((prev) =>
      prev.map((track) => {
        if (track.id !== trackId || !track.initialMetadata) {
          return track
        }

        return {
          ...track,
          metadata: track.initialMetadata,
        }
      })
    )
  }

  const handleTrackReorder = (trackId: string, nextPosition: number) => {
    setTracks((prev) => {
      const currentIndex = prev.findIndex((track) => track.id === trackId)

      if (currentIndex === -1) {
        return prev
      }

      const clampedPosition = Math.max(1, Math.min(prev.length, nextPosition))
      const nextIndex = clampedPosition - 1

      if (nextIndex === currentIndex) {
        return prev
      }

      const nextTracks = [...prev]
      const [movedTrack] = nextTracks.splice(currentIndex, 1)

      nextTracks.splice(nextIndex, 0, movedTrack)

      return nextTracks
    })
  }

  const handleCoverModeChange = (nextMode: TTrackCoverMode) => {
    setCoverMode(nextMode)
  }

  const handleBatchCoverAdd = (file: File) => {
    if (batchCover?.previewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(batchCover.previewUrl)
    }

    const previewUrl = URL.createObjectURL(file)

    setBatchCover({
      file,
      previewUrl,
      mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
    })
  }

  const handleBatchCoverRemove = () => {
    if (batchCover?.previewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(batchCover.previewUrl)
    }

    setBatchCover(null)
  }

  const handleBatchCoverFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]

    if (file) {
      handleBatchCoverAdd(file)
    }

    event.currentTarget.value = ''
  }

  useEffect(() => {
    return () => {
      if (batchCover?.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(batchCover.previewUrl)
      }
    }
  }, [batchCover?.previewUrl])

  useEffect(() => {
    const workerClient = new AudioProcessingWorkerClient()

    workerClientRef.current = workerClient

    return () => {
      clearWorkerPocDownload()
      revokeAllCoverUrls(tracks)
      workerClient.dispose()
      workerClientRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    albumMetadataMode,
    batchAlbumArtist,
    batchAlbumTitle,
    batchCover,
    batchCoverInputRef,
    batchError,
    batchYear,
    canSave,
    coverMode,
    inputRef,
    isSaving,
    processingProgress,
    tracks,
    workerPocAudioFile,
    workerPocCoverDescription,
    workerPocCoverFile,
    workerPocDownloadLabel,
    workerPocError,
    workerPocIncludeV24,
    workerPocIsRunning,
    workerPocProgressLabel,
    workerPocReport,
    handleBatchCoverFileChange,
    handleBatchCoverRemove,
    handleCancelProcessing,
    handleCoverModeChange,
    handleFileChange,
    handleTrackClear,
    handleTrackEditToggle,
    handleTrackMetadataCancel,
    handleTrackMetadataChange,
    handleTrackReorder,
    handleTracksSave,
    handleWorkerPocAudioFileChange,
    handleWorkerPocCancel,
    handleWorkerPocCoverFileChange,
    handleWorkerPocDownload,
    handleWorkerPocRun,
    setAlbumMetadataMode,
    setBatchAlbumArtist,
    setBatchAlbumTitle,
    setWorkerPocCoverDescription,
    setWorkerPocIncludeV24,
    setBatchYear,
  }
}
