import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Package } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { BarcodeImage } from '@/components/media/BarcodeImage'
import { Card, CardContent, Skeleton } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { publicProductApi } from '@/services/api'

function guessBarcodeFormat(barcode: string): string {
  const value = barcode.trim()
  if (/^\d{13}$/.test(value)) return 'EAN13'
  if (/^\d{12}$/.test(value)) return 'UPC'
  if (/^\d{8}$/.test(value)) return 'EAN8'
  return 'CODE128'
}

function isPlaceholderDescription(description: string | null | undefined) {
  if (!description?.trim()) return true
  const normalized = description.trim().toLowerCase()
  return normalized === 'demo catalog item' || normalized === 'demo product'
}

export function PublicProductPage() {
  const { productId = '' } = useParams()
  const product = useQuery({
    queryKey: ['public-product', productId],
    queryFn: () => publicProductApi.get(productId),
    enabled: !!productId,
    retry: false,
  })

  const barcodeFormat = useMemo(
    () => (product.data?.barcode ? guessBarcodeFormat(product.data.barcode) : 'CODE128'),
    [product.data?.barcode],
  )

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-100 px-4 py-10 sm:py-14">
      <div className="w-full max-w-md">
        {product.isLoading ? (
          <Card className="overflow-hidden rounded-2xl border-0 shadow-lg">
            <Skeleton className="aspect-square w-full rounded-none" />
            <CardContent className="space-y-4 p-6">
              <Skeleton className="h-7 w-3/4" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-24 w-full" />
            </CardContent>
          </Card>
        ) : null}

        {product.isError ? (
          <Card className="rounded-2xl border-0 bg-white p-10 text-center shadow-lg">
            <Package className="mx-auto mb-4 size-12 text-slate-300" />
            <h1 className="text-lg font-semibold text-slate-900">Product unavailable</h1>
            <p className="mt-2 text-sm text-slate-500">
              {getApiErrorMessage(product.error, 'This product could not be found or is no longer published.')}
            </p>
          </Card>
        ) : null}

        {product.data ? (
          <Card className="overflow-hidden rounded-2xl border-0 bg-white shadow-lg ring-1 ring-slate-200/80">
            <div className="relative aspect-square bg-slate-50">
              {product.data.imageUrl ? (
                <img
                  src={product.data.imageUrl}
                  alt={product.data.name}
                  className="h-full w-full object-contain p-6"
                />
              ) : (
                <div className="grid h-full place-items-center text-slate-300">
                  <Package className="size-20 stroke-[1.25]" />
                </div>
              )}
              {product.data.organizationName ? (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-900/70 to-transparent px-5 pb-4 pt-10">
                  <p className="text-xs font-medium uppercase tracking-wider text-white/80">Sold by</p>
                  <p className="truncate text-sm font-semibold text-white">{product.data.organizationName}</p>
                </div>
              ) : null}
            </div>

            <CardContent className="space-y-5 p-6">
              <div className="space-y-1">
                <h1 className="text-xl font-semibold leading-snug tracking-tight text-slate-900 sm:text-2xl">
                  {product.data.name}
                </h1>
                {product.data.brand ? (
                  <p className="text-sm font-medium text-slate-500">{product.data.brand}</p>
                ) : null}
              </div>

              {product.data.barcode?.trim() ? (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Barcode</p>
                  <BarcodeImage
                    value={product.data.barcode}
                    format={barcodeFormat}
                    displayValue
                    height={64}
                    className="shadow-sm"
                  />
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 text-sm">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">SKU</p>
                  <p className="mt-0.5 font-mono text-slate-800">{product.data.sku}</p>
                </div>
              </div>

              {!isPlaceholderDescription(product.data.description) ? (
                <div className="border-t border-slate-100 pt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">About</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                    {product.data.description}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        <p className="mt-6 text-center text-xs text-slate-400">Powered by Sankhya One</p>
      </div>
    </div>
  )
}
