import { useEffect, useRef } from 'react'
import { barcodeScannerService } from '../BarcodeScannerService'
import type { BarcodeScanListener, ScanSource } from '../types'

export function useBarcodeScanner(
  onScan: BarcodeScanListener,
  options?: { enabled?: boolean; sources?: ScanSource[] },
): void {
  const handlerRef = useRef(onScan)
  handlerRef.current = onScan

  useEffect(() => {
    if (options?.enabled === false) return undefined
    const listener: BarcodeScanListener = (event) => {
      if (options?.sources && !options.sources.includes(event.source)) return
      handlerRef.current(event)
    }
    return barcodeScannerService.subscribe(listener)
  }, [options?.enabled, options?.sources])
}
