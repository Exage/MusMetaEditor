import { logger } from '@/app/shared/utils'
import type {
  AudioProcessingArchiveResult,
  AudioProcessingCoverOperation,
  AudioProcessingReadResult,
  AudioProcessingWorkerResponse,
  AudioProcessingWorkerRequest,
  AudioProcessingWriteRequest,
  AudioProcessingWriteResult,
} from './audio-processing.types'

type PendingReadJob = {
  jobId: string
  requestType: 'read'
  resolve: (result: AudioProcessingReadResult) => void
  reject: (error: Error) => void
}

type PendingWriteJob = {
  jobId: string
  requestType: 'write'
  resolve: (result: AudioProcessingWriteResult) => void
  reject: (error: Error) => void
}

type PendingArchiveJob = {
  jobId: string
  requestType: 'archive'
  resolve: (result: AudioProcessingArchiveResult) => void
  reject: (error: Error) => void
}

type PendingJob = PendingReadJob | PendingWriteJob | PendingArchiveJob

let jobCounter = 0

const createJobId = (requestType: 'read' | 'write' | 'archive') =>
  `home_${requestType}_${Date.now()}_${++jobCounter}`

export class AudioProcessingWorkerClient {
  private worker: Worker
  private pendingJob: PendingJob | null = null
  private isDisposed = false

  constructor() {
    this.worker = this.createWorker()
    logger.info('[Audio worker client] initialized')
  }

  read(file: File): Promise<AudioProcessingReadResult> {
    if (this.isDisposed) {
      logger.warn('[Audio worker client] read rejected: client is disposed')

      return Promise.reject(new Error('Audio worker is disposed'))
    }

    this.cancel()

    const jobId = createJobId('read')
    logger.info('[Audio worker client] read requested', { jobId })

    return new Promise<AudioProcessingReadResult>((resolve, reject) => {
      this.pendingJob = { jobId, requestType: 'read', resolve, reject }

      const message: AudioProcessingWorkerRequest = {
        type: 'read',
        jobId,
        file,
      }

      this.worker.postMessage(message)
      logger.info('[Audio worker client] read posted', { jobId })
    })
  }

  write(
    file: File,
    metadata: AudioProcessingWriteRequest['metadata'],
    coverOperation: AudioProcessingCoverOperation
  ): Promise<AudioProcessingWriteResult> {
    if (this.isDisposed) {
      return Promise.reject(new Error('Audio worker is disposed'))
    }

    this.cancel()

    const jobId = createJobId('write')

    return new Promise<AudioProcessingWriteResult>((resolve, reject) => {
      this.pendingJob = { jobId, requestType: 'write', resolve, reject }

      const message: AudioProcessingWorkerRequest = {
        type: 'write',
        jobId,
        file,
        metadata,
        coverOperation,
      }

      this.worker.postMessage(message)
    })
  }

  archive(files: File[]): Promise<AudioProcessingArchiveResult> {
    if (this.isDisposed) {
      return Promise.reject(new Error('Audio worker is disposed'))
    }

    this.cancel()

    const jobId = createJobId('archive')

    return new Promise<AudioProcessingArchiveResult>((resolve, reject) => {
      this.pendingJob = { jobId, requestType: 'archive', resolve, reject }

      const message: AudioProcessingWorkerRequest = {
        type: 'archive',
        jobId,
        files,
      }

      this.worker.postMessage(message)
    })
  }

  cancel() {
    if (!this.pendingJob) {
      return
    }

    logger.warn('[Audio worker client] cancelling active job', { jobId: this.pendingJob.jobId })
    this.pendingJob.reject(new Error('Audio processing was cancelled'))
    this.pendingJob = null

    this.worker.terminate()
    this.worker = this.createWorker()
  }

  restart() {
    if (this.isDisposed) {
      logger.warn('[Audio worker client] restart skipped: client is disposed')
      return
    }

    logger.warn('[Audio worker client] restarting after page restore', {
      hadPendingJob: Boolean(this.pendingJob),
      pendingRequestType: this.pendingJob?.requestType ?? null,
    })
    this.pendingJob?.reject(new Error('Audio worker was restarted'))
    this.pendingJob = null
    this.worker.terminate()
    this.worker = this.createWorker()
  }

  dispose() {
    if (this.isDisposed) {
      return
    }

    this.isDisposed = true
    logger.info('[Audio worker client] disposing')
    this.pendingJob?.reject(new Error('Audio worker was disposed'))
    this.pendingJob = null
    this.worker.terminate()
  }

  private createWorker() {
    const worker = new Worker(new URL('./audio-processing.worker.ts', import.meta.url), {
      type: 'module',
    })
    logger.info('[Audio worker client] worker created')

    worker.onmessage = (event: MessageEvent<AudioProcessingWorkerResponse>) => {
      const message = event.data

      if (this.worker !== worker || !this.pendingJob) {
        logger.warn('[Audio worker client] ignored response without active job')

        return
      }

      const pendingJob = this.pendingJob

      if (message.jobId !== pendingJob.jobId) {
        logger.error('[Audio worker client] invalid response', { jobId: pendingJob.jobId })
        pendingJob.reject(new Error('Audio worker returned an invalid response'))
        this.pendingJob = null

        return
      }

      this.pendingJob = null

      if (message.type === 'failure') {
        logger.error('[Audio worker client] processing failed', { jobId: pendingJob.jobId })
        pendingJob.reject(new Error(message.error))

        return
      }

      if (
        message.type === 'success' &&
        message.requestType === 'read' &&
        pendingJob.requestType === 'read'
      ) {
        logger.info('[Audio worker client] read succeeded', { jobId: pendingJob.jobId })
        pendingJob.resolve(message.result as AudioProcessingReadResult)

        return
      }

      if (
        message.type === 'success' &&
        message.requestType === 'write' &&
        pendingJob.requestType === 'write'
      ) {
        pendingJob.resolve(message.result)

        return
      }

      if (
        message.type === 'success' &&
        message.requestType === 'archive' &&
        pendingJob.requestType === 'archive'
      ) {
        pendingJob.resolve(message.result)

        return
      }

      logger.error('[Audio worker client] invalid response payload', { jobId: pendingJob.jobId })
      pendingJob.reject(new Error('Audio worker returned an invalid response'))
    }

    worker.onerror = (event) => {
      if (this.worker !== worker || this.isDisposed) {
        logger.warn('[Audio worker client] ignored worker error after shutdown', {
          isDisposed: this.isDisposed,
          isStaleWorker: this.worker !== worker,
        })
        return
      }

      event.preventDefault()
      logger.error('[Audio worker client] worker crashed', {
        message: event.message || 'No worker error message',
        line: event.lineno,
        column: event.colno,
        pendingRequestType: this.pendingJob?.requestType ?? null,
      })
      this.pendingJob?.reject(new Error('Audio worker crashed'))
      this.pendingJob = null

      if (!this.isDisposed) {
        worker.terminate()
        this.worker = this.createWorker()
      }
    }

    worker.onmessageerror = () => {
      if (this.worker !== worker) {
        return
      }

      logger.error('[Audio worker client] worker sent an invalid message')
      this.pendingJob?.reject(new Error('Audio worker sent an invalid message'))
      this.pendingJob = null

      if (!this.isDisposed) {
        worker.terminate()
        this.worker = this.createWorker()
      }
    }

    return worker
  }
}
