import { useEffect, useRef } from 'react'
import { barcodeScannerService } from '../BarcodeScannerService'

export function HiddenBarcodeInput() {
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const input = ref.current
    if (!input) return
    barcodeScannerService.attachInput(input)
    if (barcodeScannerService.getSettings().autoFocus) {
      input.focus()
    }
  }, [])

  return (
    <input
      ref={ref}
      type="text"
      data-barcode-input
      aria-hidden
      tabIndex={-1}
      autoComplete="off"
      className="pointer-events-none fixed -left-[9999px] top-0 h-px w-px opacity-0"
    />
  )
}
