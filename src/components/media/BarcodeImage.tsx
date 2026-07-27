import { useEffect, useRef, useState } from 'react'
import JsBarcode from 'jsbarcode'
import { cn } from '@/lib/utils'

export type BarcodeImageProps = {
  value: string
  format?: string | null
  displayValue?: boolean
  height?: number
  className?: string
  /** Called with PNG data URL after successful render. */
  onReady?: (dataUrl: string) => void
}

function resolveJsBarcodeFormat(type?: string | null): string {
  const normalized = (type ?? 'CODE128').toUpperCase().replace(/[^A-Z0-9]/g, '')
  switch (normalized) {
    case 'EAN13':
      return 'EAN13'
    case 'EAN8':
      return 'EAN8'
    case 'UPC':
    case 'UPCA':
      return 'UPC'
    case 'UPCE':
      return 'UPCE'
    case 'CODE39':
      return 'CODE39'
    case 'ITF14':
      return 'ITF14'
    case 'MSI':
      return 'MSI'
    case 'PHARMACODE':
      return 'pharmacode'
    case 'CODE128':
    case 'CODE128A':
    case 'CODE128B':
    case 'CODE128C':
    default:
      return 'CODE128'
  }
}

export function BarcodeImage({
  value,
  format,
  displayValue = true,
  height = 72,
  className,
  onReady,
}: BarcodeImageProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg || !value.trim()) {
      setError(null)
      return
    }

    const preferred = resolveJsBarcodeFormat(format)
    const attempts = preferred === 'CODE128' ? ['CODE128'] : [preferred, 'CODE128']

    let rendered = false
    for (const fmt of attempts) {
      try {
        JsBarcode(svg, value.trim(), {
          format: fmt,
          displayValue,
          fontSize: 14,
          height,
          margin: 8,
          background: '#ffffff',
          lineColor: '#0f172a',
          textMargin: 4,
        })
        rendered = true
        setError(null)
        const xml = new XMLSerializer().serializeToString(svg)
        const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`
        onReady?.(dataUrl)
        break
      } catch {
        // try next format
      }
    }

    if (!rendered) {
      setError('Unable to render this barcode')
      svg.replaceChildren()
    }
    // Intentionally omit onReady — callers often pass inline lambdas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, format, displayValue, height])

  if (!value.trim()) {
    return (
      <div className={cn('grid place-items-center rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-xs text-slate-400', className)}>
        No barcode value
      </div>
    )
  }

  return (
    <div className={cn('overflow-hidden rounded-xl border border-slate-200 bg-white', className)}>
      <svg ref={svgRef} className="mx-auto block max-w-full" role="img" aria-label={`Barcode ${value}`} />
      {error ? <p className="border-t border-slate-100 px-3 py-2 text-center text-xs text-rose-600">{error}</p> : null}
    </div>
  )
}
