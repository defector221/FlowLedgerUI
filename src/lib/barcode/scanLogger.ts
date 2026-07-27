import type { ScanLogEvent } from './types'

export function logScan(event: ScanLogEvent, detail?: Record<string, unknown>): void {
  if (import.meta.env.DEV) {
    console.debug(`[barcode-scanner] ${event}`, detail ?? {})
  }
}
