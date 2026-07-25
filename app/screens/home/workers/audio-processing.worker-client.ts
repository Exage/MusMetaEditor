import type {
  AudioProcessingReadResult,
  AudioProcessingWorkerRequest,
} from './audio-processing.types'

type PendingJob = {
  jobId: string
  resolve: (result: AudioProcessingReadResult) => void
  reject: (error: Error) => void
}

let jobCounter = 0

const createJobId = () => `home_read_${Date.now()}_${++jobCounter}`

export class AudioProcessingWorkerClient {
  private worker: Worker
  private pendingJob: PendingJob | null = null
  private isDisposed = false

  constructor() {
    this.worker = this.createWorker()
    console.info('[Audio worker client] initialized')
  }

  read(file: File): Promise<AudioProcessingReadResult> {
    if (this.isDisposed) {
      console.warn('[Audio worker client] read rejected: client is disposed')

      return Promise.reject(new Error('Audio worker is disposed'))
    }

    this.cancel()

    const jobId = createJobId()
    console.info('[Audio worker client] read requested', { jobId })

    return new Promise<AudioProcessingReadResult>((resolve, reject) => {
      this.pendingJob = { jobId, resolve, reject }

      const message: AudioProcessingWorkerRequest = {
        type: 'read',
        jobId,
        file,
      }

      this.worker.postMessage(message)
      console.info('[Audio worker client] read posted', { jobId })
    })
  }

  cancel() {
    if (!this.pendingJob) {
      return
    }

    console.warn('[Audio worker client] cancelling active job', { jobId: this.pendingJob.jobId })
    this.pendingJob.reject(new Error('Audio reading was cancelled'))
    this.pendingJob = null

    this.worker.terminate()
    this.worker = this.createWorker()
  }

  dispose() {
    if (this.isDisposed) {
      return
    }

    this.isDisposed = true
    console.info('[Audio worker client] disposing')
    this.pendingJob?.reject(new Error('Audio worker was disposed'))
    this.pendingJob = null
    this.worker.terminate()
  }

  private createWorker() {
    const worker = new Worker(new URL('./audio-processing.worker.ts', import.meta.url), {
      type: 'module',
    })
    console.info('[Audio worker client] worker created')

    worker.onmessage = (event: MessageEvent<unknown>) => {
      const message = event.data

      if (this.worker !== worker || !this.pendingJob) {
        console.warn('[Audio worker client] ignored response without active job')

        return
      }

      const pendingJob = this.pendingJob

      if (
        !message ||
        typeof message !== 'object' ||
        !('jobId' in message) ||
        !('type' in message) ||
        message.jobId !== pendingJob.jobId
      ) {
        console.error('[Audio worker client] invalid response', { jobId: pendingJob.jobId })
        pendingJob.reject(new Error('Audio worker returned an invalid response'))
        this.pendingJob = null

        return
      }

      this.pendingJob = null

      if (message.type === 'failure' && 'error' in message && typeof message.error === 'string') {
        console.error('[Audio worker client] read failed', { jobId: pendingJob.jobId })
        pendingJob.reject(new Error(message.error))

        return
      }

      if (
        message.type === 'success' &&
        'requestType' in message &&
        message.requestType === 'read' &&
        'result' in message &&
        message.result
      ) {
        console.info('[Audio worker client] read succeeded', { jobId: pendingJob.jobId })
        pendingJob.resolve(message.result as AudioProcessingReadResult)

        return
      }

      console.error('[Audio worker client] invalid response payload', { jobId: pendingJob.jobId })
      pendingJob.reject(new Error('Audio worker returned an invalid response'))
    }

    worker.onerror = () => {
      if (this.worker !== worker) {
        return
      }

      console.error('[Audio worker client] worker crashed')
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

      console.error('[Audio worker client] worker sent an invalid message')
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
