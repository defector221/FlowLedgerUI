import { Check, Copy, Download, Loader2, RefreshCw, ScanBarcode } from 'lucide-react'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { BarcodeImage } from '@/components/media'
import { Badge, Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import type { ProductBarcodeRecord } from '@/types/api'

type ProductBarcodePanelProps = {
  barcodes: ProductBarcodeRecord[]
  loading?: boolean
  canWrite?: boolean
  generating?: boolean
  regenerating?: boolean
  onGenerate: () => void
  onRegenerate: () => void
}

export function ProductBarcodePanel({
  barcodes,
  loading,
  canWrite,
  generating,
  regenerating,
  onGenerate,
  onRegenerate,
}: ProductBarcodePanelProps) {
  const primary = barcodes.find((row) => row.primary) ?? barcodes[0] ?? null
  const [copied, setCopied] = useState(false)
  const [pngById, setPngById] = useState<Record<string, string>>({})

  const onReady = useCallback((id: string, dataUrl: string) => {
    setPngById((prev) => (prev[id] === dataUrl ? prev : { ...prev, [id]: dataUrl }))
  }, [])

  const copyValue = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      toast.success('Barcode copied')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Unable to copy barcode')
    }
  }

  const download = (row: ProductBarcodeRecord) => {
    const dataUrl = pngById[row.id]
    if (!dataUrl) {
      toast.error('Barcode image is still preparing')
      return
    }
    const anchor = document.createElement('a')
    anchor.href = dataUrl
    anchor.download = `barcode-${row.barcode}.svg`
    anchor.click()
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
        <Loader2 className="size-4 animate-spin" /> Loading barcodes…
      </div>
    )
  }

  return (
    <div className="space-y-4 p-4">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-slate-50 to-teal-50/40">
        <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-stretch">
          <div className="mx-auto w-full max-w-sm lg:mx-0 lg:w-[20rem]">
            {primary ? (
              <BarcodeImage
                value={primary.barcode}
                format={primary.barcodeType}
                height={80}
                onReady={(url) => onReady(primary.id, url)}
              />
            ) : (
              <div className="grid min-h-[9rem] place-items-center rounded-xl border border-dashed border-slate-300 bg-white/80 text-slate-400">
                <div className="text-center">
                  <ScanBarcode className="mx-auto mb-2 size-10 opacity-60" />
                  <p className="text-xs font-medium">No barcode yet</p>
                </div>
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900">Product barcode</h3>
                {primary ? (
                  <Badge variant={primary.status === 'INACTIVE' ? 'neutral' : 'default'}>
                    {primary.primary ? 'Primary' : 'Active'} · {primary.barcodeType}
                  </Badge>
                ) : (
                  <Badge variant="outline">Not generated</Badge>
                )}
              </div>
              <p className="text-sm leading-relaxed text-slate-600">
                Printable barcode image for scanners and labels. Generate an EAN-13 code or regenerate the primary barcode.
              </p>

              <div className="rounded-xl border border-slate-200 bg-white/80 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Barcode value</p>
                <p className={cn('mt-1 break-all font-mono text-sm', primary ? 'text-slate-900' : 'text-slate-500')}>
                  {primary?.barcode ?? 'Generate a barcode to see the scannable image.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {canWrite ? (
                <>
                  <Button size="sm" onClick={onGenerate} disabled={generating || regenerating}>
                    {generating ? <Loader2 className="size-3.5 animate-spin" /> : <ScanBarcode className="size-3.5" />}
                    Generate primary
                  </Button>
                  {primary ? (
                    <Button size="sm" variant="outline" onClick={onRegenerate} disabled={generating || regenerating}>
                      {regenerating ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                      Regenerate
                    </Button>
                  ) : null}
                </>
              ) : null}
              {primary ? (
                <>
                  <Button size="sm" variant="outline" onClick={() => void copyValue(primary.barcode)}>
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => download(primary)}>
                    <Download className="size-3.5" />
                    Download
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {barcodes.length > 1 ? (
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">All barcodes</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {barcodes.map((row) => (
              <div key={row.id} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="truncate font-mono text-xs text-slate-700">{row.barcode}</p>
                  <Badge variant={row.primary ? 'default' : 'neutral'} className="shrink-0">
                    {row.primary ? 'Primary' : row.barcodeType}
                  </Badge>
                </div>
                <BarcodeImage
                  value={row.barcode}
                  format={row.barcodeType}
                  height={56}
                  onReady={(url) => onReady(row.id, url)}
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
