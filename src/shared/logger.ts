export interface Logger {
  info(message: string): void
  warn(message: string): void
}

export function createConsoleLogger(prefix: string): Logger {
  return {
    info: (message) => {
      console.info(`[${prefix}] ${message}`)
    },
    warn: (message) => {
      console.warn(`[${prefix}] ${message}`)
    },
  }
}
