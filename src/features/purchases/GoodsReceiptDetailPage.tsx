import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Building2, CalendarDays, FileText, RefreshCw, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/PageChrome'
import { DocumentSummaryCard } from '@/components/documents/DocumentSummaryCard'
import { productApi, purchaseApi, supplierApi, warehouseApi, labelApi } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { todayIso } from '@/lib/dates'
import { quantity as formatQty } from '@/lib/utils'
import { PartySelectLabel } from '@/components/party/PartySelectLabel'
import { Badge, Button, Card, CardContent, CardHeader, Dialog, DialogContent, DialogTitle, Table } from '@/components/ui'

type GrnLine = {
  id?: string
  productId?: string
  description?: string
  batchNumber?: string
  expiryDate?: string
  quantity?: number | string
}

type GoodsReceiptDoc = {
  id: string
  grnNumber?: string
  supplierId?: string
  purchaseOrderId?: string
  warehouseId?: string
  receiptDate?: string
  status?: string
  notes?: string
  createdAt?: string
  items?: GrnLine[]
}

function qty(value: unknown) {
  return formatQty(typeof value === 'string' || typeof value === 'number' ? value : Number(value ?? 0))
}

export function GoodsReceiptDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [labelPromptOpen, setLabelPromptOpen] = useState(false)
  const [confirmedProductIds, setConfirmedProductIds] = useState<string[]>([])

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['grn', id],
    queryFn: () => purchaseApi.getGrn(id) as Promise<GoodsReceiptDoc>,
    enabled: !!id,
  })

  const supplierId = data?.supplierId ? String(data.supplierId) : ''
  const { data: supplier } = useQuery({
    queryKey: ['suppliers', supplierId],
    queryFn: () => supplierApi.get(supplierId),
    enabled: !!supplierId,
  })

  const { data: products = [] } = useQuery({
    queryKey: ['products', 'grn-detail'],
    queryFn: () => productApi.listAll({ size: 200 }),
  })
  const productNameById = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p.name])) as Record<string, string>,
    [products],
  )

  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: warehouseApi.list })

  const { data: linkedInvoices = [] } = useQuery({
    queryKey: ['purchase-invoices', 'by-grn', id],
    queryFn: () => purchaseApi.listInvoicesByGrn(id),
    enabled: !!id,
  })
  const linkedInvoice = linkedInvoices.find((row) => String(row.status) !== 'CANCELLED')

  const status = String(data?.status ?? 'DRAFT')
  const cancelled = status === 'CANCELLED'
  const items = data?.items ?? []
  const warehouse = warehouses.find((w) => w.id === data?.warehouseId)

  const confirm = async () => {
    try {
      await purchaseApi.confirmGrn(id)
      await queryClient.invalidateQueries({ queryKey: ['grn', id] })
      await queryClient.invalidateQueries({ queryKey: ['grn'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success('Goods receipt confirmed')
      const productIds = items.map((line) => String(line.productId ?? '')).filter(Boolean)
      setConfirmedProductIds(productIds)
      setLabelPromptOpen(true)
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to confirm goods receipt'))
    }
  }

  const queueLabels = async () => {
    try {
      const templates = await labelApi.templates.list()
      const templateId = templates[0]?.id
      if (!templateId || !confirmedProductIds.length) {
        toast.message('No label template configured')
        return
      }
      await labelApi.print({ templateId, productIds: confirmedProductIds, copies: 1 })
      toast.success('Label print job queued')
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to queue labels'))
    } finally {
      setLabelPromptOpen(false)
    }
  }

  const cancel = async () => {
    try {
      await purchaseApi.cancelGrn(id)
      await queryClient.invalidateQueries({ queryKey: ['grn', id] })
      await queryClient.invalidateQueries({ queryKey: ['grn'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success('Goods receipt cancelled')
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to cancel goods receipt'))
    }
  }

  const createOrOpenInvoice = async () => {
    if (linkedInvoice?.id) {
      navigate(`/purchases/invoices/${String(linkedInvoice.id)}`)
      return
    }
    try {
      const invoice = await purchaseApi.createInvoiceFromGrn(id, {
        invoiceDate: todayIso(),
      })
      await queryClient.invalidateQueries({ queryKey: ['purchase-invoices'] })
      await queryClient.invalidateQueries({ queryKey: ['purchase-invoices', 'by-grn', id] })
      toast.success('Purchase invoice created')
      if (invoice?.id) navigate(`/purchases/invoices/${String(invoice.id)}`)
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to create purchase invoice'))
    }
  }

  if (isLoading) return <p className="py-20 text-center text-sm text-slate-500">Loading goods receipt…</p>
  if (error || !data) return <p className="py-20 text-center text-sm text-rose-600">Unable to load goods receipt.</p>

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.grnNumber ?? 'Goods receipt'}
        subtitle={`Goods receipt · ${data.receiptDate ?? ''}`}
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
                  <Link to={`/purchases/grn/${id}/edit`}>Edit</Link>
                </Button>
                <Button className="cursor-pointer" onClick={confirm}>
                  Confirm receipt
                </Button>
              </>
            )}
            {status === 'CONFIRMED' && (
              <Button className="cursor-pointer" onClick={createOrOpenInvoice}>
                {linkedInvoice ? 'Open invoice' : 'Create invoice'}
              </Button>
            )}
            {!cancelled && (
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
            title="Goods Receipt Summary"
            documentNumber={data.grnNumber}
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
                value: supplier ? <PartySelectLabel party={supplier} /> : supplierId || '—',
                detail: supplier?.gstin ? `GSTIN: ${supplier.gstin}` : undefined,
              },
              {
                key: 'po',
                label: 'Purchase order',
                icon: FileText,
                iconTone: 'blue',
                value: data.purchaseOrderId ? (
                  <Link
                    className="font-medium text-teal-700 hover:underline"
                    to={`/purchases/orders/${String(data.purchaseOrderId)}`}
                  >
                    Open purchase order
                  </Link>
                ) : (
                  '—'
                ),
              },
              {
                key: 'warehouse',
                label: 'Warehouse',
                icon: Building2,
                iconTone: 'teal',
                value: warehouse?.warehouseName ?? String(data.warehouseId ?? '—'),
              },
              {
                key: 'date',
                label: 'Receipt date',
                icon: CalendarDays,
                iconTone: 'amber',
                value: data.receiptDate ?? '—',
              },
            ]}
          />

          <Card>
            <CardHeader>
              <h2 className="font-semibold">Received items</h2>
            </CardHeader>
            <CardContent>
              <Table>
                <thead>
                  <tr className="border-b">
                    <th className="p-3 text-xs text-slate-500">ITEM</th>
                    <th className="p-3 text-xs text-slate-500">BATCH</th>
                    <th className="p-3 text-right text-xs text-slate-500">QTY</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length ? (
                    items.map((item, idx) => {
                      const name =
                        item.description || (item.productId ? productNameById[item.productId] : undefined) || '—'
                      return (
                        <tr key={item.id ?? idx} className="border-b">
                          <td className="p-3 font-medium text-slate-800">{name}</td>
                          <td className="p-3 text-slate-500">
                            {item.batchNumber || '—'}
                            {item.expiryDate ? ` · exp ${item.expiryDate}` : ''}
                          </td>
                          <td className="p-3 text-right tabular-nums">{qty(item.quantity)}</td>
                        </tr>
                      )
                    })
                  ) : (
                    <tr>
                      <td colSpan={3} className="p-6 text-center text-sm text-slate-500">
                        No lines
                      </td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">Linked documents</h2>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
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
                <Link to="/purchases/grn">
                  <FileText className="size-3.5" />
                  Back to list
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={labelPromptOpen} onOpenChange={setLabelPromptOpen}>
        <DialogContent>
          <DialogTitle>Generate receiving labels?</DialogTitle>
          <p className="text-sm text-slate-600">
            GRN confirmed for {confirmedProductIds.length} product line(s). Queue barcode labels now?
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setLabelPromptOpen(false)}>
              Skip
            </Button>
            <Button onClick={() => void queueLabels()}>Print labels</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export type { GoodsReceiptDoc, GrnLine }
