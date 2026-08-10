const isLoggingEnabled = process.env.NODE_ENV !== 'production'

export const logger = {
  info(...data: unknown[]) {
    if (isLoggingEnabled) {
      console.info(...data)
    }
  },
  warn(...data: unknown[]) {
    if (isLoggingEnabled) {
      console.warn(...data)
    }
  },
  error(...data: unknown[]) {
    if (isLoggingEnabled) {
      console.error(...data)
    }
  },
}
