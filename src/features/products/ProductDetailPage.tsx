import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth'
import { SupplierCatalogSection } from '@/features/shared/SupplierCatalogSection'
import {
  productApi,
  taxRateApi,
} from '@/services/api'
import { Badge, Card, CardContent, Skeleton } from '@/components/ui'
import { currency } from '@/lib/utils'
import { ProductIdentificationSection } from './ProductIdentificationSection'
import { ProductDetailHero } from './ProductDetailHero'

function DetailField({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <div className="mt-1 text-sm font-medium text-slate-800">{children}</div>
    </div>
  )
}

export function ProductDetailPage() {
  const { id = '' } = useParams()
  const { can } = useAuth()
  const canWrite = can('products:write')

  const { data: product, isLoading } = useQuery({
    queryKey: ['products', id],
    queryFn: () => productApi.get(id),
    enabled: !!id,
  })

  const { data: taxRates = [] } = useQuery({ queryKey: ['tax-rates'], queryFn: taxRateApi.list })

  if (isLoading || !product) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    )
  }

  const isService = product.itemType === 'SERVICE'
  const tax = product.taxRateId ? taxRates.find((t) => t.id === product.taxRateId) : null

  const showInventory =
    !isService &&
    (product.minimumStockLevel > 0 || product.reorderLevel > 0 || product.purchasePrice > 0)

  return (
    <div className="space-y-6">
      <ProductDetailHero product={product} productId={id} canWrite={canWrite} />

      {showInventory || product.brand || product.hsnSacCode || tax ? (
        <Card className="border-slate-200/90">
          <CardContent className="space-y-5 p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-slate-900">Additional details</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {product.brand ? (
                <DetailField label="Brand">{product.brand}</DetailField>
              ) : null}
              {product.hsnSacCode ? (
                <DetailField label="HSN/SAC">{product.hsnSacCode}</DetailField>
              ) : null}
              {tax ? (
                <DetailField label="Tax rate">
                  {tax.name} · {tax.taxType ?? 'GST'} ({tax.rate}%)
                </DetailField>
              ) : null}
              {product.purchasePrice > 0 ? (
                <DetailField label="Reference purchase price">{currency(product.purchasePrice)}</DetailField>
              ) : null}
              {!isService && product.minimumStockLevel > 0 ? (
                <DetailField label="Minimum stock">{product.minimumStockLevel}</DetailField>
              ) : null}
              {!isService && product.reorderLevel > 0 ? (
                <DetailField label="Reorder level">{product.reorderLevel}</DetailField>
              ) : null}
              <DetailField label="Status">
                {product.active ? (
                  <Badge className="bg-emerald-50 text-emerald-700">Active</Badge>
                ) : (
                  <Badge className="bg-slate-100 text-slate-600">Inactive</Badge>
                )}
              </DetailField>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <SupplierCatalogSection kind="products" ownerId={id} canWrite={canWrite} />
      <ProductIdentificationSection productId={id} canWrite={canWrite} />
    </div>
  )
}
