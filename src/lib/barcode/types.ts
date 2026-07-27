export type ScanSource = 'SCANNER' | 'MANUAL' | 'CAMERA'

export type ScannerState = 'ACTIVE' | 'DISABLED' | 'SUSPENDED'

export interface BarcodeScannedEvent {
  barcode: string
  timestamp: number
  source: ScanSource
  rawInput: string
}

export type BarcodeScanListener = (event: BarcodeScannedEvent) => void

export interface ScannerSettings {
  scanTimeout: number
  duplicateDelay: number
  minBarcodeLength: number
  maxScanInterval: number
  playSound: boolean
  enableScanner: boolean
  ignoreHumanTyping: boolean
  autoFocus: boolean
}

export type ScanLogEvent =
  | 'SCAN_STARTED'
  | 'SCAN_COMPLETED'
  | 'SCAN_FAILED'
  | 'DUPLICATE_IGNORED'
  | 'HUMAN_TYPING_IGNORED'

export interface CachedProduct {
  productId: string
  name: string
  barcode: string
}
