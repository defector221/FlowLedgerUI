import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { barcodeScannerService } from '../BarcodeScannerService'
import { loadScannerSettings, saveScannerSettings } from '../scannerSettings'
import type { ScannerSettings, ScannerState } from '../types'
import { HiddenBarcodeInput } from '../components/HiddenBarcodeInput'

type ContextValue = {
  state: ScannerState
  settings: ScannerSettings
  enable: () => void
  disable: () => void
  suspend: () => void
  resume: () => void
  focus: () => void
  submitManual: (barcode: string) => void
  updateSettings: (patch: Partial<ScannerSettings>) => void
}

const BarcodeScannerContext = createContext<ContextValue | null>(null)

const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable="true"]'

function isEditableElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false
  return el.matches(EDITABLE_SELECTOR) && !el.hasAttribute('data-barcode-input')
}

export function BarcodeScannerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ScannerState>(() => barcodeScannerService.getState())
  const [settings, setSettings] = useState<ScannerSettings>(() => loadScannerSettings())

  useEffect(() => {
    barcodeScannerService.configure(settings)
    barcodeScannerService.start()
    setState(barcodeScannerService.getState())
    return () => barcodeScannerService.stop()
  }, [])

  useEffect(() => {
    barcodeScannerService.configure(settings)
    saveScannerSettings(settings)
  }, [settings])

  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Element | null
      if (isEditableElement(target)) {
        barcodeScannerService.suspend()
        setState(barcodeScannerService.getState())
      }
    }
    const onFocusOut = () => {
      window.setTimeout(() => {
        const active = document.activeElement
        if (!isEditableElement(active) && barcodeScannerService.getState() === 'SUSPENDED') {
          barcodeScannerService.resume()
          setState(barcodeScannerService.getState())
          if (settings.autoFocus) barcodeScannerService.focus()
        }
      }, 0)
    }
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [settings.autoFocus])

  const syncState = useCallback(() => setState(barcodeScannerService.getState()), [])

  const value: ContextValue = {
    state,
    settings,
    enable: () => {
      barcodeScannerService.enable()
      syncState()
    },
    disable: () => {
      barcodeScannerService.disable()
      syncState()
    },
    suspend: () => {
      barcodeScannerService.suspend()
      syncState()
    },
    resume: () => {
      barcodeScannerService.resume()
      syncState()
    },
    focus: () => barcodeScannerService.focus(),
    submitManual: (barcode) => barcodeScannerService.submitManual(barcode),
    updateSettings: (patch) => setSettings((prev) => ({ ...prev, ...patch })),
  }

  return (
    <BarcodeScannerContext.Provider value={value}>
      <HiddenBarcodeInput />
      {children}
    </BarcodeScannerContext.Provider>
  )
}

export function useBarcodeScannerContext(): ContextValue {
  const ctx = useContext(BarcodeScannerContext)
  if (!ctx) {
    throw new Error('useBarcodeScannerContext must be used within BarcodeScannerProvider')
  }
  return ctx
}

/** Optional hook when provider may be absent (e.g. tests). */
export function useBarcodeScannerContextOptional(): ContextValue | null {
  return useContext(BarcodeScannerContext)
}
