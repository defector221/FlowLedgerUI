import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Building2, CalendarDays, FileText, MapPin, RefreshCw, Truck, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/PageChrome'
import { DocumentSummaryCard } from '@/components/documents/DocumentSummaryCard'
import { InventorySelectionModal } from '@/features/inventory/InventorySelectionModal'
import { customerApi, organizationApi, salesApi, warehouseApi, aiApi } from '@/services/api'
import { getApiErrorMessage, getSalesAllocationConflict, notifyWorkflowApproval } from '@/lib/api-error'
import { formatPlaceOfSupply } from '@/lib/gst-states'
import { currency, quantity as formatQty } from '@/lib/utils'
import { Badge, Button, Card, CardContent, CardHeader, Select, SelectContent, SelectItem, SelectTrigger, Table } from '@/components/ui'
import { ApprovalHistoryPanel } from '@/features/ai/ApprovalHistoryPanel'
import type { AllocationCandidate, SalesAllocationConflict } from '@/types/api'

type SalesLine = {
  id?: string
  productId?: string
  description?: string
  quantity?: number | string
  rate?: number | string
  discountPercent?: number | string
  taxRate?: number | string
  lineTotal?: number | string
  hsnSacCode?: string
  inventoryBatchId?: string
  allocationMode?: string
  warehouseId?: string
}

type SalesOrderDoc = {
  id: string
  orderNumber: string
  orderDate: string
  expectedDeliveryDate?: string
  customerId: string
  quotationId?: string
  status: string
  warehouseId?: string
  placeOfSupply?: string
  billingAddress?: string
  shippingAddress?: string
  notes?: string
  termsAndConditions?: string
  subtotal?: number
  discountTotal?: number
  taxTotal?: number
  grandTotal?: number
  createdAt?: string
  items?: SalesLine[]
}

function money(value: unknown) {
  const n = Number(value ?? 0)
  return currency(Number.isFinite(n) ? n : 0)
}

export function SalesOrderDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [warehouseId, setWarehouseId] = useState('')
  const [batchModal, setBatchModal] = useState<{
    conflict: SalesAllocationConflict
    candidates: AllocationCandidate[]
  } | null>(null)

  const { data, isLoading, refetch, error, isFetching } = useQuery({
    queryKey: ['sales-order', id],
    queryFn: () => salesApi.getOrder(id) as Promise<SalesOrderDoc>,
    enabled: !!id,
  })

  const { data: customer } = useQuery({
    queryKey: ['customers', data?.customerId],
    queryFn: () => customerApi.get(String(data?.customerId)),
    enabled: !!data?.customerId,
  })

  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: warehouseApi.list })
  const { data: settings } = useQuery({
    queryKey: ['organization', 'settings'],
    queryFn: organizationApi.settings,
  })

  const { data: challans = [] } = useQuery({
    queryKey: ['challans', 'for-order', id],
    queryFn: () => salesApi.listChallans({ size: 200 }).then((p) => p.content),
    enabled: !!id,
  })

  const { data: approvalHistory = [] } = useQuery({
    queryKey: ['workflow-approvals', 'SALES_ORDER', id],
    queryFn: async () => {
      try {
        return await aiApi.workflowApprovalsForEntity('SALES_ORDER', id)
      } catch {
        return []
      }
    },
    enabled: !!id,
    refetchOnWindowFocus: true,
  })

  const linkedChallans = (challans as Array<{ id?: string; salesOrderId?: string; challanNumber?: string }>).filter(
    (c) => String(c.salesOrderId) === id,
  )

  const resolveWarehouseId = () => {
    if (warehouseId) return warehouseId
    const fromOrder = data?.warehouseId
    if (fromOrder && warehouses.some((w) => w.id === fromOrder)) return String(fromOrder)
    const fromSettings = settings?.defaultWarehouseId
    if (fromSettings && warehouses.some((w) => w.id === fromSettings)) return String(fromSettings)
    return warehouses[0]?.id ? String(warehouses[0].id) : ''
  }

  const confirmOrder = async () => {
    const wh = resolveWarehouseId()
    if (!wh) {
      toast.error('Select a warehouse before confirming the order')
      return
    }
    setConfirmBusy(true)
    try {
      await salesApi.confirmOrder(id, { warehouseId: wh })
      await queryClient.invalidateQueries({ queryKey: ['sales-order', id] })
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      toast.success('Sales order confirmed and stock reserved')
    } catch (err) {
      const conflict = getSalesAllocationConflict(err)
      if (conflict?.candidates?.length && conflict.lineId) {
        setBatchModal({ conflict, candidates: conflict.candidates })
        return
      }
      toast.error(getApiErrorMessage(err))
    } finally {
      setConfirmBusy(false)
    }
  }

  const confirmBatchSelection = async (batchId: string) => {
    if (!batchModal?.conflict.lineId) return
    setConfirmBusy(true)
    try {
      await salesApi.confirmOrderLineAllocation(id, batchModal.conflict.lineId, {
        batchId,
        allocationMode: 'BATCH_MANUAL',
      })
      setBatchModal(null)
      await queryClient.invalidateQueries({ queryKey: ['sales-order', id] })
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      toast.success('Batch allocated — retry confirm if other lines still need allocation')
      const wh = resolveWarehouseId()
      if (wh && data?.status === 'DRAFT') {
        await salesApi.confirmOrder(id, { warehouseId: wh })
        toast.success('Sales order confirmed')
      }
    } catch (err) {
      const conflict = getSalesAllocationConflict(err)
      if (conflict?.candidates?.length && conflict.lineId) {
        setBatchModal({ conflict, candidates: conflict.candidates })
        return
      }
      toast.error(getApiErrorMessage(err))
    } finally {
      setConfirmBusy(false)
    }
  }

  const toChallan = async () => {
    const wh = resolveWarehouseId()
    if (!wh) {
      toast.error('Add a warehouse before creating a delivery challan')
      return
    }
    try {
      const challan = await salesApi.convertOrderToChallan(id, { warehouseId: wh })
      await queryClient.invalidateQueries({ queryKey: ['sales-order', id] })
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      await queryClient.invalidateQueries({ queryKey: ['challans'] })
      toast.success('Sales order converted to delivery challan')
      if (challan?.id) navigate(`/sales/challans/${String(challan.id)}`)
    } catch (err) {
      if (notifyWorkflowApproval(err)) {
        void queryClient.invalidateQueries({ queryKey: ['workflow-approvals', 'SALES_ORDER', id] })
        void queryClient.invalidateQueries({ queryKey: ['ai-workflow-approvals'] })
        return
      }
      toast.error(getApiErrorMessage(err))
    }
  }

  const toInvoice = async () => {
    const wh = resolveWarehouseId()
    try {
      const invoice = await salesApi.convertOrderToInvoice(id, wh ? { warehouseId: wh } : {})
      await queryClient.invalidateQueries({ queryKey: ['sales-order', id] })
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      await queryClient.invalidateQueries({ queryKey: ['invoices'] })
      toast.success('Sales order converted to invoice')
      if (invoice?.id) navigate(`/sales/invoices/${String(invoice.id)}`)
    } catch (err) {
      if (notifyWorkflowApproval(err)) {
        void queryClient.invalidateQueries({ queryKey: ['workflow-approvals', 'SALES_ORDER', id] })
        void queryClient.invalidateQueries({ queryKey: ['ai-workflow-approvals'] })
        return
      }
      toast.error(getApiErrorMessage(err))
    }
  }

  const cancel = async () => {
    try {
      await salesApi.cancelOrder(id)
      await queryClient.invalidateQueries({ queryKey: ['sales-order', id] })
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      toast.success('Sales order cancelled')
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    }
  }

  if (isLoading) {
    return <p className="py-20 text-center text-sm text-slate-500">Loading sales order…</p>
  }
  if (error || !data) {
    return <p className="py-20 text-center text-sm text-rose-600">Unable to load sales order.</p>
  }

  const status = String(data.status ?? 'DRAFT')
  const cancelled = status === 'CANCELLED'
  const isDraft = status === 'DRAFT'
  const items = data.items ?? []
  const latestApproval = approvalHistory[0]
  const latestRejected = latestApproval?.status === 'REJECTED'
  const latestPending = latestApproval?.status === 'PENDING'
  const displayStatus = latestPending ? 'IN APPROVAL' : latestRejected ? 'REJECTED' : status
  const statusVariant = latestPending ? 'warning' : latestRejected || cancelled ? 'danger' : 'default'
  const convertLocked = cancelled || latestPending || isDraft
  const selectedWarehouse = warehouseId || resolveWarehouseId()

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.orderNumber}
        subtitle={`Sales order · ${data.orderDate}`}
        actions={
          <>
            <Badge variant={statusVariant}>{displayStatus}</Badge>
            <Button
              variant="outline"
              className="cursor-pointer"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            {isDraft && !latestPending && !cancelled ? (
              <>
                {warehouses.length > 0 ? (
                  <Select value={selectedWarehouse} onValueChange={setWarehouseId}>
                    <SelectTrigger className="h-9 w-44">
                      <span className="truncate text-sm">{warehouses.find((w) => w.id === selectedWarehouse)?.warehouseName ?? 'Warehouse'}</span>
                    </SelectTrigger>
                    <SelectContent>
                      {warehouses.map((w) => (
                        <SelectItem key={w.id} value={w.id}>
                          {w.warehouseName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
                <Button className="cursor-pointer" onClick={confirmOrder} disabled={confirmBusy}>
                  Confirm order
                </Button>
              </>
            ) : null}
            {linkedChallans.length > 0 ? (
              linkedChallans.map((c) => (
                <Link key={c.id} to={`/sales/challans/${c.id}`}>
                  <Button variant="outline" className="cursor-pointer">
                    {linkedChallans.length > 1 ? `Challan ${c.challanNumber ?? ''}` : 'View challan'}
                  </Button>
                </Link>
              ))
            ) : (
              <Button
                className="cursor-pointer"
                onClick={toChallan}
                disabled={convertLocked}
                title={
                  isDraft
                    ? 'Confirm the order first'
                    : latestPending
                      ? 'Awaiting workflow approval'
                      : latestRejected
                        ? 'Retrying will resubmit this order for approval'
                        : undefined
                }
              >
                {latestRejected ? 'Retry to challan' : 'To challan'}
              </Button>
            )}
            <Button
              variant="outline"
              className="cursor-pointer"
              onClick={toInvoice}
              disabled={convertLocked}
              title={isDraft ? 'Confirm the order first' : undefined}
            >
              {latestRejected ? 'Retry to invoice' : 'To invoice'}
            </Button>
            {!cancelled && !latestPending && status !== 'FULFILLED' && (
              <Button variant="outline" className="cursor-pointer" onClick={cancel}>
                Cancel
              </Button>
            )}
          </>
        }
      />

      {latestPending ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-5 py-4">
          <p className="text-sm font-semibold text-amber-950">In approval</p>
          <p className="mt-1 text-sm text-amber-900/90">
            Convert actions are locked until{' '}
            {latestApproval?.currentStepRole
              ? latestApproval.currentStepRole.replaceAll('_', ' ').toLowerCase()
              : 'the approver'}{' '}
            completes this request
            {latestApproval?.currentStep && latestApproval?.totalSteps
              ? ` (step ${latestApproval.currentStep}/${latestApproval.totalSteps})`
              : ''}
            .
          </p>
          <Link to="/ai/workflows" className="mt-2 inline-block text-sm font-medium text-teal-700 hover:underline">
            Open workflows inbox
          </Link>
        </div>
      ) : null}

      {latestRejected ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 px-5 py-4">
          <p className="text-sm font-semibold text-rose-950">
            Sales order rejected
            {latestApproval?.decidedByName ? ` by ${latestApproval.decidedByName}` : null}
          </p>
          <p className="mt-1 text-sm text-rose-900/90">
            {latestApproval?.remarks?.trim()
              ? latestApproval.remarks
              : 'Review the approval history comments, fix the order if needed, then retry convert to resubmit for approval.'}
          </p>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <DocumentSummaryCard
            title="Sales Order Summary"
            documentNumber={data.orderNumber}
            status={displayStatus}
            statusVariant={statusVariant}
            createdAt={data.createdAt}
            notes={data.notes}
            fields={[
              {
                key: 'customer',
                label: 'Customer',
                icon: UserRound,
                iconTone: 'violet',
                value: customer?.companyName ?? customer?.customerName ?? String(data.customerId ?? '—'),
                detail: customer?.gstin ? `GSTIN: ${customer.gstin}` : customer?.customerCode || undefined,
              },
              {
                key: 'orderDate',
                label: 'Order date',
                icon: CalendarDays,
                iconTone: 'blue',
                value: data.orderDate,
              },
              {
                key: 'expectedDelivery',
                label: 'Expected delivery',
                icon: Truck,
                iconTone: 'teal',
                value: data.expectedDeliveryDate ?? '—',
              },
              {
                key: 'warehouse',
                label: 'Warehouse',
                icon: Building2,
                iconTone: 'slate',
                value:
                  warehouses.find((w) => w.id === (data.warehouseId ?? selectedWarehouse))?.warehouseName ??
                  (data.warehouseId ? String(data.warehouseId) : '—'),
              },
              {
                key: 'placeOfSupply',
                label: 'Place of supply',
                icon: MapPin,
                iconTone: 'teal',
                value: formatPlaceOfSupply(data.placeOfSupply).title,
                detail: formatPlaceOfSupply(data.placeOfSupply).detail,
              },
              {
                key: 'billing',
                label: 'Billing address',
                icon: Building2,
                iconTone: 'blue',
                value: data.billingAddress?.trim() || '—',
              },
              {
                key: 'shipping',
                label: 'Shipping address',
                icon: Truck,
                iconTone: 'amber',
                value: data.shippingAddress?.trim() || '—',
              },
              ...(data.quotationId
                ? [
                    {
                      key: 'quotation',
                      label: 'Source quotation',
                      icon: FileText,
                      iconTone: 'slate' as const,
                      span: 2 as const,
                      value: (
                        <Link
                          to={`/sales/quotations/${data.quotationId}`}
                          className="font-medium text-teal-700 hover:underline"
                        >
                          Open quotation
                        </Link>
                      ),
                    },
                  ]
                : []),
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
                    <th className="p-3 text-right text-xs text-slate-500">QTY</th>
                    <th className="p-3 text-right text-xs text-slate-500">RATE</th>
                    <th className="p-3 text-right text-xs text-slate-500">DISC %</th>
                    <th className="p-3 text-right text-xs text-slate-500">TAX %</th>
                    <th className="p-3 text-left text-xs text-slate-500">BATCH</th>
                    <th className="p-3 text-right text-xs text-slate-500">AMOUNT</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length ? (
                    items.map((item, idx) => (
                      <tr key={item.id ?? idx} className="border-b">
                        <td className="p-3">
                          <div className="font-medium text-slate-800">{item.description || '—'}</div>
                          {item.hsnSacCode ? <div className="text-xs text-slate-400">HSN {item.hsnSacCode}</div> : null}
                        </td>
                        <td className="p-3 text-right tabular-nums">{formatQty(item.quantity)}</td>
                        <td className="p-3 text-right tabular-nums">{money(item.rate)}</td>
                        <td className="p-3 text-right tabular-nums">{formatQty(item.discountPercent ?? 0)}</td>
                        <td className="p-3 text-right tabular-nums">{formatQty(item.taxRate ?? 0)}</td>
                        <td className="p-3 text-xs text-slate-500">
                          {item.inventoryBatchId ? (
                            <>
                              <span className="font-mono">{item.inventoryBatchId.slice(0, 8)}…</span>
                              {item.allocationMode ? (
                                <div className="text-slate-400">{item.allocationMode.replaceAll('_', ' ')}</div>
                              ) : null}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="p-3 text-right tabular-nums font-medium">{money(item.lineTotal)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-sm text-slate-500">
                        No line items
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
              <h2 className="font-semibold">Totals</h2>
            </CardHeader>
            <CardContent className="space-y-3 p-6 text-sm">
              <TotalRow label="Subtotal" value={money(data.subtotal)} />
              <TotalRow label="Discount" value={`−${money(data.discountTotal)}`} />
              <TotalRow label="Tax" value={money(data.taxTotal)} />
              <div className="border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">Grand total</span>
                  <span className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900">
                    {money(data.grandTotal)}
                  </span>
                </div>
              </div>
              {data.termsAndConditions ? (
                <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                  <p className="mb-1 font-semibold uppercase tracking-wide text-slate-400">Terms</p>
                  {data.termsAndConditions}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <h2 className="font-semibold">Approval history</h2>
                <p className="text-xs text-slate-500">Workflow decisions and comments for this order.</p>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              <ApprovalHistoryPanel
                requests={approvalHistory}
                emptyLabel="No workflow approvals for this sales order yet."
                showDocumentLink={false}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      <InventorySelectionModal
        open={Boolean(batchModal)}
        title="Select batch for sales order"
        description={batchModal?.conflict.message ?? 'Multiple batches are available. Choose which batch to reserve.'}
        candidates={batchModal?.candidates ?? []}
        busy={confirmBusy}
        onSelect={confirmBatchSelection}
        onCancel={() => setBatchModal(null)}
      />
    </div>
  )
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-slate-600">
      <span>{label}</span>
      <b className="tabular-nums text-slate-900">{value}</b>
    </div>
  )
}
