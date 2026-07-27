import type { ScanSource } from '../types'
import type { BarcodeProvider } from './BarcodeProvider'

/** Programmatic barcode submission (search box, manual entry). */
export class ManualProvider implements BarcodeProvider {
  readonly source: ScanSource = 'MANUAL'
  private submitHandler: ((barcode: string) => void) | null = null

  start(_onChar: (char: string) => void, _onEnter: () => void): void {
    // Manual provider does not listen to keyboard; use submitBarcode().
  }

  stop(): void {
    this.submitHandler = null
  }

  setSubmitHandler(handler: (barcode: string) => void): void {
    this.submitHandler = handler
  }

  submitBarcode(barcode: string): void {
    const trimmed = barcode.trim()
    if (trimmed) this.submitHandler?.(trimmed)
  }
}

export const manualProvider = new ManualProvider()
