import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CalendarDays, FileText, RefreshCw, Truck, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/PageChrome'
import { DocumentSummaryCard } from '@/components/documents/DocumentSummaryCard'
import { organizationApi, productApi, purchaseApi, supplierApi, supplierCatalogApi, warehouseApi } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { todayIso } from '@/lib/dates'
import { resolveDefaultWarehouseId } from '@/lib/warehouse'
import { currency, quantity as formatQty } from '@/lib/utils'
import { PartySelectLabel } from '@/components/party/PartySelectLabel'
import { Badge, Button, Card, CardContent, CardHeader, Table } from '@/components/ui'

type PurchaseOrderLine = {
  id?: string
  productId?: string
  description?: string
  hsnSacCode?: string
  quantity?: number | string
  rate?: number | string
  discountPercent?: number | string
  taxRate?: number | string
  lineTotal?: number | string
}

type PurchaseOrderDoc = {
  id: string
  poNumber?: string
  supplierId?: string
  orderDate?: string
  expectedDeliveryDate?: string
  status?: string
  notes?: string
  termsAndConditions?: string
  subtotal?: number | string
  discountTotal?: number | string
  taxTotal?: number | string
  grandTotal?: number | string
  createdAt?: string
  items?: PurchaseOrderLine[]
}

type FulfillmentLine = {
  productId?: string
  description?: string
  orderedQty?: number | string
  receivedQty?: number | string
  invoicedQty?: number | string
  receivableQty?: number | string
  billableQty?: number | string
}

type OrderFulfillment = {
  lines?: FulfillmentLine[]
  grnIds?: string[]
  goodsReceiptIds?: string[]
  invoiceIds?: string[]
  purchaseInvoiceIds?: string[]
}

function money(value: unknown) {
  const n = Number(value ?? 0)
  return currency(Number.isFinite(n) ? n : 0)
}

function qty(value: unknown) {
  return formatQty(typeof value === 'string' || typeof value === 'number' ? value : Number(value ?? 0))
}

export function PurchaseOrderDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['purchase-order', id],
    queryFn: () => purchaseApi.getOrder(id) as Promise<PurchaseOrderDoc>,
    enabled: !!id,
  })

  const { data: fulfillment } = useQuery({
    queryKey: ['purchase-order-fulfillment', id],
    queryFn: async () => {
      try {
        return (await purchaseApi.getOrderFulfillment(id)) as OrderFulfillment
      } catch {
        return null
      }
    },
    enabled: !!id,
  })

  const supplierId = data?.supplierId ? String(data.supplierId) : ''
  const { data: supplier } = useQuery({
    queryKey: ['suppliers', supplierId],
    queryFn: () => supplierApi.get(supplierId),
    enabled: !!supplierId,
  })
  const { data: supplierCatalog = [] } = useQuery({
    queryKey: ['supplier-catalog', supplierId],
    queryFn: () => supplierCatalogApi.listActiveBySupplier(supplierId),
    enabled: !!supplierId,
  })
  const supplierCodeByProductId = useMemo(
    () =>
      Object.fromEntries(
        supplierCatalog.map((row) => [
          row.productId,
          row.supplierSku ?? row.supplierBarcode ?? row.supplierProductName ?? '',
        ]),
      ) as Record<string, string>,
    [supplierCatalog],
  )

  const { data: products = [] } = useQuery({
    queryKey: ['products', 'purchase-order-detail'],
    queryFn: () => productApi.listAll({ size: 200 }),
  })
  const productNameById = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p.name])) as Record<string, string>,
    [products],
  )

  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: warehouseApi.list })
  const { data: settings } = useQuery({
    queryKey: ['organization', 'settings'],
    queryFn: organizationApi.settings,
  })

  const { data: linkedGrns = [] } = useQuery({
    queryKey: ['grn', 'by-order', id],
    queryFn: () => purchaseApi.listGrnByOrder(id),
    enabled: !!id,
  })
  const { data: linkedInvoices = [] } = useQuery({
    queryKey: ['purchase-invoices', 'by-order', id],
    queryFn: () => purchaseApi.listInvoicesByOrder(id),
    enabled: !!id,
  })

  const status = String(data?.status ?? 'DRAFT')
  const cancelled = status === 'CANCELLED'
  const confirmed = status === 'CONFIRMED'
  const items = data?.items ?? []
  const progressLines = fulfillment?.lines ?? []
  // Prefer fulfillment remaining qty; if fulfillment is missing, still allow GRN/PI when the PO has lines.
  const hasReceivable =
    fulfillment == null ? items.length > 0 : progressLines.some((l) => Number(l.receivableQty ?? 0) > 0)
  const hasBillable =
    fulfillment == null ? items.length > 0 : progressLines.some((l) => Number(l.billableQty ?? 0) > 0)

  const resolveWarehouseId = () =>
    resolveDefaultWarehouseId(warehouses, settings?.defaultWarehouseId) || String(warehouses[0]?.id ?? '')

  const confirm = async () => {
    try {
      await purchaseApi.confirmOrder(id)
      await queryClient.invalidateQueries({ queryKey: ['purchase-order', id] })
      await queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
      toast.success('Purchase order confirmed')
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to confirm purchase order'))
    }
  }

  const cancel = async () => {
    try {
      await purchaseApi.cancelOrder(id)
      await queryClient.invalidateQueries({ queryKey: ['purchase-order', id] })
      await queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
      toast.success('Purchase order cancelled')
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to cancel purchase order'))
    }
  }

  const createGrn = async () => {
    const warehouseId = resolveWarehouseId()
    if (!warehouseId) {
      toast.error('Add a warehouse before creating a GRN')
      return
    }
    try {
      const grn = await purchaseApi.createGrnFromOrder(id, {
        warehouseId,
        receiptDate: (data?.expectedDeliveryDate ? String(data.expectedDeliveryDate).slice(0, 10) : '') || todayIso(),
      })
      await queryClient.invalidateQueries({ queryKey: ['grn'] })
      await queryClient.invalidateQueries({ queryKey: ['grn', 'by-order', id] })
      await queryClient.invalidateQueries({ queryKey: ['purchase-order-fulfillment', id] })
      toast.success('Goods receipt created')
      if (grn?.id) navigate(`/purchases/grn/${String(grn.id)}`)
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to create goods receipt'))
    }
  }

  const createInvoice = async () => {
    try {
      const invoice = await purchaseApi.createInvoiceFromOrder(id, {
        invoiceDate: todayIso(),
      })
      await queryClient.invalidateQueries({ queryKey: ['purchase-invoices'] })
      await queryClient.invalidateQueries({ queryKey: ['purchase-invoices', 'by-order', id] })
      await queryClient.invalidateQueries({ queryKey: ['purchase-order-fulfillment', id] })
      toast.success('Purchase invoice created')
      if (invoice?.id) navigate(`/purchases/invoices/${String(invoice.id)}`)
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to create purchase invoice'))
    }
  }

  if (isLoading) return <p className="py-20 text-center text-sm text-slate-500">Loading purchase order…</p>
  if (error || !data) return <p className="py-20 text-center text-sm text-rose-600">Unable to load purchase order.</p>

  const supplierLabelValue = supplier ? <PartySelectLabel party={supplier} /> : supplierId || '—'

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.poNumber ?? 'Purchase order'}
        subtitle={`Purchase order · ${data.orderDate ?? ''}`}
        actions={
          <>
            <Badge variant={cancelled ? 'danger' : 'default'}>{status}</Badge>
            <Button
              variant="outline"
              className="cursor-pointer"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            {status === 'DRAFT' && (
              <>
                <Button variant="outline" className="cursor-pointer" asChild>
                  <Link to={`/purchases/orders/${id}/edit`}>Edit</Link>
                </Button>
                <Button className="cursor-pointer" onClick={confirm}>
                  Confirm
                </Button>
              </>
            )}
            {confirmed && (
              <>
                <Button
                  className="cursor-pointer"
                  onClick={createGrn}
                  disabled={!hasReceivable}
                  title={!hasReceivable ? 'Nothing left to receive on this order' : undefined}
                >
                  Create GRN
                </Button>
                <Button
                  variant="outline"
                  className="cursor-pointer"
                  onClick={createInvoice}
                  disabled={!hasBillable}
                  title={!hasBillable ? 'Nothing left to invoice on this order' : undefined}
                >
                  Create invoice
                </Button>
              </>
            )}
            {!cancelled && status !== 'FULFILLED' && (
              <Button variant="outline" className="cursor-pointer" onClick={cancel}>
                Cancel
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <DocumentSummaryCard
            title="Purchase Order Summary"
            documentNumber={data.poNumber}
            status={status}
            statusVariant={cancelled ? 'danger' : 'default'}
            createdAt={data.createdAt}
            notes={data.notes}
            fields={[
              {
                key: 'supplier',
                label: 'Supplier',
                icon: UserRound,
                iconTone: 'violet',
                value: supplierLabelValue,
                detail: supplier?.gstin ? `GSTIN: ${supplier.gstin}` : supplier?.supplierCode || undefined,
              },
              {
                key: 'orderDate',
                label: 'Order date',
                icon: CalendarDays,
                iconTone: 'blue',
                value: data.orderDate ?? '—',
              },
              {
                key: 'expected',
                label: 'Expected delivery',
                icon: Truck,
                iconTone: 'teal',
                value: data.expectedDeliveryDate ?? '—',
              },
            ]}
          />

          <Card>
            <CardHeader>
              <h2 className="font-semibold">Line items</h2>
            </CardHeader>
            <CardContent>
              <Table>
                <thead>
                  <tr className="border-b">
                    <th className="p-3 text-xs text-slate-500">ITEM</th>
                    <th className="p-3 text-right text-xs text-slate-500">ORDERED</th>
                    <th className="p-3 text-right text-xs text-slate-500">RECEIVED</th>
                    <th className="p-3 text-right text-xs text-slate-500">INVOICED</th>
                    <th className="p-3 text-right text-xs text-slate-500">RATE</th>
                    <th className="p-3 text-right text-xs text-slate-500">AMOUNT</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length ? (
                    items.map((item, idx) => {
                      const progress = progressLines.find((l) => String(l.productId) === String(item.productId))
                      const name =
                        item.description || (item.productId ? productNameById[item.productId] : undefined) || '—'
                      return (
                        <tr key={item.id ?? idx} className="border-b">
                          <td className="p-3">
                            <div className="font-medium text-slate-800">{name}</div>
                            {item.hsnSacCode ? (
                              <div className="text-xs text-slate-400">HSN {item.hsnSacCode}</div>
                            ) : null}
                            {item.productId && supplierCodeByProductId[item.productId] ? (
                              <div className="text-xs text-violet-600">
                                Supplier code: {supplierCodeByProductId[item.productId]}
                              </div>
                            ) : null}
                          </td>
                          <td className="p-3 text-right tabular-nums">{qty(progress?.orderedQty ?? item.quantity)}</td>
                          <td className="p-3 text-right tabular-nums">
                            {qty(progress?.receivedQty ?? 0)}
                            {progress && Number(progress.receivableQty ?? 0) > 0 ? (
                              <div className="text-[11px] text-amber-600">{qty(progress.receivableQty)} remaining</div>
                            ) : null}
                          </td>
                          <td className="p-3 text-right tabular-nums">
                            {qty(progress?.invoicedQty ?? 0)}
                            {progress && Number(progress.billableQty ?? 0) > 0 ? (
                              <div className="text-[11px] text-amber-600">{qty(progress.billableQty)} remaining</div>
                            ) : null}
                          </td>
                          <td className="p-3 text-right tabular-nums">{money(item.rate)}</td>
                          <td className="p-3 text-right font-medium tabular-nums">{money(item.lineTotal)}</td>
                        </tr>
                      )
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-sm text-slate-500">
                        No line items
                      </td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </CardContent>
          </Card>

          {data.termsAndConditions ? (
            <Card>
              <CardHeader>
                <h2 className="font-semibold">Terms &amp; conditions</h2>
              </CardHeader>
              <CardContent className="text-sm whitespace-pre-wrap text-slate-600">
                {data.termsAndConditions}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">Totals</h2>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal</span>
                <span className="tabular-nums">{money(data.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Discount</span>
                <span className="tabular-nums">−{money(data.discountTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tax</span>
                <span className="tabular-nums">{money(data.taxTotal)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 font-semibold text-slate-900">
                <span>Grand total</span>
                <span className="tabular-nums">{money(data.grandTotal)}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-semibold">Linked documents</h2>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Goods receipts</p>
                {linkedGrns.length ? (
                  <div className="space-y-1.5">
                    {linkedGrns.map((g) => (
                      <Link
                        key={String(g.id)}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 hover:border-teal-200"
                        to={`/purchases/grn/${String(g.id)}`}
                      >
                        <span className="font-medium text-teal-700">{String(g.grnNumber ?? g.id)}</span>
                        <Badge variant={String(g.status) === 'CANCELLED' ? 'danger' : 'default'}>
                          {String(g.status ?? '')}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500">No receipts yet</p>
                )}
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Purchase invoices</p>
                {linkedInvoices.length ? (
                  <div className="space-y-1.5">
                    {linkedInvoices.map((inv) => (
                      <Link
                        key={String(inv.id)}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 hover:border-teal-200"
                        to={`/purchases/invoices/${String(inv.id)}`}
                      >
                        <span className="font-medium text-teal-700">{String(inv.invoiceNumber ?? inv.id)}</span>
                        <Badge variant={String(inv.status) === 'CANCELLED' ? 'danger' : 'default'}>
                          {String(inv.status ?? '')}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500">No invoices yet</p>
                )}
              </div>
              <Button variant="outline" size="sm" className="cursor-pointer" asChild>
                <Link to="/purchases/orders">
                  <FileText className="size-3.5" />
                  Back to list
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

export type { PurchaseOrderDoc, PurchaseOrderLine, OrderFulfillment as PurchaseOrderFulfillment }
