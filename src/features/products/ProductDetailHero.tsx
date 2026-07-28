import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Badge, Button, Card, CardContent } from '@/components/ui'
import { currency } from '@/lib/utils'
import type { ProductResponse } from '@/types/api'
import { ProductDetailImageCarousel } from './ProductDetailImageCarousel'

const HERO_FIELD_NAMES = new Set([
  'name',
  'sku',
  'itemType',
  'barcode',
  'categoryId',
  'unitId',
  'sellingPrice',
  'mrp',
  'supplierCount',
  'preferredSupplierName',
])

export function isProductHeroField(name: string) {
  return HERO_FIELD_NAMES.has(name)
}

type ProductDetailHeroProps = {
  product: ProductResponse
  productId: string
  canWrite: boolean
}

export function ProductDetailHero({ product, productId, canWrite }: ProductDetailHeroProps) {
  const isService = product.itemType === 'SERVICE'

  return (
    <Card className="overflow-hidden border-slate-200/90 shadow-[var(--shadow-soft)]">
      <CardContent className="p-0">
        <div className="grid lg:grid-cols-[minmax(0,17rem)_1fr] xl:grid-cols-[minmax(0,19rem)_1fr]">
          <div className="border-b border-slate-100 bg-slate-50/60 p-4 sm:p-5 lg:border-b-0 lg:border-r">
            <ProductDetailImageCarousel productId={productId} showEmpty />
          </div>

          <div className="flex flex-col gap-5 p-5 sm:p-6 lg:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <nav className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
                  <Link to="/products" className="hover:text-teal-700">
                    Products & services
                  </Link>
                  <ChevronRight className="size-3 shrink-0 opacity-50" />
                  <span className="truncate text-slate-700">{product.name}</span>
                </nav>
                <div className="flex flex-wrap items-center gap-2">
                  {isService ? (
                    <Badge className="border-0 bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                      Service
                    </Badge>
                  ) : (
                    <Badge className="border-0 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800">
                      Product
                    </Badge>
                  )}
                  {product.categoryName ? (
                    <span className="text-xs text-slate-500">{product.categoryName}</span>
                  ) : null}
                  {!product.active ? (
                    <Badge className="border-0 bg-rose-50 text-[11px] text-rose-700">Inactive</Badge>
                  ) : null}
                </div>
                <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{product.name}</h1>
                <p className="font-mono text-xs text-slate-500">{product.sku}</p>
              </div>
              {canWrite ? (
                <Button variant="outline" size="sm" asChild className="shrink-0">
                  <Link to={`/products/${productId}/edit`}>Edit product</Link>
                </Button>
              ) : null}
            </div>

            <dl className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-lg bg-slate-50/80 px-3 py-2.5">
                <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Selling price</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
                  {currency(product.sellingPrice)}
                </dd>
              </div>
              {!isService && product.mrp > 0 ? (
                <div className="rounded-lg bg-slate-50/80 px-3 py-2.5">
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">MRP</dt>
                  <dd className="mt-1 text-base font-medium tabular-nums text-slate-800">{currency(product.mrp)}</dd>
                </div>
              ) : null}
              {product.unitName ? (
                <div className="rounded-lg bg-slate-50/80 px-3 py-2.5">
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Unit</dt>
                  <dd className="mt-1 text-sm font-medium text-slate-800">{product.unitName}</dd>
                </div>
              ) : null}
              {!isService && product.barcode ? (
                <div className="rounded-lg bg-slate-50/80 px-3 py-2.5 sm:col-span-2 lg:col-span-1">
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Barcode</dt>
                  <dd className="mt-1 truncate font-mono text-sm text-slate-800">{product.barcode}</dd>
                </div>
              ) : null}
              <div className="rounded-lg bg-slate-50/80 px-3 py-2.5">
                <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Suppliers</dt>
                <dd className="mt-1 text-sm font-medium text-slate-800">
                  {product.preferredSupplierName
                    ? product.preferredSupplierName
                    : `${product.supplierCount ?? 0} linked`}
                </dd>
              </div>
            </dl>

            {product.description ? (
              <div className="border-t border-slate-100 pt-4">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Description</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{product.description}</p>
              </div>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
