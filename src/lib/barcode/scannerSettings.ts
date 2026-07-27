import { DEFAULT_SCANNER_SETTINGS, SCANNER_SETTINGS_KEY } from './defaults'
import type { ScannerSettings } from './types'

export function loadScannerSettings(): ScannerSettings {
  try {
    const raw = localStorage.getItem(SCANNER_SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_SCANNER_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<ScannerSettings>
    return { ...DEFAULT_SCANNER_SETTINGS, ...parsed }
  } catch {
    return { ...DEFAULT_SCANNER_SETTINGS }
  }
}

export function saveScannerSettings(settings: ScannerSettings): void {
  localStorage.setItem(SCANNER_SETTINGS_KEY, JSON.stringify(settings))
}
