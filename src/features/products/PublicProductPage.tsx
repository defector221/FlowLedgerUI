import { useQuery } from '@tanstack/react-query'
import { Package, ScanLine } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { Badge, Card, CardContent, Skeleton } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { publicProductApi } from '@/services/api'

export function PublicProductPage() {
  const { productId = '' } = useParams()
  const product = useQuery({
    queryKey: ['public-product', productId],
    queryFn: () => publicProductApi.get(productId),
    enabled: !!productId,
    retry: false,
  })

  return (
    <div className="min-h-dvh bg-[radial-gradient(circle_at_top,#ecfeff_0%,#f8fafc_45%,#f1f5f9_100%)] px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-lg">
        <div className="mb-6 flex items-center gap-2 text-teal-800">
          <ScanLine className="size-5" />
          <p className="text-sm font-semibold tracking-wide">FlowLedger product</p>
        </div>

        {product.isLoading ? (
          <Card className="overflow-hidden rounded-3xl border-slate-200/80 shadow-[0_20px_50px_-28px_rgb(15_23_42/0.35)]">
            <Skeleton className="aspect-[4/3] w-full rounded-none" />
            <CardContent className="space-y-3 p-6">
              <Skeleton className="h-7 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-20 w-full" />
            </CardContent>
          </Card>
        ) : null}

        {product.isError ? (
          <Card className="rounded-3xl border-rose-200 bg-white p-8 text-center shadow-sm">
            <Package className="mx-auto mb-3 size-10 text-rose-400" />
            <h1 className="text-lg font-semibold text-slate-900">Product unavailable</h1>
            <p className="mt-2 text-sm text-slate-500">{getApiErrorMessage(product.error, 'This product could not be found.')}</p>
          </Card>
        ) : null}

        {product.data ? (
          <Card className="overflow-hidden rounded-3xl border-slate-200/80 bg-white shadow-[0_20px_50px_-28px_rgb(15_23_42/0.35)]">
            <div className="relative aspect-[4/3] bg-slate-100">
              {product.data.imageUrl ? (
                <img
                  src={product.data.imageUrl}
                  alt={product.data.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="grid h-full place-items-center text-slate-400">
                  <Package className="size-14" />
                </div>
              )}
              {product.data.organizationName ? (
                <div className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur">
                  {product.data.organizationName}
                </div>
              ) : null}
            </div>

            <CardContent className="space-y-5 p-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{product.data.name}</h1>
                {product.data.brand ? <p className="mt-1 text-sm text-slate-500">{product.data.brand}</p> : null}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <InfoChip label="SKU" value={product.data.sku} mono />
                <InfoChip label="Barcode" value={product.data.barcode ?? '—'} mono />
                {product.data.hsnSacCode ? <InfoChip label="HSN / SAC" value={product.data.hsnSacCode} mono /> : null}
              </div>

              {product.data.description ? (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Description</p>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{product.data.description}</p>
                </div>
              ) : null}

              <div className="rounded-2xl border border-teal-100 bg-teal-50/70 px-4 py-3">
                <Badge variant="outline" className="border-teal-200 bg-white text-teal-800">
                  Scanned product card
                </Badge>
                <p className="mt-2 text-xs leading-relaxed text-teal-900/80">
                  This page opens from a published product QR code. Prices and stock are not shown publicly.
                </p>
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  )
}

function InfoChip({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-0.5 break-all text-sm font-medium text-slate-800 ${mono ? 'font-mono' : ''}`}>{value}</p>
    </div>
  )
}
