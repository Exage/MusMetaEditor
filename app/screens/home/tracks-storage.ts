const TRACKS_DATABASE_NAME = 'musmetaedit'
const TRACKS_DATABASE_VERSION = 1
const TRACKS_STORE_NAME = 'tracks'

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

const requestToPromise = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

const transactionToPromise = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })

const openTracksDatabase = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(TRACKS_DATABASE_NAME, TRACKS_DATABASE_VERSION)

    request.onupgradeneeded = () => {
      const database = request.result

      if (!database.objectStoreNames.contains(TRACKS_STORE_NAME)) {
        database.createObjectStore(TRACKS_STORE_NAME, { keyPath: 'id' })
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Browser storage is temporarily unavailable'))
  })

const toStorageError = (error: unknown) => {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return new Error('There is not enough browser storage to keep these tracks after reload')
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

  try {
    database = await openTracksDatabase()
    const transaction = database.transaction(TRACKS_STORE_NAME, 'readonly')
    const records = await requestToPromise<StoredTrackRecord[]>(
      transaction.objectStore(TRACKS_STORE_NAME).getAll()
    )

    await transactionToPromise(transaction)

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
    throw toStorageError(error)
  } finally {
    database?.close()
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

    database = await openTracksDatabase()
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

    await transactionToPromise(transaction)
  } catch (error) {
    throw toStorageError(error)
  } finally {
    database?.close()
  }
}

export async function clearStoredTracks(): Promise<void> {
  let database: IDBDatabase | null = null

  try {
    database = await openTracksDatabase()
    const transaction = database.transaction(TRACKS_STORE_NAME, 'readwrite')

    transaction.objectStore(TRACKS_STORE_NAME).clear()
    await transactionToPromise(transaction)
  } catch (error) {
    throw toStorageError(error)
  } finally {
    database?.close()
  }
}

export async function deleteStoredTrack(trackId: string): Promise<void> {
  let database: IDBDatabase | null = null

  try {
    database = await openTracksDatabase()
    const transaction = database.transaction(TRACKS_STORE_NAME, 'readwrite')

    transaction.objectStore(TRACKS_STORE_NAME).delete(trackId)
    await transactionToPromise(transaction)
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
