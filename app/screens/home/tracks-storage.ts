import { logger } from '@/app/shared/utils'

const TRACKS_DATABASE_NAME = 'musmetaedit'
const TRACKS_DATABASE_VERSION = 1
const TRACKS_STORE_NAME = 'tracks'
const TRACKS_STORAGE_READ_TIMEOUT_MS = 10_000

type StoredTrackRecord = {
  id: string
  fileName: string
  mimeType: string
  lastModified: number
  fileBlob: Blob
  order: number
}

export type StoredTrack = {
  id: string
  file: File
  order: number
}

type TrackToStore = {
  id: string
  file: File
  order: number
}

type TrackStorageOperation = 'load' | 'save' | 'clear' | 'delete'

const logTrackStorage = (event: string, details: Record<string, unknown> = {}) => {
  logger.warn('[Home track storage]', event, details)
}

const readRequestToPromise = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    let isSettled = false
    const startedAt = performance.now()

    logTrackStorage('read request started')

    const timeoutId = window.setTimeout(() => {
      isSettled = true
      logger.warn('[Home track storage] read request timed out', {
        elapsedMs: Math.round(performance.now() - startedAt),
      })
      reject(new DOMException('Browser storage read timed out', 'TimeoutError'))
    }, TRACKS_STORAGE_READ_TIMEOUT_MS)

    request.onsuccess = () => {
      if (isSettled) {
        return
      }

      isSettled = true
      window.clearTimeout(timeoutId)
      logTrackStorage('read request succeeded', {
        elapsedMs: Math.round(performance.now() - startedAt),
      })
      resolve(request.result)
    }
    request.onerror = () => {
      if (isSettled) {
        return
      }

      isSettled = true
      window.clearTimeout(timeoutId)
      logger.error('[Home track storage] read request failed', {
        elapsedMs: Math.round(performance.now() - startedAt),
        errorType: request.error?.name ?? 'UnknownError',
      })
      reject(request.error)
    }
  })

const transactionToPromise = (
  transaction: IDBTransaction,
  operation: Exclude<TrackStorageOperation, 'load'>
) =>
  new Promise<void>((resolve, reject) => {
    const startedAt = performance.now()

    logTrackStorage('write transaction started', { operation })

    transaction.oncomplete = () => {
      logTrackStorage('write transaction completed', {
        operation,
        elapsedMs: Math.round(performance.now() - startedAt),
      })
      resolve()
    }
    transaction.onerror = () => {
      logger.error('[Home track storage] write transaction failed', {
        operation,
        elapsedMs: Math.round(performance.now() - startedAt),
        errorType: transaction.error?.name ?? 'UnknownError',
      })
      reject(transaction.error)
    }
    transaction.onabort = () => {
      logger.warn('[Home track storage] write transaction aborted', {
        operation,
        elapsedMs: Math.round(performance.now() - startedAt),
        errorType: transaction.error?.name ?? 'UnknownError',
      })
      reject(transaction.error)
    }
  })

const openTracksDatabase = (operation: TrackStorageOperation) =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(TRACKS_DATABASE_NAME, TRACKS_DATABASE_VERSION)
    let isSettled = false
    const startedAt = performance.now()

    logTrackStorage('database open requested', { operation })

    const timeoutId = window.setTimeout(() => {
      isSettled = true
      logger.warn('[Home track storage] database open timed out', {
        operation,
        elapsedMs: Math.round(performance.now() - startedAt),
      })
      reject(new DOMException('Browser storage open timed out', 'TimeoutError'))
    }, TRACKS_STORAGE_READ_TIMEOUT_MS)

    request.onupgradeneeded = (event) => {
      const database = request.result

      logTrackStorage('database upgrade started', {
        operation,
        oldVersion: event.oldVersion,
        newVersion: event.newVersion,
      })

      if (!database.objectStoreNames.contains(TRACKS_STORE_NAME)) {
        database.createObjectStore(TRACKS_STORE_NAME, { keyPath: 'id' })
      }
    }

    request.onsuccess = () => {
      if (isSettled) {
        request.result.close()
        return
      }

      isSettled = true
      window.clearTimeout(timeoutId)
      logTrackStorage('database open succeeded', {
        operation,
        elapsedMs: Math.round(performance.now() - startedAt),
      })
      resolve(request.result)
    }
    request.onerror = () => {
      if (isSettled) {
        return
      }

      isSettled = true
      window.clearTimeout(timeoutId)
      logger.error('[Home track storage] database open failed', {
        operation,
        elapsedMs: Math.round(performance.now() - startedAt),
        errorType: request.error?.name ?? 'UnknownError',
      })
      reject(request.error)
    }
    request.onblocked = () => {
      if (isSettled) {
        return
      }

      isSettled = true
      window.clearTimeout(timeoutId)
      logger.warn('[Home track storage] database open blocked', {
        operation,
        elapsedMs: Math.round(performance.now() - startedAt),
      })
      reject(new Error('Browser storage is temporarily unavailable'))
    }
  })

const toStorageError = (error: unknown) => {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return new Error('There is not enough browser storage to keep these tracks after reload')
  }

  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return new Error('Browser storage did not respond. Select the tracks again to continue')
  }

  return new Error('Tracks could not be saved in browser storage')
}

const assertStorageCapacity = async (requiredBytes: number) => {
  if (!navigator.storage?.estimate) {
    return
  }

  const { quota, usage } = await navigator.storage.estimate()

  if (quota !== undefined && usage !== undefined && requiredBytes > quota - usage) {
    throw new DOMException('Browser storage quota exceeded', 'QuotaExceededError')
  }
}

export async function loadStoredTracks(): Promise<StoredTrack[]> {
  let database: IDBDatabase | null = null
  const startedAt = performance.now()

  logTrackStorage('load started')

  try {
    database = await openTracksDatabase('load')
    const transaction = database.transaction(TRACKS_STORE_NAME, 'readonly')
    const records = await readRequestToPromise<StoredTrackRecord[]>(
      transaction.objectStore(TRACKS_STORE_NAME).getAll()
    )

    logTrackStorage('load succeeded', {
      recordCount: records.length,
      elapsedMs: Math.round(performance.now() - startedAt),
    })

    return records
      .sort((firstTrack, secondTrack) => firstTrack.order - secondTrack.order)
      .map((record) => ({
        id: record.id,
        file: new File([record.fileBlob], record.fileName, {
          type: record.mimeType,
          lastModified: record.lastModified,
        }),
        order: record.order,
      }))
  } catch (error) {
    logger.error('[Home track storage] load failed', {
      elapsedMs: Math.round(performance.now() - startedAt),
      errorType: error instanceof Error ? error.name : typeof error,
    })
    throw toStorageError(error)
  } finally {
    database?.close()
    logTrackStorage('load connection closed', {
      elapsedMs: Math.round(performance.now() - startedAt),
    })
  }
}

export async function saveStoredTracks(
  tracks: TrackToStore[],
  checkStorageCapacity = false
): Promise<void> {
  let database: IDBDatabase | null = null

  try {
    if (checkStorageCapacity) {
      await assertStorageCapacity(
        tracks.reduce((totalSize, track) => totalSize + track.file.size, 0)
      )
    }

    database = await openTracksDatabase('save')
    const transaction = database.transaction(TRACKS_STORE_NAME, 'readwrite')
    const store = transaction.objectStore(TRACKS_STORE_NAME)

    for (const track of tracks) {
      const record: StoredTrackRecord = {
        id: track.id,
        fileName: track.file.name,
        mimeType: track.file.type,
        lastModified: track.file.lastModified,
        fileBlob: track.file.slice(0, track.file.size, track.file.type),
        order: track.order,
      }

      store.put(record)
    }

    await transactionToPromise(transaction, 'save')
  } catch (error) {
    throw toStorageError(error)
  } finally {
    database?.close()
  }
}

export async function clearStoredTracks(): Promise<void> {
  let database: IDBDatabase | null = null

  try {
    database = await openTracksDatabase('clear')
    const transaction = database.transaction(TRACKS_STORE_NAME, 'readwrite')

    transaction.objectStore(TRACKS_STORE_NAME).clear()
    await transactionToPromise(transaction, 'clear')
  } catch (error) {
    throw toStorageError(error)
  } finally {
    database?.close()
  }
}

export async function deleteStoredTrack(trackId: string): Promise<void> {
  let database: IDBDatabase | null = null

  try {
    database = await openTracksDatabase('delete')
    const transaction = database.transaction(TRACKS_STORE_NAME, 'readwrite')

    transaction.objectStore(TRACKS_STORE_NAME).delete(trackId)
    await transactionToPromise(transaction, 'delete')
  } catch (error) {
    throw toStorageError(error)
  } finally {
    database?.close()
  }
}

export async function requestPersistentTrackStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) {
    return false
  }

  return navigator.storage.persist()
}
