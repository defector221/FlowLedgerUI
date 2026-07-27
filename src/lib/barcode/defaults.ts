import type { ScannerSettings } from './types'

export const DEFAULT_SCANNER_SETTINGS: ScannerSettings = {
  scanTimeout: 50,
  duplicateDelay: 300,
  minBarcodeLength: 4,
  maxScanInterval: 30,
  playSound: true,
  enableScanner: true,
  ignoreHumanTyping: true,
  autoFocus: true,
}

export const SCANNER_SETTINGS_KEY = 'flowledger.scanner.settings'
