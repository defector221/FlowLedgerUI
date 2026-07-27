import type { ScanSource } from '../types'

export interface BarcodeProvider {
  readonly source: ScanSource
  start(onChar: (char: string) => void, onEnter: () => void): void
  stop(): void
  focus?(): void
}
