import type {
  AudioProcessingProgressStage,
  AudioProcessingReadRequest,
  AudioProcessingReadResult,
  AudioProcessingWorkerResponse,
  AudioProcessingWriteRequest,
  AudioProcessingWriteResult,
} from './audio-processing.types'

type JobProgressCallback = (stage: AudioProcessingProgressStage) => void

type PendingJob = {
  resolve: (value: AudioProcessingReadResult | AudioProcessingWriteResult) => void
  reject: (reason?: unknown) => void
  onProgress?: JobProgressCallback
}

let workerJobCounter = 0

const createWorkerJobId = () => {
  workerJobCounter += 1

  return `audio_processing_job_${Date.now()}_${workerJobCounter}`
}

export class AudioProcessingWorkerClient {
  private worker: Worker
  private pendingJobs = new Map<string, PendingJob>()
  private isDisposed = false

  constructor() {
    this.worker = this.createWorker()
  }

  read(
    request: Omit<AudioProcessingReadRequest, 'type' | 'jobId'>,
    options?: {
      onProgress?: JobProgressCallback
    }
  ) {
    return this.runJob<AudioProcessingReadResult>(
      {
        ...request,
        type: 'read',
      },
      options?.onProgress
    )
  }

  write(
    request: Omit<AudioProcessingWriteRequest, 'type' | 'jobId'>,
    options?: {
      onProgress?: JobProgressCallback
    }
  ) {
    return this.runJob<AudioProcessingWriteResult>(
      {
        ...request,
        type: 'write',
      },
      options?.onProgress
    )
  }

  cancel() {
    if (this.isDisposed) {
      return
    }

    this.rejectAllPendingJobs(new Error('Audio processing was cancelled'))
    this.worker.terminate()
    this.worker = this.createWorker()
  }

  dispose() {
    if (this.isDisposed) {
      return
    }

    this.isDisposed = true
    this.rejectAllPendingJobs(new Error('Audio processing worker was disposed'))
    this.worker.terminate()
  }

  private runJob<TResult extends AudioProcessingReadResult | AudioProcessingWriteResult>(
    request: Omit<AudioProcessingReadRequest, 'jobId'> | Omit<AudioProcessingWriteRequest, 'jobId'>,
    onProgress?: JobProgressCallback
  ) {
    if (this.isDisposed) {
      return Promise.reject(new Error('Audio processing worker is already disposed'))
    }

    const jobId = createWorkerJobId()

    return new Promise<TResult>((resolve, reject) => {
      this.pendingJobs.set(jobId, {
        resolve: (value) => resolve(value as TResult),
        reject,
        onProgress,
      })

      this.worker.postMessage({
        ...request,
        jobId,
      })
    })
  }

  private createWorker() {
    const worker = new Worker(new URL('./audio-processing.worker.ts', import.meta.url), {
      type: 'module',
    })

    worker.onmessage = (event: MessageEvent<AudioProcessingWorkerResponse>) => {
      const message = event.data
      const pendingJob = this.pendingJobs.get(message.jobId)

      if (!pendingJob) {
        return
      }

      if (message.type === 'progress') {
        pendingJob.onProgress?.(message.stage)

        return
      }

      this.pendingJobs.delete(message.jobId)

      if (message.type === 'failure') {
        pendingJob.reject(new Error(message.error))

        return
      }

      pendingJob.resolve(message.result)
    }

    worker.onerror = () => {
      this.rejectAllPendingJobs(new Error('Audio processing worker crashed'))

      if (!this.isDisposed) {
        worker.terminate()
        this.worker = this.createWorker()
      }
    }

    worker.onmessageerror = () => {
      this.rejectAllPendingJobs(new Error('Audio processing worker produced an invalid message'))

      if (!this.isDisposed) {
        worker.terminate()
        this.worker = this.createWorker()
      }
    }

    return worker
  }

  private rejectAllPendingJobs(error: Error) {
    for (const pendingJob of this.pendingJobs.values()) {
      pendingJob.reject(error)
    }

    this.pendingJobs.clear()
  }
}
