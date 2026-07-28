import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Download,
  LayoutGrid,
  LayoutList,
  Loader2,
  Package,
  Plus,
  ScanBarcode,
  Search,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/auth'
import { PageHeader, ListPageShell, ListTablePanel, ListPanelMessage } from '@/components/layout/PageChrome'
import { PaginationControls } from '@/components/ui/PaginationControls'
import { productApi, productBarcodeApi } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { currency, cn } from '@/lib/utils'
import { Badge, Button, Checkbox, Input, Skeleton, Table } from '@/components/ui'
import type { ProductResponse } from '@/types/api'

type ViewMode = 'table' | 'title'

function hasBarcode(product: ProductResponse) {
  return Boolean(product.barcode?.trim())
}

function ProductThumb({
  product,
  className,
  compact,
}: {
  product: ProductResponse
  className?: string
  compact?: boolean
}) {
  if (product.imageUrl) {
    return (
      <img
        src={product.imageUrl}
        alt=""
        className={cn('object-cover', className)}
        loading="lazy"
      />
    )
  }
  return (
    <div className={cn('grid place-items-center bg-gradient-to-br from-slate-50 to-slate-100 text-slate-300', className)}>
      <Package className={compact ? 'size-5' : 'size-6'} strokeWidth={1.5} />
    </div>
  )
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function ProductsListPage() {
  const { can } = useAuth()
  const canWrite = can('products:write')
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState(searchParams.get('q') ?? '')
  const deferredSearch = useDeferredValue(search.trim())
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const [viewMode, setViewMode] = useState<ViewMode>('table')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  useEffect(() => {
    const next = searchParams.get('q') ?? ''
    setSearch((current) => (current === next ? current : next))
  }, [searchParams])

  useEffect(() => {
    const current = searchParams.get('q') ?? ''
    if (deferredSearch === current) return
    const next = new URLSearchParams(searchParams)
    if (deferredSearch) next.set('q', deferredSearch)
    else next.delete('q')
    setSearchParams(next, { replace: true })
    setPage(0)
  }, [deferredSearch, searchParams, setSearchParams])

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['products', deferredSearch, page, size],
    queryFn: () =>
      productApi.list({
        page,
        size,
        ...(deferredSearch ? { search: deferredSearch } : {}),
      }),
  })

  const rows = data?.content ?? []
  const totalElements = data?.totalElements ?? 0
  const totalPages = data?.totalPages ?? 0

  useEffect(() => {
    setSelected(new Set())
  }, [page, size, deferredSearch])

  const pageIds = useMemo(() => rows.map((row) => row.id), [rows])
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id))
  const somePageSelected = pageIds.some((id) => selected.has(id))
  const selectedCount = selected.size
  const selectedIds = useMemo(() => Array.from(selected), [selected])

  const toggleRow = (id: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const togglePage = (checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      for (const id of pageIds) {
        if (checked) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }

  const generateMutation = useMutation({
    mutationFn: (productIds: string[]) => productBarcodeApi.bulkGenerate({ productIds }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      const parts = [
        `${result.generated} generated`,
        result.skipped ? `${result.skipped} skipped` : null,
        result.failed ? `${result.failed} failed` : null,
      ].filter(Boolean)
      toast.success(parts.join(' · '))
      if (result.errors?.length) {
        toast.message(result.errors.slice(0, 3).join('\n'))
      }
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  })

  const downloadMutation = useMutation({
    mutationFn: (productIds: string[]) => productBarcodeApi.downloadSheet({ productIds }),
    onSuccess: (blob) => {
      downloadBlob(blob, selectedCount ? `product-barcodes-selected.pdf` : `product-barcodes.pdf`)
      toast.success('Barcode sheet downloaded')
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  })

  const busy = generateMutation.isPending || downloadMutation.isPending

  const runGenerate = (scope: 'selected' | 'all') => {
    if (scope === 'selected' && selectedCount === 0) {
      toast.error('Select at least one product')
      return
    }
    generateMutation.mutate(scope === 'selected' ? selectedIds : [])
  }

  const runDownload = (scope: 'selected' | 'all') => {
    if (scope === 'selected' && selectedCount === 0) {
      toast.error('Select at least one product')
      return
    }
    downloadMutation.mutate(scope === 'selected' ? selectedIds : [])
  }

  return (
    <ListPageShell
      header={
        <PageHeader
          title="Products & services"
          subtitle="Manage your products & services."
          actions={
            <div className="flex flex-wrap items-center justify-end gap-2">
              {canWrite ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => runGenerate('selected')}
                    title="Generate barcodes for selected products missing a barcode"
                  >
                    {generateMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <ScanBarcode className="size-4" />}
                    Generate selected
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => runGenerate('all')}
                    title="Generate barcodes for all active products missing a barcode"
                  >
                    <ScanBarcode className="size-4" />
                    Generate all
                  </Button>
                </>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => runDownload('selected')}
                title="Download barcode PDF for selected products"
              >
                {downloadMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                Download selected
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => runDownload('all')}
                title="Download barcode PDF for all products with barcodes"
              >
                <Download className="size-4" />
                Download all
              </Button>
              {canWrite ? (
                <Button asChild>
                  <Link to="/products/new">
                    <Plus className="size-4" />
                    Add Product
                  </Link>
                </Button>
              ) : null}
            </div>
          }
        />
      }
    >
      <ListTablePanel
        toolbar={
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-md flex-1">
              <Search className="absolute left-3 top-2.5 size-4 text-slate-400" />
              <Input
                className="pl-9"
                placeholder="Search products & services…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {selectedCount > 0 ? (
                <p className="text-xs font-medium text-slate-600">{selectedCount} selected</p>
              ) : null}
              <div
                className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1"
                role="tablist"
                aria-label="View mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'table'}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                    viewMode === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
                  )}
                  onClick={() => setViewMode('table')}
                >
                  <LayoutList className="size-3.5" />
                  Table
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'title'}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                    viewMode === 'title' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
                  )}
                  onClick={() => setViewMode('title')}
                >
                  <LayoutGrid className="size-3.5" />
                  By title
                </button>
              </div>
            </div>
          </div>
        }
        footer={
          <PaginationControls
            page={page}
            size={size}
            totalElements={totalElements}
            totalPages={totalPages}
            busy={isFetching}
            onPageChange={setPage}
            onSizeChange={(next) => {
              setSize(next)
              setPage(0)
            }}
          />
        }
      >
        {isLoading ? (
          <ListPanelMessage>
            <div className="w-full max-w-3xl space-y-3">
              {[1, 2, 3].map((id) => (
                <Skeleton key={id} className="h-12 w-full" />
              ))}
            </div>
          </ListPanelMessage>
        ) : viewMode === 'table' ? (
          <Table fill stickyHeader>
            <thead>
              <tr className="border-b border-slate-200">
                <th className="w-10 px-3 py-3">
                  <Checkbox
                    checked={allPageSelected ? true : somePageSelected ? 'indeterminate' : false}
                    onCheckedChange={(value) => togglePage(value === true)}
                    aria-label="Select all on page"
                  />
                </th>
                <th className="w-14 px-3 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500" />
                <th className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">SKU (auto)</th>
                <th className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Name</th>
                <th className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Item type</th>
                <th className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Barcode</th>
                <th className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Rate / price</th>
                <th className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Suppliers</th>
                <th className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Preferred supplier</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-3 py-3">
                      <Checkbox
                        checked={selected.has(row.id)}
                        onCheckedChange={(value) => toggleRow(row.id, value === true)}
                        aria-label={`Select ${row.name}`}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <ProductThumb
                        product={row}
                        className="size-10 rounded-lg border border-slate-200"
                      />
                    </td>
                    <td className="px-3 py-3 text-slate-700">{row.sku}</td>
                    <td className="px-3 py-3 font-medium text-slate-800">{row.name}</td>
                    <td className="px-3 py-3">
                      {row.itemType === 'SERVICE' ? (
                        <Badge className="bg-sky-50 text-sky-800">Service</Badge>
                      ) : (
                        <Badge>Product</Badge>
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-600">{row.barcode || '—'}</td>
                    <td className="px-3 py-3 text-slate-700">{currency(row.sellingPrice)}</td>
                    <td className="px-3 py-3 text-slate-700">
                      {row.supplierCount ?? 0} supplier{(row.supplierCount ?? 0) === 1 ? '' : 's'}
                    </td>
                    <td className="px-3 py-3 text-slate-700">{row.preferredSupplierName || '—'}</td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex justify-end gap-3">
                        <Link className="text-sm font-medium text-teal-700 hover:underline" to={`/products/${row.id}`}>
                          View
                        </Link>
                        {canWrite ? (
                          <Link
                            className="text-sm font-medium text-slate-700 hover:underline"
                            to={`/products/${row.id}/edit`}
                          >
                            Edit
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-sm text-slate-500">
                    {deferredSearch
                      ? `No products & services match “${deferredSearch}”.`
                      : 'No products & services found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
        ) : (
          <div className="scrollbar-panel min-h-0 flex-1 overflow-auto p-4">
            {rows.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {rows.map((row) => {
                  const checked = selected.has(row.id)
                  return (
                    <article
                      key={row.id}
                      className={cn(
                        'group flex flex-col overflow-hidden rounded-xl border bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition',
                        checked
                          ? 'border-teal-300 ring-1 ring-teal-200'
                          : 'border-slate-200/90 hover:border-slate-300 hover:shadow-sm',
                      )}
                    >
                      <div className="relative">
                        <Link to={`/products/${row.id}`} className="block">
                          <ProductThumb
                            product={row}
                            compact
                            className="aspect-[4/3] w-full"
                          />
                        </Link>
                        <div className="absolute left-2 top-2">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(value) => toggleRow(row.id, value === true)}
                            aria-label={`Select ${row.name}`}
                            className="border-slate-300 bg-white/95 shadow-sm data-[state=checked]:border-teal-700"
                          />
                        </div>
                        <div className="absolute right-2 top-2">
                          {row.itemType === 'SERVICE' ? (
                            <Badge className="border-0 bg-white/95 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-sky-700 shadow-sm">
                              Service
                            </Badge>
                          ) : (
                            <Badge className="border-0 bg-white/95 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-teal-800 shadow-sm">
                              Product
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
                        <div className="min-w-0 space-y-0.5">
                          <Link
                            to={`/products/${row.id}`}
                            className="line-clamp-2 text-sm font-medium leading-snug text-slate-800 transition group-hover:text-teal-800"
                          >
                            {row.name}
                          </Link>
                          <p className="truncate font-mono text-[11px] text-slate-400">{row.sku}</p>
                        </div>

                        <dl className="grid grid-cols-2 gap-x-2 gap-y-1 border-t border-slate-100 pt-2.5 text-[11px]">
                          <div>
                            <dt className="text-slate-400">Price</dt>
                            <dd className="mt-0.5 text-sm font-medium tabular-nums text-slate-800">
                              {currency(row.sellingPrice)}
                            </dd>
                          </div>
                          <div className="min-w-0">
                            <dt className="text-slate-400">Barcode</dt>
                            <dd className="mt-0.5 truncate font-mono text-xs text-slate-600">
                              {hasBarcode(row) ? row.barcode : '—'}
                            </dd>
                          </div>
                        </dl>

                        <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                          <p className="min-w-0 truncate text-[11px] text-slate-500">
                            {row.preferredSupplierName || `${row.supplierCount ?? 0} suppliers`}
                          </p>
                          <div className="flex shrink-0 gap-2">
                            <Link
                              className="text-xs font-medium text-teal-700 hover:text-teal-900"
                              to={`/products/${row.id}`}
                            >
                              View
                            </Link>
                            {canWrite ? (
                              <Link
                                className="text-xs font-medium text-slate-500 hover:text-slate-800"
                                to={`/products/${row.id}/edit`}
                              >
                                Edit
                              </Link>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="py-16 text-center text-sm text-slate-500">
                {deferredSearch
                  ? `No products & services match “${deferredSearch}”.`
                  : 'No products & services found.'}
              </div>
            )}
          </div>
        )}
      </ListTablePanel>
    </ListPageShell>
  )
}
