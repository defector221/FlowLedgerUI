import { barcodeEventBus } from './BarcodeEventBus'
import { DEFAULT_SCANNER_SETTINGS } from './defaults'
import { logScan } from './scanLogger'
import { manualProvider } from './providers/ManualProvider'
import { keyboardProvider } from './providers/KeyboardProvider'
import type { BarcodeScanListener, BarcodeScannedEvent, ScanSource, ScannerSettings, ScannerState } from './types'

export class BarcodeScannerService {
  private settings: ScannerSettings = { ...DEFAULT_SCANNER_SETTINGS }
  private state: ScannerState = 'DISABLED'
  private buffer = ''
  private keyTimestamps: number[] = []
  private lastScan: { barcode: string; at: number } | null = null
  private timeoutId: ReturnType<typeof setTimeout> | null = null
  private started = false
  private bus

  constructor(bus = barcodeEventBus) {
    this.bus = bus
    manualProvider.setSubmitHandler((barcode) => this.completeScan(barcode, 'MANUAL', barcode))
  }

  configure(settings: Partial<ScannerSettings>): void {
    this.settings = { ...this.settings, ...settings }
  }

  getSettings(): ScannerSettings {
    return { ...this.settings }
  }

  getState(): ScannerState {
    return this.state
  }

  start(): void {
    if (this.started) return
    this.started = true
    keyboardProvider.start(
      (char) => this.onChar(char),
      () => this.onEnter('SCANNER'),
    )
    if (this.settings.enableScanner) {
      this.state = 'ACTIVE'
    }
  }

  stop(): void {
    if (!this.started) return
    keyboardProvider.stop()
    this.clearBuffer()
    this.started = false
    this.state = 'DISABLED'
  }

  subscribe(listener: BarcodeScanListener): () => void {
    return this.bus.subscribe(listener)
  }

  unsubscribe(listener: BarcodeScanListener): void {
    this.bus.unsubscribe(listener)
  }

  focus(): void {
    keyboardProvider.focus?.()
  }

  enable(): void {
    if (!this.settings.enableScanner) return
    if (this.state === 'DISABLED') {
      this.state = 'ACTIVE'
    }
  }

  disable(): void {
    this.state = 'DISABLED'
    this.clearBuffer()
  }

  suspend(): void {
    if (this.state === 'ACTIVE') {
      this.state = 'SUSPENDED'
      this.clearBuffer()
    }
  }

  resume(): void {
    if (this.state === 'SUSPENDED' && this.settings.enableScanner) {
      this.state = 'ACTIVE'
    }
  }

  /** Submit barcode from manual entry or external provider. */
  submitManual(barcode: string): void {
    if (this.state === 'DISABLED' || this.state === 'SUSPENDED') return
    manualProvider.submitBarcode(barcode)
  }

  attachInput(input: HTMLInputElement): void {
    keyboardProvider.attachInput(input)
  }

  private onChar(char: string): void {
    if (this.state !== 'ACTIVE') return
    const now = Date.now()
    if (this.timeoutId) clearTimeout(this.timeoutId)
    this.timeoutId = setTimeout(() => this.clearBuffer(), this.settings.scanTimeout)

    if (this.buffer.length > 0 && this.keyTimestamps.length > 0) {
      const interval = now - this.keyTimestamps[this.keyTimestamps.length - 1]
      if (this.settings.ignoreHumanTyping && interval > this.settings.maxScanInterval) {
        logScan('HUMAN_TYPING_IGNORED', { interval })
        this.buffer = ''
        this.keyTimestamps = []
      }
    }

    this.buffer += char
    this.keyTimestamps.push(now)
    logScan('SCAN_STARTED', { length: this.buffer.length })
  }

  private onEnter(source: ScanSource): void {
    if (this.state !== 'ACTIVE' && source === 'SCANNER') return
    const raw = this.buffer.trim()
    this.clearBuffer()
    if (!raw) return

    if (raw.length < this.settings.minBarcodeLength) {
      logScan('SCAN_FAILED', { reason: 'too_short', length: raw.length })
      return
    }

    if (source === 'SCANNER' && this.settings.ignoreHumanTyping && this.keyTimestamps.length > 1) {
      const intervals: number[] = []
      for (let i = 1; i < this.keyTimestamps.length; i++) {
        intervals.push(this.keyTimestamps[i] - this.keyTimestamps[i - 1])
      }
      const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length
      if (avg > this.settings.maxScanInterval) {
        logScan('HUMAN_TYPING_IGNORED', { avgInterval: avg })
        return
      }
    }

    this.completeScan(raw, source, raw)
  }

  private completeScan(barcode: string, source: ScanSource, rawInput: string): void {
    const trimmed = barcode.trim()
    if (trimmed.length < this.settings.minBarcodeLength) {
      logScan('SCAN_FAILED', { reason: 'too_short', length: trimmed.length })
      return
    }

    const now = Date.now()
    if (
      this.lastScan &&
      this.lastScan.barcode === barcode &&
      now - this.lastScan.at < this.settings.duplicateDelay
    ) {
      logScan('DUPLICATE_IGNORED', { barcode })
      return
    }

    const event: BarcodeScannedEvent = { barcode, timestamp: now, source, rawInput }
    this.lastScan = { barcode, at: now }
    logScan('SCAN_COMPLETED', { barcode, source })
    this.bus.publish(event)
  }

  private clearBuffer(): void {
    this.buffer = ''
    this.keyTimestamps = []
    if (this.timeoutId) {
      clearTimeout(this.timeoutId)
      this.timeoutId = null
    }
  }
}

export const barcodeScannerService = new BarcodeScannerService()
