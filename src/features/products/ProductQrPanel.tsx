import { Check, Copy, Download, ExternalLink, Loader2, QrCode, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge, Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import type { ProductQrCodeRecord } from '@/types/api'

type ProductQrPanelProps = {
  qr?: ProductQrCodeRecord | null
  loading?: boolean
  canWrite?: boolean
  generating?: boolean
  onGenerate: () => void
}

export function ProductQrPanel({ qr, loading, canWrite, generating, onGenerate }: ProductQrPanelProps) {
  const [copied, setCopied] = useState(false)
  const publishedUrl = qr?.payloadResolved?.startsWith('http') ? qr.payloadResolved : null
  const needsRegen = !!qr?.pngUrl && !!qr.payloadResolved && !qr.payloadResolved.startsWith('http')
  const hasQr = !!qr?.pngUrl

  const copyUrl = async () => {
    if (!publishedUrl) return
    try {
      await navigator.clipboard.writeText(publishedUrl)
      setCopied(true)
      toast.success('Published URL copied')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Unable to copy URL')
    }
  }

  const downloadPng = () => {
    if (!qr?.pngUrl) return
    const anchor = document.createElement('a')
    anchor.href = qr.pngUrl
    anchor.download = `product-qr-${qr.id ?? 'code'}.png`
    anchor.target = '_blank'
    anchor.rel = 'noreferrer'
    anchor.click()
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
        <Loader2 className="size-4 animate-spin" /> Loading QR…
      </div>
    )
  }

  return (
    <div className="space-y-4 p-4">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-slate-50 to-teal-50/40">
        <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-stretch">
          <div className="mx-auto grid place-items-center rounded-2xl border border-slate-200 bg-[linear-gradient(45deg,#f8fafc_25%,transparent_25%),linear-gradient(-45deg,#f8fafc_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#f8fafc_75%),linear-gradient(-45deg,transparent_75%,#f8fafc_75%)] bg-[length:14px_14px] bg-[position:0_0,0_7px,7px_-7px,-7px_0] p-4 shadow-sm lg:mx-0">
            {hasQr ? (
              <img
                src={qr.pngUrl!}
                alt="Product QR code"
                className="size-44 rounded-xl border border-white bg-white object-contain shadow-sm sm:size-52"
              />
            ) : (
              <div className="grid size-44 place-items-center rounded-xl border border-dashed border-slate-300 bg-white/80 text-slate-400 sm:size-52">
                <div className="text-center">
                  <QrCode className="mx-auto mb-2 size-10 opacity-60" />
                  <p className="text-xs font-medium">No QR yet</p>
                </div>
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900">Published product QR</h3>
                {hasQr ? (
                  <Badge variant={needsRegen ? 'neutral' : 'default'}>
                    {needsRegen ? 'Needs refresh' : 'Ready to scan'}
                  </Badge>
                ) : (
                  <Badge variant="outline">Not generated</Badge>
                )}
              </div>
              <p className="text-sm leading-relaxed text-slate-600">
                Scanning opens a public product card with name, SKU, barcode, and description — no login required.
              </p>

              <div className="rounded-xl border border-slate-200 bg-white/80 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Published URL</p>
                <p className={cn('mt-1 break-all font-mono text-xs', publishedUrl ? 'text-teal-800' : 'text-slate-500')}>
                  {publishedUrl ?? qr?.payloadResolved ?? 'Generate a QR to create the published link.'}
                </p>
              </div>

              {needsRegen ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  This QR still uses a relative path. Regenerate it so phones open the full published URL.
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              {canWrite ? (
                <Button size="sm" onClick={onGenerate} disabled={generating}>
                  {generating ? <Loader2 className="size-3.5 animate-spin" /> : hasQr ? <RefreshCw className="size-3.5" /> : <QrCode className="size-3.5" />}
                  {hasQr ? 'Regenerate QR' : 'Generate QR'}
                </Button>
              ) : null}
              {publishedUrl ? (
                <>
                  <Button size="sm" variant="outline" onClick={() => void copyUrl()}>
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied ? 'Copied' : 'Copy URL'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => window.open(publishedUrl, '_blank', 'noopener,noreferrer')}
                  >
                    <ExternalLink className="size-3.5" />
                    Open page
                  </Button>
                </>
              ) : null}
              {hasQr ? (
                <Button size="sm" variant="ghost" onClick={downloadPng}>
                  <Download className="size-3.5" />
                  Download PNG
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
