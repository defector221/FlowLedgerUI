import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Download, Link2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  aiApi,
  customerApi,
  organizationApi,
  productApi,
  purchaseApi,
  paymentApi,
  salesApi,
  supplierApi,
  supplierCatalogApi,
  taxRateApi,
  templateApi,
  warehouseApi,
  type AiWorkflowApproval,
} from '@/services/api'
import { useDocumentTaxLines } from '@/features/tax/useDocumentTaxLines'
import { getApiErrorMessage, notifyWorkflowApproval } from '@/lib/api-error'
import { addDaysIso, defaultDueDate, todayIso } from '@/lib/dates'
import { resolveDefaultWarehouseId } from '@/lib/warehouse'
import { currency, customerLabel, supplierLabel } from '@/lib/utils'
import { PartySelectLabel } from '@/components/party/PartySelectLabel'
import { PageHeader, EmptyState, ListPageShell, ListTablePanel, ListPanelMessage } from '@/components/layout/PageChrome'
import { PaginationControls } from '@/components/ui/PaginationControls'
import { useAuth } from '@/features/auth/auth'
import type { PageResponse } from '@/types/api'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  NumberInput,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  Table,
  Textarea,
} from '@/components/ui'

type PageParams = { page: number; size: number }

const loaders: Record<string, (params: PageParams) => Promise<PageResponse<Record<string, unknown>>>> = {
  quotations: (p) => salesApi.listQuotations(p),
  orders: (p) => salesApi.listOrders(p),
  challans: (p) => salesApi.listChallans(p),
  returns: (p) => salesApi.listReturns(p),
  'credit-notes': (p) => salesApi.listCreditNotes(p),
  invoices: (p) =>
    salesApi.listInvoices(p).then((page) => ({
      ...page,
      content: page.content as unknown as Record<string, unknown>[],
    })),
  'purchase-orders': (p) => purchaseApi.listOrders(p),
  grn: (p) => purchaseApi.listGrn(p),
  'purchase-invoices': (p) => purchaseApi.listInvoices(p),
  'purchase-returns': (p) => purchaseApi.listReturns(p),
  'debit-notes': (p) => purchaseApi.listDebitNotes(p),
  received: async (p) => {
    const rows = (await paymentApi.listReceived()) as unknown as Record<string, unknown>[]
    return { content: rows, page: p.page, size: p.size, totalElements: rows.length, totalPages: 1 }
  },
  'suppliers-payments': async (p) => {
    const rows = (await paymentApi.listSupplier()) as unknown as Record<string, unknown>[]
    return { content: rows, page: p.page, size: p.size, totalElements: rows.length, totalPages: 1 }
  },
}

function documentNumber(row: Record<string, unknown>) {
  return String(
    row.invoiceNumber ??
      row.poNumber ??
      row.grnNumber ??
      row.quotationNumber ??
      row.orderNumber ??
      row.paymentNumber ??
      row.challanNumber ??
      row.returnNumber ??
      row.creditNoteNumber ??
      row.debitNoteNumber ??
      row.noteNumber ??
      '—',
  )
}

function documentDate(row: Record<string, unknown>) {
  return String(
    row.invoiceDate ??
      row.orderDate ??
      row.quotationDate ??
      row.paymentDate ??
      row.challanDate ??
      row.receiptDate ??
      row.returnDate ??
      row.creditNoteDate ??
      row.debitNoteDate ??
      row.noteDate ??
      '—',
  )
}

const writePermissionByEndpoint: Record<string, string> = {
  quotations: 'sales:write',
  invoices: 'sales:write',
  orders: 'sales:write',
  challans: 'sales:write',
  returns: 'sales:write',
  'credit-notes': 'sales:write',
  'purchase-orders': 'purchases:write',
  grn: 'purchases:write',
  'purchase-invoices': 'purchases:write',
  'purchase-returns': 'purchases:write',
  'debit-notes': 'purchases:write',
  received: 'payments:write',
  'suppliers-payments': 'payments:write',
}

const actionEndpoints = new Set([
  'quotations',
  'invoices',
  'orders',
  'challans',
  'returns',
  'credit-notes',
  'purchase-orders',
  'grn',
  'purchase-invoices',
  'purchase-returns',
  'debit-notes',
])

export function DocumentListPage({
  title,
  endpoint,
  createPath,
  createLabel = 'Create',
  unavailable = false,
}: {
  title: string
  endpoint: string
  createPath?: string
  createLabel?: string
  unavailable?: boolean
}) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const focusId = searchParams.get('focus')
  const queryClient = useQueryClient()
  const { can } = useAuth()
  const canWrite = can(writePermissionByEndpoint[endpoint] ?? 'never')
  const showCreate = Boolean(createPath && canWrite)
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const { data, isLoading, isFetching } = useQuery({
    queryKey: [endpoint, page, size],
    queryFn: () => loaders[endpoint]({ page, size }),
    enabled: !unavailable,
  })
  const { data: customers = [] } = useQuery({
    queryKey: ['customers', 'party-labels'],
    queryFn: () => customerApi.listAll({ size: 200 }),
  })
  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', 'party-labels'],
    queryFn: () => supplierApi.listAll({ size: 200 }),
  })
  const { data: challansForOrders = [] } = useQuery({
    queryKey: ['challans', 'all-for-orders'],
    queryFn: () => salesApi.listChallans({ size: 200 }).then((p) => p.content),
    enabled: endpoint === 'orders' && canWrite,
  })
  const workflowEntityType = endpoint === 'orders' ? 'SALES_ORDER' : endpoint === 'quotations' ? 'QUOTATION' : null
  const { data: workflowApprovals = [] } = useQuery({
    queryKey: ['ai-workflow-approvals', 'all'],
    queryFn: async () => {
      try {
        return await aiApi.workflowApprovals('all')
      } catch {
        return [] as AiWorkflowApproval[]
      }
    },
    enabled: !!workflowEntityType,
    refetchOnWindowFocus: true,
  })
  const approvalByEntityId = useMemo(() => {
    if (!workflowEntityType) return {} as Record<string, AiWorkflowApproval>
    const map: Record<string, AiWorkflowApproval> = {}
    for (const approval of workflowApprovals) {
      if (approval.entityType !== workflowEntityType) continue
      const key = String(approval.entityId)
      if (!map[key]) map[key] = approval
    }
    return map
  }, [workflowApprovals, workflowEntityType])
  const needsWarehouse = canWrite && ['orders', 'challans', 'purchase-orders', 'grn'].includes(endpoint)
  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: warehouseApi.list,
    enabled: needsWarehouse,
  })
  const { data: orgSettings } = useQuery({
    queryKey: ['organization', 'settings'],
    queryFn: organizationApi.settings,
    enabled: needsWarehouse,
  })
  const rows = data?.content ?? []
  const showActions =
    endpoint === 'invoices' || endpoint === 'purchase-invoices' || (canWrite && actionEndpoints.has(endpoint))
  const defaultWarehouseId = resolveDefaultWarehouseId(warehouses, orgSettings?.defaultWarehouseId)
  const challanByOrderId = useMemo(() => {
    const map: Record<string, Record<string, unknown>> = {}
    for (const challan of challansForOrders) {
      const orderId = challan.salesOrderId ? String(challan.salesOrderId) : ''
      if (!orderId || map[orderId]) continue
      map[orderId] = challan
    }
    return map
  }, [challansForOrders])

  useEffect(() => {
    if (endpoint !== 'challans' || !focusId) return
    const row = document.getElementById(`doc-row-${focusId}`)
    row?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [endpoint, focusId, rows])
  const customerNameById = useMemo(
    () => Object.fromEntries(customers.map((c) => [c.id, customerLabel(c)])),
    [customers],
  )
  const supplierNameById = useMemo(
    () => Object.fromEntries(suppliers.map((s) => [s.id, supplierLabel(s)])),
    [suppliers],
  )
  const partyLabel = (row: Record<string, unknown>) => {
    const customerId = row.customerId ? String(row.customerId) : ''
    const supplierId = row.supplierId ? String(row.supplierId) : ''
    if (customerId) return customerNameById[customerId] ?? customerId
    if (supplierId) return supplierNameById[supplierId] ?? supplierId
    return '—'
  }

  const requireWarehouse = () => {
    if (!defaultWarehouseId) {
      toast.error('Add a warehouse before converting stock documents')
      return null
    }
    return defaultWarehouseId
  }

  const convertQuotation = async (id: string) => {
    try {
      await salesApi.convertQuotationToOrder(id)
      await queryClient.invalidateQueries({ queryKey: ['quotations'] })
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      toast.success('Quotation converted to sales order')
    } catch (error) {
      if (notifyWorkflowApproval(error)) {
        void queryClient.invalidateQueries({ queryKey: ['ai-workflow-approvals'] })
        return
      }
      toast.error(getApiErrorMessage(error, 'Unable to convert quotation'))
    }
  }

  const convertOrderToChallan = async (id: string) => {
    const existing = challanByOrderId[id]
    if (existing?.id) {
      toast.message('Delivery challan already exists for this order')
      navigate(`/sales/challans?focus=${String(existing.id)}`)
      return
    }
    const warehouseId = requireWarehouse()
    if (!warehouseId) return
    try {
      const challan = await salesApi.convertOrderToChallan(id, { warehouseId })
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      await queryClient.invalidateQueries({ queryKey: ['challans'] })
      toast.success('Sales order converted to delivery challan')
      if (challan?.id) navigate(`/sales/challans?focus=${String(challan.id)}`)
      else navigate('/sales/challans')
    } catch (error) {
      if (notifyWorkflowApproval(error)) {
        void queryClient.invalidateQueries({ queryKey: ['ai-workflow-approvals'] })
        return
      }
      const message = getApiErrorMessage(error, 'Unable to convert order to challan')
      if (/already exists/i.test(message)) {
        try {
          const challans = await salesApi.listChallans({ size: 200 }).then((p) => p.content)
          const found = challans.find((row) => String(row.salesOrderId) === id)
          if (found?.id) {
            toast.message('Delivery challan already exists for this order')
            navigate(`/sales/challans?focus=${String(found.id)}`)
            return
          }
        } catch {
          // fall through
        }
      }
      toast.error(message)
    }
  }

  const convertOrderToInvoice = async (id: string) => {
    const warehouseId = requireWarehouse()
    if (!warehouseId) return
    try {
      const invoice = await salesApi.convertOrderToInvoice(id, { warehouseId })
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      await queryClient.invalidateQueries({ queryKey: ['invoices'] })
      toast.success('Sales order converted to invoice')
      if (invoice?.id) navigate(`/sales/invoices/${String(invoice.id)}`)
    } catch (error) {
      if (notifyWorkflowApproval(error)) {
        void queryClient.invalidateQueries({ queryKey: ['ai-workflow-approvals'] })
        return
      }
      toast.error(getApiErrorMessage(error, 'Unable to convert order to invoice'))
    }
  }

  const convertChallanToInvoice = async (id: string) => {
    try {
      const invoice = await salesApi.convertChallanToInvoice(id)
      await queryClient.invalidateQueries({ queryKey: ['challans'] })
      await queryClient.invalidateQueries({ queryKey: ['invoices'] })
      toast.success('Challan converted to invoice')
      if (invoice?.id) navigate(`/sales/invoices/${String(invoice.id)}`)
    } catch (error) {
      if (notifyWorkflowApproval(error)) return
      toast.error(getApiErrorMessage(error, 'Unable to convert challan to invoice'))
    }
  }

  const confirmPurchaseOrder = async (id: string) => {
    try {
      await purchaseApi.confirmOrder(id)
      await queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
      toast.success('Purchase order confirmed')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to confirm purchase order'))
    }
  }

  const createGrnFromOrder = async (id: string) => {
    const warehouseId = requireWarehouse()
    if (!warehouseId) return
    try {
      const order = await purchaseApi.getOrder(id)
      const receiptDate =
        (order?.expectedDeliveryDate ? String(order.expectedDeliveryDate).slice(0, 10) : '') || todayIso()
      const grn = await purchaseApi.createGrnFromOrder(id, {
        warehouseId,
        receiptDate,
      })
      await queryClient.invalidateQueries({ queryKey: ['grn'] })
      await queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
      if (grn?.id) navigate(`/purchases/grn/${String(grn.id)}`)
      toast.success('Goods receipt created from purchase order')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to create goods receipt'))
    }
  }

  const createPurchaseInvoiceFromOrder = async (id: string) => {
    try {
      const invoice = await purchaseApi.createInvoiceFromOrder(id, {
        invoiceDate: todayIso(),
      })
      await queryClient.invalidateQueries({ queryKey: ['purchase-invoices'] })
      await queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
      toast.success('Purchase invoice created from order')
      if (invoice?.id) navigate(`/purchases/invoices/${String(invoice.id)}`)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to create purchase invoice'))
    }
  }

  const confirmGrn = async (id: string) => {
    try {
      await purchaseApi.confirmGrn(id)
      await queryClient.invalidateQueries({ queryKey: ['grn'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success('Goods receipt confirmed')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to confirm goods receipt'))
    }
  }

  const confirmSalesReturn = async (id: string) => {
    try {
      await salesApi.confirmReturn(id)
      await queryClient.invalidateQueries({ queryKey: ['returns'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success('Sales return confirmed')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to confirm sales return'))
    }
  }

  const confirmPurchaseReturn = async (id: string) => {
    try {
      await purchaseApi.confirmReturn(id)
      await queryClient.invalidateQueries({ queryKey: ['purchase-returns'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success('Purchase return confirmed')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to confirm purchase return'))
    }
  }

  const createPurchaseInvoiceFromGrn = async (id: string) => {
    try {
      const invoice = await purchaseApi.createInvoiceFromGrn(id, {
        invoiceDate: new Date().toISOString().slice(0, 10),
      })
      await queryClient.invalidateQueries({ queryKey: ['purchase-invoices'] })
      await queryClient.invalidateQueries({ queryKey: ['grn'] })
      toast.success('Purchase invoice created from GRN')
      if (invoice?.id) navigate(`/purchases/invoices/${String(invoice.id)}`)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to create purchase invoice from GRN'))
    }
  }

  const cancelInvoice = async (id: string) => {
    try {
      await salesApi.cancelInvoice(id)
      await queryClient.invalidateQueries({ queryKey: ['invoices'] })
      toast.success('Invoice cancelled')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to cancel invoice'))
    }
  }

  const confirmInvoice = async (id: string) => {
    try {
      await salesApi.confirmInvoice(id)
      await queryClient.invalidateQueries({ queryKey: ['invoices'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success('Invoice confirmed')
    } catch (error) {
      if (notifyWorkflowApproval(error)) return
      toast.error(getApiErrorMessage(error, 'Unable to confirm invoice'))
    }
  }

  const confirmPurchaseInvoice = async (id: string) => {
    try {
      await purchaseApi.confirmInvoice(id)
      await queryClient.invalidateQueries({ queryKey: ['purchase-invoices'] })
      toast.success('Purchase invoice confirmed')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to confirm purchase invoice'))
    }
  }

  const downloadPdf = async (id: string) => {
    try {
      const blob = await salesApi.downloadInvoicePdf(id)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `invoice-${id}.pdf`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to download PDF'))
    }
  }

  return (
    <ListPageShell
      header={
        <PageHeader
          title={title}
          subtitle={`Create and track ${title.toLowerCase()}.`}
          actions={
            showCreate && createPath ? (
              <Button asChild>
                <Link to={createPath}>
                  <Plus className="size-4" />
                  {createLabel}
                </Link>
              </Button>
            ) : null
          }
        />
      }
    >
      <ListTablePanel
        footer={
          <PaginationControls
            page={page}
            size={size}
            totalElements={data?.totalElements ?? 0}
            totalPages={data?.totalPages ?? 0}
            busy={isFetching}
            onPageChange={setPage}
            onSizeChange={(next) => {
              setSize(next)
              setPage(0)
            }}
          />
        }
      >
        {unavailable ? (
          <ListPanelMessage>
            <EmptyState
              title="Not available yet"
              description="This list endpoint is not yet exposed by the backend API."
            />
          </ListPanelMessage>
        ) : isLoading ? (
          <ListPanelMessage>
            <EmptyState title="Loading…" />
          </ListPanelMessage>
        ) : (
          <Table fill stickyHeader>
            <thead>
              <tr className="border-b">
                <th className="p-3 text-xs text-slate-500">NUMBER</th>
                <th className="p-3 text-xs text-slate-500">PARTY</th>
                <th className="p-3 text-xs text-slate-500">DATE</th>
                <th className="p-3 text-xs text-slate-500">TOTAL</th>
                <th className="p-3 text-xs text-slate-500">STATUS</th>
                {showActions && <th className="p-3 text-xs text-slate-500">ACTIONS</th>}
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((row) => {
                  const status = String(row.status ?? row.paymentType ?? 'DRAFT')
                  const cancelled = status === 'CANCELLED'
                  const approval = approvalByEntityId[String(row.id)]
                  const approvalPending = approval?.status === 'PENDING'
                  const approvalRejected = approval?.status === 'REJECTED'
                  const displayStatus = approvalPending ? 'IN APPROVAL' : approvalRejected ? 'REJECTED' : status
                  const statusVariant = approvalPending
                    ? 'warning'
                    : approvalRejected || cancelled
                      ? 'danger'
                      : 'default'
                  const convertLocked = cancelled || approvalPending || approvalRejected
                  return (
                    <tr
                      key={String(row.id)}
                      id={`doc-row-${String(row.id)}`}
                      className={`border-b ${focusId === String(row.id) ? 'bg-teal-50' : ''}`}
                    >
                      <td className="p-3">
                        {endpoint === 'quotations' ? (
                          <Link
                            className="font-medium text-teal-700 hover:underline"
                            to={`/sales/quotations/${row.id}`}
                          >
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'orders' ? (
                          <Link className="font-medium text-teal-700 hover:underline" to={`/sales/orders/${row.id}`}>
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'challans' ? (
                          <Link className="font-medium text-teal-700 hover:underline" to={`/sales/challans/${row.id}`}>
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'invoices' ? (
                          <Link className="font-medium text-teal-700 hover:underline" to={`/sales/invoices/${row.id}`}>
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'purchase-invoices' ? (
                          <Link
                            className="font-medium text-teal-700 hover:underline"
                            to={`/purchases/invoices/${row.id}`}
                          >
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'purchase-orders' ? (
                          <Link
                            className="font-medium text-teal-700 hover:underline"
                            to={`/purchases/orders/${row.id}`}
                          >
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'grn' ? (
                          <Link className="font-medium text-teal-700 hover:underline" to={`/purchases/grn/${row.id}`}>
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'received' ? (
                          <Link
                            className="font-medium text-teal-700 hover:underline"
                            to={`/payments/received/${row.id}`}
                          >
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'suppliers-payments' ? (
                          <Link
                            className="font-medium text-teal-700 hover:underline"
                            to={`/payments/suppliers/${row.id}`}
                          >
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'returns' ? (
                          <Link className="font-medium text-teal-700 hover:underline" to={`/sales/returns/${row.id}`}>
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'credit-notes' ? (
                          <Link
                            className="font-medium text-teal-700 hover:underline"
                            to={`/sales/credit-notes/${row.id}`}
                          >
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'purchase-returns' ? (
                          <Link
                            className="font-medium text-teal-700 hover:underline"
                            to={`/purchases/returns/${row.id}`}
                          >
                            {documentNumber(row)}
                          </Link>
                        ) : endpoint === 'debit-notes' ? (
                          <Link
                            className="font-medium text-teal-700 hover:underline"
                            to={`/purchases/debit-notes/${row.id}`}
                          >
                            {documentNumber(row)}
                          </Link>
                        ) : (
                          documentNumber(row)
                        )}
                      </td>
                      <td className="p-3">{partyLabel(row)}</td>
                      <td className="p-3">{documentDate(row)}</td>
                      <td className="p-3">{currency(Number(row.grandTotal ?? row.amount ?? 0))}</td>
                      <td className="p-3">
                        <Badge variant={statusVariant}>{displayStatus}</Badge>
                      </td>
                      {endpoint === 'quotations' && canWrite && (
                        <td className="p-3">
                          {approvalPending ? (
                            <div className="space-y-1">
                              <p className="text-xs text-amber-800">Awaiting approval</p>
                              <Link className="text-xs font-medium text-teal-700 hover:underline" to="/ai/workflows">
                                Open workflows
                              </Link>
                            </div>
                          ) : approvalRejected ? (
                            <div className="space-y-1">
                              <p className="text-xs text-rose-800">Rejected — review comments</p>
                              <Link
                                className="text-xs font-medium text-teal-700 hover:underline"
                                to={`/sales/quotations/${row.id}`}
                              >
                                Open quotation
                              </Link>
                            </div>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={status === 'CONVERTED' || convertLocked}
                              onClick={() => convertQuotation(String(row.id))}
                            >
                              Convert to order
                            </Button>
                          )}
                        </td>
                      )}
                      {endpoint === 'orders' && canWrite && (
                        <td className="p-3">
                          {approvalPending ? (
                            <div className="space-y-1">
                              <p className="text-xs font-medium text-amber-900">In approval</p>
                              <p className="text-[11px] text-slate-500">Convert actions are locked</p>
                              <Link
                                className="text-xs font-medium text-teal-700 hover:underline"
                                to={`/sales/orders/${row.id}`}
                              >
                                View order
                              </Link>
                            </div>
                          ) : approvalRejected ? (
                            <div className="space-y-1">
                              <p className="text-xs font-medium text-rose-900">Rejected</p>
                              <p className="text-[11px] text-slate-500">Review comments, then retry</p>
                              <Link
                                className="text-xs font-medium text-teal-700 hover:underline"
                                to={`/sales/orders/${row.id}`}
                              >
                                Open order
                              </Link>
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {challanByOrderId[String(row.id)]?.id ? (
                                <Link
                                  className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  to={`/sales/challans?focus=${String(challanByOrderId[String(row.id)].id)}`}
                                >
                                  View challan
                                </Link>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={convertLocked}
                                  onClick={() => convertOrderToChallan(String(row.id))}
                                >
                                  To challan
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={convertLocked}
                                onClick={() => convertOrderToInvoice(String(row.id))}
                              >
                                To invoice
                              </Button>
                            </div>
                          )}
                        </td>
                      )}
                      {endpoint === 'challans' && canWrite && (
                        <td className="p-3">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={cancelled}
                            onClick={() => convertChallanToInvoice(String(row.id))}
                          >
                            To invoice
                          </Button>
                        </td>
                      )}
                      {endpoint === 'purchase-orders' && canWrite && (
                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            {status === 'DRAFT' && (
                              <>
                                <Link
                                  className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  to={`/purchases/orders/${row.id}/edit`}
                                >
                                  Edit
                                </Link>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => confirmPurchaseOrder(String(row.id))}
                                >
                                  Confirm
                                </Button>
                              </>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={cancelled || status !== 'CONFIRMED'}
                              onClick={() => createGrnFromOrder(String(row.id))}
                            >
                              Create GRN
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={cancelled || status !== 'CONFIRMED'}
                              onClick={() => createPurchaseInvoiceFromOrder(String(row.id))}
                            >
                              Create invoice
                            </Button>
                          </div>
                        </td>
                      )}
                      {endpoint === 'grn' && canWrite && (
                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            {status !== 'CONFIRMED' && !cancelled && (
                              <Button variant="outline" size="sm" onClick={() => confirmGrn(String(row.id))}>
                                Confirm
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={cancelled}
                              onClick={() => createPurchaseInvoiceFromGrn(String(row.id))}
                            >
                              Create invoice
                            </Button>
                          </div>
                        </td>
                      )}
                      {endpoint === 'purchase-invoices' && (
                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            <Link
                              className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              to={`/purchases/invoices/${row.id}`}
                            >
                              View
                            </Link>
                            {canWrite && status === 'DRAFT' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => confirmPurchaseInvoice(String(row.id))}
                              >
                                Confirm
                              </Button>
                            )}
                          </div>
                        </td>
                      )}
                      {endpoint === 'invoices' && (
                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            {canWrite && status === 'DRAFT' && (
                              <>
                                <Link
                                  className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  to={`/sales/invoices/${row.id}/edit`}
                                >
                                  Edit
                                </Link>
                                <Button variant="outline" size="sm" onClick={() => confirmInvoice(String(row.id))}>
                                  Confirm
                                </Button>
                              </>
                            )}
                            <Button variant="outline" size="sm" onClick={() => downloadPdf(String(row.id))}>
                              <Download className="size-3.5" />
                              PDF
                            </Button>
                            {canWrite && !cancelled && status !== 'PAID' && status !== 'PARTIALLY_PAID' && (
                              <Button variant="outline" size="sm" onClick={() => cancelInvoice(String(row.id))}>
                                Cancel
                              </Button>
                            )}
                          </div>
                        </td>
                      )}
                      {endpoint === 'returns' && (
                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            <Link
                              className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              to={`/sales/returns/${row.id}`}
                            >
                              View
                            </Link>
                            {canWrite && status === 'DRAFT' && (
                              <Button variant="outline" size="sm" onClick={() => confirmSalesReturn(String(row.id))}>
                                Confirm
                              </Button>
                            )}
                            {canWrite && status === 'CONFIRMED' && (
                              <Link
                                className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                to={`/sales/credit-notes/new?returnId=${row.id}&invoiceId=${row.salesInvoiceId ?? ''}&customerId=${row.customerId ?? ''}&amount=${row.grandTotal ?? 0}`}
                              >
                                Credit note
                              </Link>
                            )}
                          </div>
                        </td>
                      )}
                      {endpoint === 'credit-notes' && (
                        <td className="p-3">
                          <Link
                            className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            to={`/sales/credit-notes/${row.id}`}
                          >
                            View
                          </Link>
                        </td>
                      )}
                      {endpoint === 'purchase-returns' && (
                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            <Link
                              className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              to={`/purchases/returns/${row.id}`}
                            >
                              View
                            </Link>
                            {canWrite && status === 'DRAFT' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => confirmPurchaseReturn(String(row.id))}
                              >
                                Confirm
                              </Button>
                            )}
                            {canWrite && status === 'CONFIRMED' && (
                              <Link
                                className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                to={`/purchases/debit-notes/new?returnId=${row.id}&invoiceId=${row.purchaseInvoiceId ?? ''}&supplierId=${row.supplierId ?? ''}&amount=${row.grandTotal ?? 0}`}
                              >
                                Debit note
                              </Link>
                            )}
                          </div>
                        </td>
                      )}
                      {endpoint === 'debit-notes' && (
                        <td className="p-3">
                          <Link
                            className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            to={`/purchases/debit-notes/${row.id}`}
                          >
                            View
                          </Link>
                        </td>
                      )}
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={showActions ? 6 : 5} className="py-16 text-center text-sm text-slate-500">
                    {showCreate && createPath ? (
                      <span>
                        No {title.toLowerCase()} found.{' '}
                        <Link className="font-medium text-teal-700 hover:underline" to={createPath}>
                          Create one
                        </Link>
                      </span>
                    ) : (
                      `No ${title.toLowerCase()} found.`
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
        )}
      </ListTablePanel>
    </ListPageShell>
  )
}

type TaxType = 'GST' | 'IGST' | 'OTHER'
type SplitStrategy = 'PLACE_OF_SUPPLY' | 'NO_SPLIT_IGST' | 'NO_SPLIT_OTHER' | 'CUSTOM_PERCENT'
type Line = {
  id: number
  productId: string
  description?: string
  quantity: number
  rate: number
  discountPercent: number
  taxRate: number
  taxType: TaxType
  splitStrategy: SplitStrategy
  cgstSharePercent: number
  sgstSharePercent: number
}

const defaultLine = (): Omit<Line, 'id'> => ({
  productId: '',
  quantity: 1,
  rate: 0,
  discountPercent: 0,
  taxRate: 18,
  taxType: 'GST',
  splitStrategy: 'PLACE_OF_SUPPLY',
  cgstSharePercent: 50,
  sgstSharePercent: 50,
})

function lineGross(line: Pick<Line, 'quantity' | 'rate'>) {
  return line.quantity * line.rate
}

function lineDiscount(line: Pick<Line, 'quantity' | 'rate' | 'discountPercent'>) {
  return (lineGross(line) * (line.discountPercent || 0)) / 100
}

function useLineItems(
  defaultRateKey: 'sellingPrice' | 'purchasePrice' = 'sellingPrice',
  supplierId?: string,
  taxContext?: { placeOfSupply?: string; taxInclusive?: boolean },
) {
  const [lines, setLines] = useState<Line[]>([{ id: 1, ...defaultLine() }])
  const { data: allProducts = [], isLoading: loadingProducts } = useQuery({
    queryKey: ['products', 'document-lines'],
    queryFn: () => productApi.listAll({ active: true, size: 100 }),
    enabled: defaultRateKey !== 'purchasePrice',
  })
  const { data: catalog = [], isLoading: loadingCatalog } = useQuery({
    queryKey: ['supplier-catalog', 'active', supplierId],
    queryFn: () => supplierCatalogApi.listActiveBySupplier(supplierId!),
    enabled: defaultRateKey === 'purchasePrice' && !!supplierId,
  })
  const products =
    defaultRateKey === 'purchasePrice'
      ? catalog.map((item) => ({
          id: item.productId,
          name: item.productName,
          itemType: item.itemType || 'PRODUCT',
          unitName: null,
          taxRateId: item.taxRateId ?? null,
          taxType: null,
          sellingPrice: 0,
          purchasePrice: Number(item.purchasePrice),
        }))
      : allProducts
  const { data: taxRates = [] } = useQuery({
    queryKey: ['tax-rates'],
    queryFn: taxRateApi.list,
  })
  const update = (id: number, key: keyof Line, value: string | number) =>
    setLines((current) => current.map((line) => (line.id === id ? { ...line, [key]: value } : line)))
  const patch = (id: number, values: Partial<Line>) =>
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...values } : line)))
  const addLine = () => setLines((current) => [...current, { id: Date.now(), ...defaultLine() }])
  const removeLine = (id: number) => setLines((current) => current.filter((item) => item.id !== id))
  const selectProduct = (lineId: number, productId: string) => {
    const product = products.find((item) => item.id === productId)
    const tax = product?.taxRateId ? taxRates.find((item) => item.id === product.taxRateId) : undefined
    setLines((current) =>
      current.map((line) => {
        if (line.id !== lineId) return line
        const taxType = (tax?.taxType ?? (product?.taxType as TaxType | undefined) ?? 'GST') as TaxType
        const splitStrategy = (tax?.splitStrategy ??
          (taxType === 'IGST'
            ? 'NO_SPLIT_IGST'
            : taxType === 'OTHER'
              ? 'NO_SPLIT_OTHER'
              : 'PLACE_OF_SUPPLY')) as SplitStrategy
        const isService = product?.itemType === 'SERVICE'
        return {
          ...line,
          productId,
          description: product?.name ?? line.description,
          quantity: isService ? 1 : line.quantity,
          rate: product ? Number(product[defaultRateKey] ?? 0) : line.rate,
          taxRate: tax ? Number(tax.rate) : line.taxRate,
          taxType,
          splitStrategy,
          cgstSharePercent: Number(tax?.cgstSharePercent ?? (splitStrategy.startsWith('NO_SPLIT') ? 0 : 50)),
          sgstSharePercent: Number(tax?.sgstSharePercent ?? (splitStrategy.startsWith('NO_SPLIT') ? 0 : 50)),
        }
      }),
    )
  }
  const { data: org } = useQuery({ queryKey: ['organization', 'current'], queryFn: organizationApi.current })
  const orgState = org?.stateCode?.trim() || '00'
  const placeOfSupply = taxContext?.placeOfSupply?.trim() || orgState
  const taxLines = useDocumentTaxLines(lines, orgState, placeOfSupply, taxContext?.taxInclusive ?? false)
  const validLines = () => lines.filter((line) => line.productId)
  const subtotal = taxLines.documentTotals.subtotal
  const discountTotal = taxLines.documentTotals.discount
  const tax = taxLines.documentTotals.tax
  const replaceLines = (next: Omit<Line, 'id'>[]) => {
    setLines(
      next.length
        ? next.map((line, index) => ({ id: Date.now() + index, ...defaultLine(), ...line }))
        : [{ id: 1, ...defaultLine() }],
    )
  }
  return {
    lines,
    products,
    update,
    patch,
    addLine,
    removeLine,
    selectProduct,
    replaceLines,
    validLines,
    subtotal,
    discountTotal,
    tax,
    lineAmountFor: (line: Line) => taxLines.lineAmount(line.id),
    isLoadingProducts: loadingProducts || loadingCatalog,
  }
}

function LineItemsEditor({
  lines,
  products,
  onSelectProduct,
  onUpdate,
  onPatch,
  onRemove,
  onAdd,
  disabled = false,
  emptyMessage,
  lineAmountFor,
}: {
  lines: Line[]
  products: { id: string; name: string; itemType?: string; unitName?: string | null }[]
  onSelectProduct: (lineId: number, productId: string) => void
  onUpdate: (id: number, key: keyof Line, value: string | number) => void
  onPatch: (id: number, values: Partial<Line>) => void
  onRemove: (id: number) => void
  onAdd: () => void
  disabled?: boolean
  emptyMessage?: string
  lineAmountFor?: (line: Line) => number
}) {
  return (
    <Card>
      <CardHeader>
        <h2 className="font-semibold text-slate-900">Line items</h2>
        <Button variant="outline" size="sm" onClick={onAdd} disabled={disabled}>
          <Plus className="size-4" />
          Add item
        </Button>
      </CardHeader>
      <CardContent>
        {disabled || (!products.length && emptyMessage) ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            {disabled ? 'Select a supplier before adding items.' : emptyMessage}
          </p>
        ) : (
          <Table>
            <thead>
              <tr className="border-b">
                <th className="p-2 text-xs text-slate-500">ITEM</th>
                <th className="p-2 text-xs text-slate-500">QTY</th>
                <th className="p-2 text-xs text-slate-500">RATE</th>
                <th className="p-2 text-xs text-slate-500">DISC %</th>
                <th className="p-2 text-xs text-slate-500">TAX %</th>
                <th className="p-2 text-xs text-slate-500">TYPE</th>
                <th className="p-2 text-right text-xs text-slate-500">AMOUNT</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const selected = products.find((p) => p.id === line.productId)
                const isService = selected?.itemType === 'SERVICE'
                return (
                  <tr key={line.id} className="border-b">
                    <td className="min-w-[10rem] p-2 sm:min-w-[14rem]">
                      <Select
                        disabled={disabled}
                        value={line.productId}
                        onValueChange={(value) => onSelectProduct(line.id, value)}
                      >
                        <SelectTrigger className="h-auto min-h-10 min-w-0 py-2">
                          {selected ? (
                            <span className="flex min-w-0 flex-col items-start text-left">
                              <span className="truncate font-medium">{selected.name}</span>
                              <span className="text-[11px] font-normal text-slate-500">
                                {isService ? 'Service' : 'Product'}
                                {selected.unitName ? ` · ${selected.unitName}` : ''}
                              </span>
                            </span>
                          ) : (
                            'Select item'
                          )}
                        </SelectTrigger>
                        <SelectContent>
                          {products.map((product) => (
                            <SelectItem key={product.id} value={product.id} textValue={product.name}>
                              <span className="flex flex-col items-start">
                                <span>{product.name}</span>
                                <span className="text-[11px] text-slate-500">
                                  {product.itemType === 'SERVICE' ? 'Service' : 'Product'}
                                  {product.unitName ? ` · ${product.unitName}` : ''}
                                </span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="p-2">
                      <NumberInput
                        className="w-20"
                        allowDecimal
                        value={line.quantity}
                        onValueChange={(value) => onUpdate(line.id, 'quantity', Math.max(0.001, value))}
                      />
                    </td>
                    <td className="p-2">
                      <NumberInput
                        className="w-24"
                        value={line.rate}
                        onValueChange={(value) => onUpdate(line.id, 'rate', value)}
                      />
                    </td>
                    <td className="p-2">
                      <NumberInput
                        className="w-16"
                        value={line.discountPercent}
                        onValueChange={(value) =>
                          onUpdate(line.id, 'discountPercent', Math.min(100, Math.max(0, value)))
                        }
                      />
                    </td>
                    <td className="p-2">
                      <NumberInput
                        className="w-16"
                        value={line.taxRate}
                        onValueChange={(value) => onUpdate(line.id, 'taxRate', value)}
                      />
                    </td>
                    <td className="p-2">
                      <Select
                        value={line.taxType}
                        onValueChange={(value) => {
                          const taxType = value as TaxType
                          if (taxType === 'IGST') {
                            onPatch(line.id, {
                              taxType,
                              splitStrategy: 'NO_SPLIT_IGST',
                              cgstSharePercent: 0,
                              sgstSharePercent: 0,
                            })
                          } else if (taxType === 'OTHER') {
                            onPatch(line.id, {
                              taxType,
                              splitStrategy: 'NO_SPLIT_OTHER',
                              cgstSharePercent: 0,
                              sgstSharePercent: 0,
                            })
                          } else {
                            onPatch(line.id, {
                              taxType,
                              splitStrategy: 'PLACE_OF_SUPPLY',
                              cgstSharePercent: 50,
                              sgstSharePercent: 50,
                            })
                          }
                        }}
                      >
                        <SelectTrigger className="w-[5.5rem]">{line.taxType}</SelectTrigger>
                        <SelectContent>
                          <SelectItem value="GST">GST</SelectItem>
                          <SelectItem value="IGST">IGST</SelectItem>
                          <SelectItem value="OTHER">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="p-2 text-right text-sm font-medium">
                      <div>{currency(lineAmountFor ? lineAmountFor(line) : 0)}</div>
                      {line.discountPercent > 0 && (
                        <div className="text-xs font-normal text-slate-500">−{currency(lineDiscount(line))} disc</div>
                      )}
                    </td>
                    <td className="p-2">
                      <Button variant="ghost" size="icon" onClick={() => onRemove(line.id)}>
                        <Trash2 className="size-4 text-rose-500" />
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

const invoiceSchema = z.object({
  customerId: z.string().uuid('Select a customer'),
  invoiceDate: z.string().min(1),
  dueDate: z.string().optional(),
  templateId: z.string().optional(),
  notes: z.string().optional(),
  termsAndConditions: z.string().optional(),
})

export function CreateInvoicePage() {
  const { id: editId } = useParams()
  const isEdit = Boolean(editId)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [savedInvoiceId, setSavedInvoiceId] = useState<string | null>(editId ?? null)
  const [shippingCharges, setShippingCharges] = useState(0)
  const [invoiceStatus, setInvoiceStatus] = useState('DRAFT')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [dueDateTouched, setDueDateTouched] = useState(false)
  const {
    lines,
    products,
    update,
    patch,
    addLine,
    removeLine,
    selectProduct,
    replaceLines,
    validLines,
    subtotal,
    discountTotal,
    tax,
    lineAmountFor,
  } = useLineItems()
  const form = useForm({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      customerId: '',
      invoiceDate: new Date().toISOString().slice(0, 10),
      dueDate: defaultDueDate(new Date().toISOString().slice(0, 10)),
      templateId: '',
      notes: '',
      termsAndConditions: '',
    },
  })
  const { data: customers = [] } = useQuery({
    queryKey: ['customers', 'invoice'],
    queryFn: () => customerApi.listAll({ size: 100 }),
  })
  const { data: invoiceTemplates = [] } = useQuery({
    queryKey: ['templates', 'SALES_INVOICE'],
    queryFn: () => templateApi.list({ documentType: 'SALES_INVOICE' }),
  })
  const { data: existingInvoice, isLoading: loadingInvoice } = useQuery({
    queryKey: ['sales-invoice', editId],
    queryFn: () => salesApi.getInvoice(editId!),
    enabled: isEdit && !!editId,
  })
  const customerId = form.watch('customerId')
  const invoiceDate = form.watch('invoiceDate')
  const selectedCustomer = customers.find((c) => c.id === customerId)
  const defaultTemplateId = invoiceTemplates.find((t) => t.isDefault)?.id ?? invoiceTemplates[0]?.id ?? ''

  useEffect(() => {
    if (!existingInvoice) return
    setSavedInvoiceId(existingInvoice.id)
    setInvoiceStatus(existingInvoice.status)
    setInvoiceNumber(existingInvoice.invoiceNumber ?? '')
    setDueDateTouched(Boolean(existingInvoice.dueDate))
    const invoiceDateValue = existingInvoice.invoiceDate?.slice(0, 10) || new Date().toISOString().slice(0, 10)
    form.reset({
      customerId: existingInvoice.customerId,
      invoiceDate: invoiceDateValue,
      dueDate: existingInvoice.dueDate?.slice(0, 10) || defaultDueDate(invoiceDateValue),
      templateId: existingInvoice.templateId ?? defaultTemplateId,
      notes: existingInvoice.notes ?? '',
      termsAndConditions: existingInvoice.termsAndConditions ?? '',
    })
    setShippingCharges(Number(existingInvoice.shippingCharges ?? 0))
    const items = existingInvoice.items ?? []
    replaceLines(
      items.map((item) => {
        const taxType = (item.taxType ?? 'GST') as TaxType
        const splitStrategy = (item.splitStrategy ??
          (taxType === 'IGST'
            ? 'NO_SPLIT_IGST'
            : taxType === 'OTHER'
              ? 'NO_SPLIT_OTHER'
              : 'PLACE_OF_SUPPLY')) as SplitStrategy
        return {
          productId: item.productId,
          quantity: Number(item.quantity ?? 1),
          rate: Number(item.rate ?? 0),
          discountPercent: Number(item.discountPercent ?? 0),
          taxRate: Number(item.taxRate ?? 18),
          taxType,
          splitStrategy,
          cgstSharePercent: Number(item.cgstSharePercent ?? (splitStrategy.startsWith('NO_SPLIT') ? 0 : 50)),
          sgstSharePercent: Number(item.sgstSharePercent ?? (splitStrategy.startsWith('NO_SPLIT') ? 0 : 50)),
        }
      }),
    )
    // replaceLines is stable enough for initial hydrate; avoid depending on it each render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingInvoice, form, defaultTemplateId])

  useEffect(() => {
    if (isEdit || form.getValues('templateId') || !defaultTemplateId) return
    form.setValue('templateId', defaultTemplateId)
  }, [defaultTemplateId, form, isEdit])

  useEffect(() => {
    if (dueDateTouched || !invoiceDate) return
    form.setValue('dueDate', defaultDueDate(invoiceDate, selectedCustomer?.paymentTerms))
  }, [customerId, invoiceDate, selectedCustomer?.paymentTerms, dueDateTouched, form])

  const isDraft = invoiceStatus === 'DRAFT'
  const total = Math.round(subtotal - discountTotal + tax + shippingCharges)

  const applyTemplateDefaults = (templateId: string) => {
    form.setValue('templateId', templateId)
    const selected = invoiceTemplates.find((t) => t.id === templateId)
    if (!selected) return
    try {
      const config =
        typeof selected.configJson === 'string'
          ? (JSON.parse(selected.configJson) as { footer?: { defaultTerms?: string; note?: string } })
          : selected.configJson
      const terms = config?.footer?.defaultTerms || config?.footer?.note || ''
      if (terms && !form.getValues('termsAndConditions')?.trim()) {
        form.setValue('termsAndConditions', terms)
      }
    } catch {
      // ignore malformed template config
    }
  }

  const save = (confirm = false) =>
    form.handleSubmit(async (values) => {
      try {
        if (!isDraft) throw new Error('Only draft invoices can be edited')
        const items = validLines()
        if (!items.length) throw new Error('Add at least one line item')
        const payload = {
          customerId: values.customerId,
          invoiceDate: values.invoiceDate,
          dueDate: values.dueDate || undefined,
          templateId: values.templateId || undefined,
          notes: values.notes,
          termsAndConditions: values.termsAndConditions || undefined,
          shippingCharges,
          items: items.map(
            ({
              productId,
              description,
              quantity,
              rate,
              discountPercent,
              taxRate,
              taxType,
              splitStrategy,
              cgstSharePercent,
              sgstSharePercent,
            }) => ({
              productId,
              description,
              quantity,
              rate,
              discountPercent,
              taxRate,
              taxType,
              splitStrategy,
              cgstSharePercent,
              sgstSharePercent,
            }),
          ),
        }
        const invoice = savedInvoiceId
          ? await salesApi.updateInvoice(savedInvoiceId, payload)
          : await salesApi.createInvoice(payload)
        setSavedInvoiceId(invoice.id)
        setInvoiceNumber(invoice.invoiceNumber ?? '')
        setInvoiceStatus(invoice.status)
        if (confirm) {
          const confirmed = await salesApi.confirmInvoice(invoice.id)
          setInvoiceStatus(confirmed.status)
          await queryClient.invalidateQueries({ queryKey: ['inventory'] })
        }
        await queryClient.invalidateQueries({ queryKey: ['invoices'] })
        await queryClient.invalidateQueries({ queryKey: ['sales-invoice', invoice.id] })
        toast.success(confirm ? 'Invoice confirmed' : 'Invoice saved as draft')
        if (confirm) navigate('/sales/invoices')
      } catch (error) {
        if (notifyWorkflowApproval(error)) return
        toast.error(getApiErrorMessage(error, 'Unable to save invoice'))
      }
    })

  const cancelInvoice = async () => {
    if (!savedInvoiceId) {
      navigate('/sales/invoices')
      return
    }
    try {
      await salesApi.cancelInvoice(savedInvoiceId)
      await queryClient.invalidateQueries({ queryKey: ['invoices'] })
      toast.success('Invoice cancelled')
      navigate('/sales/invoices')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to cancel invoice'))
    }
  }

  const downloadPdf = async () => {
    if (!savedInvoiceId) {
      toast.error('Save the invoice before downloading PDF')
      return
    }
    try {
      const blob = await salesApi.downloadInvoicePdf(savedInvoiceId)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `invoice-${savedInvoiceId}.pdf`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to download PDF'))
    }
  }

  if (isEdit && loadingInvoice) {
    return <p className="py-16 text-center text-sm text-slate-500">Loading invoice…</p>
  }

  if (isEdit && existingInvoice && existingInvoice.status !== 'DRAFT') {
    return (
      <Card>
        <CardContent className="space-y-4 py-10 text-center">
          <p className="text-sm text-slate-600">
            Invoice {existingInvoice.invoiceNumber} is {existingInvoice.status} and can no longer be edited.
          </p>
          <div className="flex justify-center gap-2">
            <Button variant="outline" onClick={() => navigate(`/sales/invoices/${existingInvoice.id}`)}>
              View invoice
            </Button>
            <Button onClick={() => navigate('/sales/invoices')}>Back to list</Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h1 className="page-title">{isEdit ? `Edit sales invoice` : 'Create sales invoice'}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {invoiceNumber
              ? `${invoiceNumber} · ${invoiceStatus}`
              : 'Stocked products use the organization default warehouse on confirm; services are not stocked.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => navigate('/sales/invoices')}>
            Back
          </Button>
          <Button variant="outline" onClick={downloadPdf} disabled={!savedInvoiceId}>
            <Download className="size-4" />
            Download PDF
          </Button>
          <Button variant="outline" onClick={cancelInvoice} disabled={!isDraft && !!savedInvoiceId}>
            Cancel invoice
          </Button>
          <Button variant="outline" onClick={() => save(false)()} disabled={!isDraft}>
            Save draft
          </Button>
          <Button onClick={() => save(true)()} disabled={!isDraft}>
            Confirm invoice
          </Button>
        </div>
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Customer</Label>
                <Select value={form.watch('customerId')} onValueChange={(value) => form.setValue('customerId', value)}>
                  <SelectTrigger className="h-auto min-h-10 py-2">
                    {(() => {
                      const selected = customers.find((c) => c.id === form.watch('customerId'))
                      return selected ? <PartySelectLabel party={selected} /> : 'Select customer'
                    })()}
                  </SelectTrigger>
                  <SelectContent>
                    {customers.map((customer) => (
                      <SelectItem key={customer.id} value={customer.id} textValue={customerLabel(customer)}>
                        <PartySelectLabel party={customer} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Invoice date</Label>
                <Input type="date" {...form.register('invoiceDate')} />
              </div>
              <div className="space-y-1.5">
                <Label>Due date</Label>
                <Input
                  type="date"
                  {...form.register('dueDate', {
                    onChange: () => setDueDateTouched(true),
                  })}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Invoice template</Label>
                <Select
                  value={form.watch('templateId') || '__none__'}
                  onValueChange={(value) => applyTemplateDefaults(value === '__none__' ? '' : value)}
                >
                  <SelectTrigger>
                    {invoiceTemplates.find((t) => t.id === form.watch('templateId'))?.templateName ??
                      'Organization default'}
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Organization default</SelectItem>
                    {invoiceTemplates.map((template) => (
                      <SelectItem key={template.id} value={template.id}>
                        {template.templateName}
                        {template.isDefault ? ' (default)' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-slate-500">PDF uses this fixed layout. Manage designs under Templates.</p>
              </div>
              <p className="text-xs font-normal text-slate-500 sm:col-span-2">
                Due date defaults to customer payment terms (or 30 days). Stocked products deduct from the organization
                default warehouse when confirmed; services never touch inventory.
              </p>
            </CardContent>
          </Card>
          <LineItemsEditor
            lines={lines}
            products={products}
            onSelectProduct={selectProduct}
            onUpdate={update}
            onPatch={patch}
            onRemove={removeLine}
            onAdd={addLine}
            lineAmountFor={lineAmountFor}
          />
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <h2 className="font-semibold text-slate-900">Totals</h2>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <b>{currency(subtotal)}</b>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <b>−{currency(discountTotal)}</b>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>Shipping charges</span>
                <NumberInput className="w-28 text-right" value={shippingCharges} onValueChange={setShippingCharges} />
              </div>
              <div className="flex justify-between">
                <span>Tax</span>
                <b>{currency(tax)}</b>
              </div>
              <div className="flex justify-between border-t pt-3 text-base font-semibold text-slate-900">
                <span>Grand total</span>
                <span>{currency(total)}</span>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-4 p-5">
              <div>
                <Label>Notes</Label>
                <Textarea className="mt-2" {...form.register('notes')} />
              </div>
              <div>
                <Label>Terms &amp; conditions</Label>
                <Textarea className="mt-2" rows={4} {...form.register('termsAndConditions')} />
                <p className="mt-1 text-xs text-slate-500">
                  Shown on the PDF. Leave blank to use the template defaults.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

const quotationSchema = z.object({
  customerId: z.string().uuid('Select a customer'),
  quotationDate: z.string().min(1),
  notes: z.string().optional(),
})

export function CreateQuotationPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const {
    lines,
    products,
    update,
    patch,
    addLine,
    removeLine,
    selectProduct,
    validLines,
    subtotal,
    discountTotal,
    tax,
    lineAmountFor,
  } = useLineItems()
  const form = useForm({
    resolver: zodResolver(quotationSchema),
    defaultValues: { customerId: '', quotationDate: new Date().toISOString().slice(0, 10), notes: '' },
  })
  const { data: customers = [] } = useQuery({
    queryKey: ['customers', 'quotation'],
    queryFn: () => customerApi.listAll({ size: 100 }),
  })

  const save = form.handleSubmit(async (values) => {
    try {
      const items = validLines()
      if (!items.length) throw new Error('Add at least one line item')
      await salesApi.createQuotation({
        customerId: values.customerId,
        quotationDate: values.quotationDate,
        notes: values.notes,
        items: items.map(
          ({
            productId,
            description,
            quantity,
            rate,
            discountPercent,
            taxRate,
            taxType,
            splitStrategy,
            cgstSharePercent,
            sgstSharePercent,
          }) => ({
            productId,
            description,
            quantity,
            rate,
            discountPercent,
            taxRate,
            taxType,
            splitStrategy,
            cgstSharePercent,
            sgstSharePercent,
          }),
        ),
      })
      await queryClient.invalidateQueries({ queryKey: ['quotations'] })
      toast.success('Quotation created')
      navigate('/sales/quotations')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to create quotation'))
    }
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h1 className="page-title">Create quotation</h1>
          <p className="mt-1 text-sm text-slate-500">Prepare a quote for a customer with line items.</p>
        </div>
        <Button onClick={save}>Save quotation</Button>
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Customer</Label>
                <Select value={form.watch('customerId')} onValueChange={(value) => form.setValue('customerId', value)}>
                  <SelectTrigger className="h-auto min-h-10 py-2">
                    {(() => {
                      const selected = customers.find((c) => c.id === form.watch('customerId'))
                      return selected ? <PartySelectLabel party={selected} /> : 'Select customer'
                    })()}
                  </SelectTrigger>
                  <SelectContent>
                    {customers.map((customer) => (
                      <SelectItem key={customer.id} value={customer.id} textValue={customerLabel(customer)}>
                        <PartySelectLabel party={customer} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Quotation date</Label>
                <Input type="date" {...form.register('quotationDate')} />
              </div>
            </CardContent>
          </Card>
          <LineItemsEditor
            lines={lines}
            products={products}
            onSelectProduct={selectProduct}
            onUpdate={update}
            onPatch={patch}
            onRemove={removeLine}
            onAdd={addLine}
            lineAmountFor={lineAmountFor}
          />
        </div>
        <Card>
          <CardHeader>
            <h2 className="font-semibold text-slate-900">Totals</h2>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <b>{currency(subtotal)}</b>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <b>−{currency(discountTotal)}</b>
            </div>
            <div className="flex justify-between">
              <span>Tax</span>
              <b>{currency(tax)}</b>
            </div>
            <div className="flex justify-between border-t pt-3 text-base font-semibold">
              <span>Grand total</span>
              <span>{currency(Math.round(subtotal - discountTotal + tax))}</span>
            </div>
            <div className="pt-2">
              <Label>Notes</Label>
              <Textarea className="mt-2" {...form.register('notes')} />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

const salesOrderSchema = z.object({
  customerId: z.string().uuid('Select a customer'),
  orderDate: z.string().min(1),
  expectedDeliveryDate: z.string().optional(),
  placeOfSupply: z.string().optional(),
  billingAddress: z.string().optional(),
  shippingAddress: z.string().optional(),
  notes: z.string().optional(),
})

export function CreateSalesOrderPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const {
    lines,
    products,
    update,
    patch,
    addLine,
    removeLine,
    selectProduct,
    validLines,
    subtotal,
    discountTotal,
    tax,
    lineAmountFor,
  } = useLineItems()
  const form = useForm({
    resolver: zodResolver(salesOrderSchema),
    defaultValues: {
      customerId: '',
      orderDate: new Date().toISOString().slice(0, 10),
      expectedDeliveryDate: '',
      placeOfSupply: '',
      billingAddress: '',
      shippingAddress: '',
      notes: '',
    },
  })
  const { data: customers = [] } = useQuery({
    queryKey: ['customers', 'sales-order'],
    queryFn: () => customerApi.listAll({ size: 100 }),
  })

  const applyCustomerDefaults = (customerId: string) => {
    form.setValue('customerId', customerId)
    const customer = customers.find((c) => c.id === customerId)
    if (!customer) return
    form.setValue('billingAddress', customer.billingAddress ?? '')
    form.setValue('shippingAddress', customer.shippingAddress || customer.billingAddress || '')
    form.setValue('placeOfSupply', customer.stateCode ?? '')
  }

  const save = form.handleSubmit(async (values) => {
    try {
      const items = validLines()
      if (!items.length) throw new Error('Add at least one line item')
      await salesApi.createOrder({
        customerId: values.customerId,
        orderDate: values.orderDate,
        expectedDeliveryDate: values.expectedDeliveryDate || undefined,
        placeOfSupply: values.placeOfSupply || undefined,
        billingAddress: values.billingAddress || undefined,
        shippingAddress: values.shippingAddress || undefined,
        notes: values.notes,
        items: items.map(
          ({
            productId,
            description,
            quantity,
            rate,
            discountPercent,
            taxRate,
            taxType,
            splitStrategy,
            cgstSharePercent,
            sgstSharePercent,
          }) => ({
            productId,
            description,
            quantity,
            rate,
            discountPercent,
            taxRate,
            taxType,
            splitStrategy,
            cgstSharePercent,
            sgstSharePercent,
          }),
        ),
      })
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      toast.success('Sales order created')
      navigate('/sales/orders')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to create sales order'))
    }
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h1 className="page-title">Create sales order</h1>
          <p className="mt-1 text-sm text-slate-500">Create an order directly, or convert from a quotation.</p>
        </div>
        <Button onClick={save}>Save sales order</Button>
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Customer</Label>
                <Select value={form.watch('customerId')} onValueChange={applyCustomerDefaults}>
                  <SelectTrigger className="h-auto min-h-10 py-2">
                    {(() => {
                      const selected = customers.find((c) => c.id === form.watch('customerId'))
                      return selected ? <PartySelectLabel party={selected} /> : 'Select customer'
                    })()}
                  </SelectTrigger>
                  <SelectContent>
                    {customers.map((customer) => (
                      <SelectItem key={customer.id} value={customer.id} textValue={customerLabel(customer)}>
                        <PartySelectLabel party={customer} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Order date</Label>
                <Input type="date" {...form.register('orderDate')} />
              </div>
              <div className="space-y-1.5">
                <Label>Expected delivery</Label>
                <Input type="date" {...form.register('expectedDeliveryDate')} />
              </div>
              <div className="space-y-1.5">
                <Label>Place of supply</Label>
                <Input placeholder="State code e.g. 27" {...form.register('placeOfSupply')} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Billing address</Label>
                <Input {...form.register('billingAddress')} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Shipping address</Label>
                <Input {...form.register('shippingAddress')} />
              </div>
            </CardContent>
          </Card>
          <LineItemsEditor
            lines={lines}
            products={products}
            onSelectProduct={selectProduct}
            onUpdate={update}
            onPatch={patch}
            onRemove={removeLine}
            onAdd={addLine}
            lineAmountFor={lineAmountFor}
          />
        </div>
        <Card>
          <CardHeader>
            <h2 className="font-semibold text-slate-900">Totals</h2>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <b>{currency(subtotal)}</b>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <b>−{currency(discountTotal)}</b>
            </div>
            <div className="flex justify-between">
              <span>Tax</span>
              <b>{currency(tax)}</b>
            </div>
            <div className="flex justify-between border-t pt-3 text-base font-semibold">
              <span>Grand total</span>
              <span>{currency(Math.round(subtotal - discountTotal + tax))}</span>
            </div>
            <div className="pt-2">
              <Label>Notes</Label>
              <Textarea className="mt-2" {...form.register('notes')} />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

const convertChallanSchema = z.object({
  salesOrderId: z.string().uuid('Select a sales order'),
  warehouseId: z.string().uuid('Select a warehouse'),
})

export function CreateChallanPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const form = useForm({
    resolver: zodResolver(convertChallanSchema),
    defaultValues: { salesOrderId: '', warehouseId: '' },
  })
  const { data: orders = [] } = useQuery({
    queryKey: ['orders', 'all'],
    queryFn: () => salesApi.listOrders({ size: 200 }).then((p) => p.content),
  })
  const { data: challans = [] } = useQuery({
    queryKey: ['challans', 'all'],
    queryFn: () => salesApi.listChallans({ size: 200 }).then((p) => p.content),
  })
  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: warehouseApi.list })
  const { data: orgSettings } = useQuery({
    queryKey: ['organization', 'settings'],
    queryFn: organizationApi.settings,
  })
  const { data: customers = [] } = useQuery({
    queryKey: ['customers', 'party-labels'],
    queryFn: () => customerApi.listAll({ size: 200 }),
  })

  useEffect(() => {
    const defaultId = resolveDefaultWarehouseId(warehouses, orgSettings?.defaultWarehouseId)
    if (defaultId && !form.getValues('warehouseId')) form.setValue('warehouseId', defaultId)
  }, [form, orgSettings?.defaultWarehouseId, warehouses])

  const challanByOrderId = useMemo(() => {
    const map: Record<string, Record<string, unknown>> = {}
    for (const challan of challans) {
      const orderId = challan.salesOrderId ? String(challan.salesOrderId) : ''
      if (!orderId || map[orderId]) continue
      map[orderId] = challan
    }
    return map
  }, [challans])

  const openOrders = orders.filter((row) => String(row.status) !== 'CANCELLED')
  const customerNameById = useMemo(
    () => Object.fromEntries(customers.map((c) => [c.id, customerLabel(c)])),
    [customers],
  )

  const goToExistingChallan = (orderId: string) => {
    const existing = challanByOrderId[orderId]
    if (!existing?.id) return false
    toast.message('Delivery challan already exists for this order')
    navigate(`/sales/challans?focus=${String(existing.id)}`)
    return true
  }

  const save = form.handleSubmit(async (values) => {
    if (goToExistingChallan(values.salesOrderId)) return
    try {
      const challan = await salesApi.convertOrderToChallan(values.salesOrderId, {
        warehouseId: values.warehouseId,
      })
      await queryClient.invalidateQueries({ queryKey: ['challans'] })
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      toast.success('Delivery challan created')
      navigate(challan?.id ? `/sales/challans?focus=${String(challan.id)}` : '/sales/challans')
    } catch (error) {
      if (notifyWorkflowApproval(error)) return
      const message = getApiErrorMessage(error, 'Unable to create delivery challan')
      if (/already exists/i.test(message) && goToExistingChallan(values.salesOrderId)) return
      if (/already exists/i.test(message)) {
        try {
          const latest = await salesApi.listChallans({ size: 200 }).then((p) => p.content)
          const found = latest.find((row) => String(row.salesOrderId) === values.salesOrderId)
          if (found?.id) {
            toast.message('Delivery challan already exists for this order')
            navigate(`/sales/challans?focus=${String(found.id)}`)
            return
          }
        } catch {
          // fall through
        }
      }
      toast.error(message)
    }
  })

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="page-title">Create delivery challan</h1>
        <p className="mt-1 text-sm text-slate-500">Convert a sales order into a delivery challan.</p>
      </div>
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="space-y-1.5">
            <Label>Sales order</Label>
            <Select
              value={form.watch('salesOrderId')}
              onValueChange={(value) => {
                if (goToExistingChallan(value)) return
                form.setValue('salesOrderId', value)
              }}
            >
              <SelectTrigger>
                {(() => {
                  const selected = openOrders.find((o) => String(o.id) === form.watch('salesOrderId'))
                  if (!selected) return 'Select sales order'
                  const party = selected.customerId ? customerNameById[String(selected.customerId)] : '—'
                  return `${String(selected.orderNumber ?? selected.id)} · ${party}`
                })()}
              </SelectTrigger>
              <SelectContent>
                {openOrders.map((order) => {
                  const existing = challanByOrderId[String(order.id)]
                  return (
                    <SelectItem key={String(order.id)} value={String(order.id)}>
                      {String(order.orderNumber ?? order.id)} ·{' '}
                      {order.customerId
                        ? (customerNameById[String(order.customerId)] ?? String(order.customerId))
                        : '—'}
                      {existing ? ` · challan ${String(existing.challanNumber ?? '')}` : ''}
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Warehouse</Label>
            <Select value={form.watch('warehouseId')} onValueChange={(value) => form.setValue('warehouseId', value)}>
              <SelectTrigger>
                {warehouses.find((w) => w.id === form.watch('warehouseId'))?.warehouseName ?? 'Select warehouse'}
              </SelectTrigger>
              <SelectContent>
                {warehouses.map((warehouse) => (
                  <SelectItem key={warehouse.id} value={warehouse.id}>
                    {warehouse.warehouseName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={save}>Create challan</Button>
        </CardContent>
      </Card>
    </div>
  )
}

const createGrnSchema = z.object({
  purchaseOrderId: z.string().uuid('Select a purchase order'),
  warehouseId: z.string().uuid('Select a warehouse'),
  receiptDate: z.string().min(1),
  notes: z.string().optional(),
  confirmAfterCreate: z.boolean().optional(),
})

type EditGrnLine = { productId: string; description: string; quantity: string; rate: number }

export function CreateGrnPage() {
  const { id: editId } = useParams()
  const isEdit = Boolean(editId)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [receiptDateTouched, setReceiptDateTouched] = useState(false)
  const form = useForm({
    resolver: zodResolver(createGrnSchema),
    defaultValues: {
      purchaseOrderId: '',
      warehouseId: '',
      receiptDate: todayIso(),
      notes: '',
      confirmAfterCreate: true,
    },
  })
  const [editItems, setEditItems] = useState<EditGrnLine[]>([])
  const purchaseOrderId = form.watch('purchaseOrderId')
  const { data: orders = [] } = useQuery({
    queryKey: ['purchase-orders', 'all'],
    queryFn: () => purchaseApi.listOrders({ size: 200 }).then((p) => p.content),
  })
  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: warehouseApi.list })
  const { data: orgSettings } = useQuery({
    queryKey: ['organization', 'settings'],
    queryFn: organizationApi.settings,
  })
  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', 'party-labels'],
    queryFn: () => supplierApi.listAll({ size: 200 }),
  })
  const { data: products = [] } = useQuery({
    queryKey: ['products', 'grn-form'],
    queryFn: () => productApi.listAll({ size: 200 }),
  })
  const productNameById = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p.name])) as Record<string, string>,
    [products],
  )
  const { data: existingGrn, isLoading: loadingExisting } = useQuery({
    queryKey: ['grn', editId],
    queryFn: () => purchaseApi.getGrn(editId!),
    enabled: isEdit,
  })
  const existingPoId = existingGrn?.purchaseOrderId ? String(existingGrn.purchaseOrderId) : ''
  const selectedPoId = isEdit ? existingPoId : purchaseOrderId
  const { data: linkedOrder } = useQuery({
    queryKey: ['purchase-order', selectedPoId],
    queryFn: () => purchaseApi.getOrder(selectedPoId),
    enabled: !!selectedPoId,
  })
  const rateByProduct = useMemo(() => {
    const items = (linkedOrder?.items as Array<Record<string, unknown>> | undefined) ?? []
    return Object.fromEntries(items.map((it) => [String(it.productId ?? ''), Number(it.rate ?? 0)])) as Record<
      string,
      number
    >
  }, [linkedOrder])

  useEffect(() => {
    if (!isEdit || !existingGrn) return
    setReceiptDateTouched(true)
    form.reset({
      purchaseOrderId: existingPoId,
      warehouseId: String(existingGrn.warehouseId ?? ''),
      receiptDate: String(existingGrn.receiptDate ?? todayIso()),
      notes: String(existingGrn.notes ?? ''),
      confirmAfterCreate: false,
    })
    const items = (existingGrn.items as Array<Record<string, unknown>> | undefined) ?? []
    setEditItems(
      items.map((item) => ({
        productId: String(item.productId ?? ''),
        description: String(item.description ?? ''),
        quantity: String(item.quantity ?? '0'),
        rate: 0,
      })),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingGrn, existingPoId])

  useEffect(() => {
    const defaultId = resolveDefaultWarehouseId(warehouses, orgSettings?.defaultWarehouseId)
    if (defaultId && !isEdit && !form.getValues('warehouseId')) form.setValue('warehouseId', defaultId)
  }, [form, isEdit, orgSettings?.defaultWarehouseId, warehouses])

  useEffect(() => {
    if (isEdit || receiptDateTouched) return
    const expected = linkedOrder?.expectedDeliveryDate
      ? String(linkedOrder.expectedDeliveryDate).slice(0, 10)
      : ''
    form.setValue('receiptDate', expected || todayIso())
  }, [form, isEdit, linkedOrder?.expectedDeliveryDate, receiptDateTouched])

  const openOrders = orders.filter((row) => String(row.status) !== 'CANCELLED')
  const supplierNameById = useMemo(
    () => Object.fromEntries(suppliers.map((s) => [s.id, supplierLabel(s)])),
    [suppliers],
  )

  const updateEditQuantity = (index: number, quantity: string) => {
    setEditItems((prev) => prev.map((row, i) => (i === index ? { ...row, quantity } : row)))
  }

  const save = form.handleSubmit(async (values) => {
    try {
      if (isEdit) {
        const items = editItems
          .filter((row) => Number(row.quantity) > 0)
          .map((row) => ({
            productId: row.productId,
            description: row.description,
            quantity: Number(row.quantity),
            rate: rateByProduct[row.productId] ?? row.rate ?? 0,
          }))
        if (!items.length) throw new Error('Add at least one line with a quantity greater than zero')
        await purchaseApi.updateGrn(editId!, {
          warehouseId: values.warehouseId,
          receiptDate: values.receiptDate,
          notes: values.notes,
          items,
        })
        await queryClient.invalidateQueries({ queryKey: ['grn'] })
        await queryClient.invalidateQueries({ queryKey: ['grn', editId] })
        toast.success('Goods receipt updated')
        navigate(`/purchases/grn/${editId}`)
        return
      }
      const grn = await purchaseApi.createGrnFromOrder(values.purchaseOrderId, {
        warehouseId: values.warehouseId,
        receiptDate: values.receiptDate,
        notes: values.notes,
      })
      if (values.confirmAfterCreate && grn?.id) {
        await purchaseApi.confirmGrn(String(grn.id))
      }
      await queryClient.invalidateQueries({ queryKey: ['grn'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success(values.confirmAfterCreate ? 'GRN created and confirmed' : 'GRN created')
      navigate(grn?.id ? `/purchases/grn/${String(grn.id)}` : '/purchases/grn')
    } catch (error) {
      toast.error(getApiErrorMessage(error, isEdit ? 'Unable to update goods receipt' : 'Unable to create goods receipt'))
    }
  })

  if (isEdit && loadingExisting) {
    return <p className="py-16 text-center text-sm text-slate-500">Loading goods receipt…</p>
  }

  if (isEdit && existingGrn && String(existingGrn.status ?? 'DRAFT') !== 'DRAFT') {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="space-y-4 py-10 text-center">
          <p className="text-sm text-slate-600">
            Goods receipt {String(existingGrn.grnNumber ?? '')} is {String(existingGrn.status)} and can no longer be
            edited.
          </p>
          <div className="flex justify-center gap-2">
            <Button variant="outline" onClick={() => navigate(`/purchases/grn/${editId}`)}>
              View goods receipt
            </Button>
            <Button onClick={() => navigate('/purchases/grn')}>Back to list</Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="page-title">{isEdit ? 'Edit goods receipt' : 'Create goods receipt'}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {isEdit
            ? 'Adjust received quantities for this draft goods receipt.'
            : 'Receive stock against a purchase order.'}
        </p>
      </div>
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="space-y-1.5">
            <Label>Purchase order</Label>
            {isEdit ? (
              <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                {String(linkedOrder?.poNumber ?? existingPoId ?? '—')}
              </p>
            ) : (
              <Select
                value={form.watch('purchaseOrderId')}
                onValueChange={(value) => form.setValue('purchaseOrderId', value)}
              >
                <SelectTrigger>
                  {(() => {
                    const selected = openOrders.find((o) => String(o.id) === form.watch('purchaseOrderId'))
                    if (!selected) return 'Select purchase order'
                    const party = selected.supplierId ? supplierNameById[String(selected.supplierId)] : '—'
                    return `${String(selected.poNumber ?? selected.id)} · ${party}`
                  })()}
                </SelectTrigger>
                <SelectContent>
                  {openOrders.map((order) => (
                    <SelectItem key={String(order.id)} value={String(order.id)}>
                      {String(order.poNumber ?? order.id)} ·{' '}
                      {order.supplierId
                        ? (supplierNameById[String(order.supplierId)] ?? String(order.supplierId))
                        : '—'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>Warehouse</Label>
            <Select value={form.watch('warehouseId')} onValueChange={(value) => form.setValue('warehouseId', value)}>
              <SelectTrigger>
                {warehouses.find((w) => w.id === form.watch('warehouseId'))?.warehouseName ?? 'Select warehouse'}
              </SelectTrigger>
              <SelectContent>
                {warehouses.map((warehouse) => (
                  <SelectItem key={warehouse.id} value={warehouse.id}>
                    {warehouse.warehouseName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Receipt date</Label>
            <Input
              type="date"
              {...form.register('receiptDate', {
                onChange: () => setReceiptDateTouched(true),
              })}
            />
          </div>
          {isEdit && (
            <div className="space-y-1.5">
              <Label>Received items</Label>
              <div className="divide-y rounded-md border border-slate-200">
                {editItems.length ? (
                  editItems.map((row, idx) => (
                    <div key={`${row.productId}-${idx}`} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="text-sm text-slate-700">
                        {row.description || productNameById[row.productId] || row.productId}
                      </span>
                      <Input
                        type="number"
                        min={0}
                        step="0.0001"
                        className="h-8 w-28 text-right"
                        value={row.quantity}
                        onChange={(e) => updateEditQuantity(idx, e.target.value)}
                      />
                    </div>
                  ))
                ) : (
                  <p className="px-3 py-4 text-center text-sm text-slate-500">No lines on this receipt.</p>
                )}
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea {...form.register('notes')} />
          </div>
          {!isEdit && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={!!form.watch('confirmAfterCreate')}
                onChange={(e) => form.setValue('confirmAfterCreate', e.target.checked)}
              />
              Confirm GRN immediately (posts inventory)
            </label>
          )}
          <Button onClick={save}>{isEdit ? 'Save changes' : 'Create GRN'}</Button>
        </CardContent>
      </Card>
    </div>
  )
}

const createPurchaseInvoiceSchema = z.object({
  sourceType: z.enum(['po', 'grn']),
  sourceId: z.string().uuid('Select a source document'),
  invoiceDate: z.string().min(1),
  dueDate: z.string().min(1),
  supplierInvoiceNumber: z.string().optional(),
})

export function CreatePurchaseInvoicePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [dueDateTouched, setDueDateTouched] = useState(false)
  const form = useForm({
    resolver: zodResolver(createPurchaseInvoiceSchema),
    defaultValues: {
      sourceType: 'po' as const,
      sourceId: '',
      invoiceDate: todayIso(),
      dueDate: defaultDueDate(todayIso()),
      supplierInvoiceNumber: '',
    },
  })
  const sourceType = form.watch('sourceType')
  const sourceId = form.watch('sourceId')
  const invoiceDate = form.watch('invoiceDate')
  const { data: orders = [] } = useQuery({
    queryKey: ['purchase-orders', 'all'],
    queryFn: () => purchaseApi.listOrders({ size: 200 }).then((p) => p.content),
  })
  const { data: grns = [] } = useQuery({
    queryKey: ['grn', 'all'],
    queryFn: () => purchaseApi.listGrn({ size: 200 }).then((p) => p.content),
  })
  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', 'party-labels'],
    queryFn: () => supplierApi.listAll({ size: 200 }),
  })
  const supplierNameById = useMemo(
    () => Object.fromEntries(suppliers.map((s) => [s.id, supplierLabel(s)])),
    [suppliers],
  )
  const sources = (sourceType === 'po' ? orders : grns).filter((row) => String(row.status) !== 'CANCELLED')
  const selectedSource = sources.find((row) => String(row.id) === sourceId)
  const selectedSupplier = suppliers.find((s) => s.id === String(selectedSource?.supplierId ?? ''))

  useEffect(() => {
    if (dueDateTouched || !invoiceDate) return
    form.setValue('dueDate', defaultDueDate(invoiceDate, selectedSupplier?.paymentTerms))
  }, [dueDateTouched, form, invoiceDate, selectedSupplier?.paymentTerms])

  const save = form.handleSubmit(async (values) => {
    try {
      const body = {
        invoiceDate: values.invoiceDate,
        dueDate: values.dueDate,
        supplierInvoiceNumber: values.supplierInvoiceNumber || undefined,
      }
      const invoice =
        values.sourceType === 'po'
          ? await purchaseApi.createInvoiceFromOrder(values.sourceId, body)
          : await purchaseApi.createInvoiceFromGrn(values.sourceId, body)
      await queryClient.invalidateQueries({ queryKey: ['purchase-invoices'] })
      toast.success('Purchase invoice created')
      navigate(invoice?.id ? `/purchases/invoices/${String(invoice.id)}` : '/purchases/invoices')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to create purchase invoice'))
    }
  })

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="page-title">Create purchase invoice</h1>
        <p className="mt-1 text-sm text-slate-500">Bill from a purchase order or goods receipt.</p>
      </div>
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="space-y-1.5">
            <Label>Source</Label>
            <Select
              value={form.watch('sourceType')}
              onValueChange={(value) => {
                form.setValue('sourceType', value as 'po' | 'grn')
                form.setValue('sourceId', '')
                setDueDateTouched(false)
              }}
            >
              <SelectTrigger>{sourceType === 'po' ? 'Purchase order' : 'Goods receipt'}</SelectTrigger>
              <SelectContent>
                <SelectItem value="po">Purchase order</SelectItem>
                <SelectItem value="grn">Goods receipt</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{sourceType === 'po' ? 'Purchase order' : 'Goods receipt'}</Label>
            <Select
              value={form.watch('sourceId')}
              onValueChange={(value) => {
                form.setValue('sourceId', value)
                setDueDateTouched(false)
              }}
            >
              <SelectTrigger>
                {(() => {
                  const selected = sources.find((s) => String(s.id) === form.watch('sourceId'))
                  if (!selected) return 'Select document'
                  const number = String(selected.poNumber ?? selected.grnNumber ?? selected.id)
                  const party = selected.supplierId ? supplierNameById[String(selected.supplierId)] : '—'
                  return `${number} · ${party}`
                })()}
              </SelectTrigger>
              <SelectContent>
                {sources.map((row) => (
                  <SelectItem key={String(row.id)} value={String(row.id)}>
                    {String(row.poNumber ?? row.grnNumber ?? row.id)} ·{' '}
                    {row.supplierId ? (supplierNameById[String(row.supplierId)] ?? String(row.supplierId)) : '—'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Invoice date</Label>
            <Input type="date" {...form.register('invoiceDate')} />
          </div>
          <div className="space-y-1.5">
            <Label>Due date</Label>
            <Input
              type="date"
              {...form.register('dueDate', {
                onChange: () => setDueDateTouched(true),
              })}
            />
            <p className="text-xs text-slate-500">
              Defaults from supplier payment terms
              {selectedSupplier?.paymentTerms ? ` (${selectedSupplier.paymentTerms})` : ' (Net 30)'}.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Supplier invoice number</Label>
            <Input placeholder="Optional" {...form.register('supplierInvoiceNumber')} />
          </div>
          <Button onClick={save}>Create purchase invoice</Button>
        </CardContent>
      </Card>
    </div>
  )
}

const purchaseOrderSchema = z.object({
  supplierId: z.string().uuid('Select a supplier'),
  orderDate: z.string().min(1),
  expectedDeliveryDate: z.string().optional(),
  notes: z.string().optional(),
})

export function CreatePurchaseOrderPage() {
  const { id: editId } = useParams()
  const isEdit = Boolean(editId)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [deliveryDateTouched, setDeliveryDateTouched] = useState(false)
  const form = useForm({
    resolver: zodResolver(purchaseOrderSchema),
    defaultValues: { supplierId: '', orderDate: todayIso(), expectedDeliveryDate: '', notes: '' },
  })
  const supplierId = form.watch('supplierId')
  const orderDate = form.watch('orderDate')
  const {
    lines,
    products,
    update,
    patch,
    addLine,
    removeLine,
    selectProduct,
    validLines,
    subtotal,
    discountTotal,
    tax,
    replaceLines,
    isLoadingProducts,
    lineAmountFor,
  } = useLineItems('purchasePrice', supplierId)
  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', 'po'],
    queryFn: () => supplierApi.listAll({ size: 100 }),
  })
  const { data: catalog = [] } = useQuery({
    queryKey: ['supplier-catalog', 'active', supplierId],
    queryFn: () => supplierCatalogApi.listActiveBySupplier(supplierId),
    enabled: !!supplierId,
  })
  const { data: existing, isLoading: loadingExisting } = useQuery({
    queryKey: ['purchase-order', editId],
    queryFn: () => purchaseApi.getOrder(editId!),
    enabled: isEdit,
  })

  useEffect(() => {
    if (!existing) return
    setDeliveryDateTouched(true)
    form.reset({
      supplierId: String(existing.supplierId ?? ''),
      orderDate: String(existing.orderDate ?? todayIso()),
      expectedDeliveryDate: existing.expectedDeliveryDate
        ? String(existing.expectedDeliveryDate).slice(0, 10)
        : '',
      notes: String(existing.notes ?? ''),
    })
    const existingLines = (existing.items as Array<Record<string, unknown>> | undefined) ?? []
    replaceLines(
      existingLines.map((item, index) => ({
        id: index + 1,
        productId: String(item.productId ?? ''),
        description: String(item.description ?? ''),
        quantity: Number(item.quantity ?? 1),
        rate: Number(item.rate ?? 0),
        discountPercent: Number(item.discountPercent ?? 0),
        taxRate: Number(item.taxRate ?? 0),
        taxType: String(item.taxType ?? 'GST') as TaxType,
        splitStrategy: String(item.splitStrategy ?? 'PLACE_OF_SUPPLY') as SplitStrategy,
        cgstSharePercent: Number(item.cgstSharePercent ?? 50),
        sgstSharePercent: Number(item.sgstSharePercent ?? 50),
      })),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing])

  useEffect(() => {
    if (isEdit) return
    replaceLines([])
    setDeliveryDateTouched(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supplierId])

  useEffect(() => {
    if (isEdit || deliveryDateTouched || !orderDate) return
    const productIds = new Set(lines.map((l) => l.productId).filter(Boolean))
    const leads = catalog
      .filter((item) => productIds.has(item.productId) && item.leadTimeDays != null)
      .map((item) => Number(item.leadTimeDays))
      .filter((n) => Number.isFinite(n) && n >= 0)
    if (!leads.length) {
      form.setValue('expectedDeliveryDate', '')
      return
    }
    form.setValue('expectedDeliveryDate', addDaysIso(orderDate, Math.max(...leads)))
  }, [catalog, deliveryDateTouched, form, isEdit, lines, orderDate])

  const save = form.handleSubmit(async (values) => {
    try {
      const items = validLines()
      if (!items.length) throw new Error('Add at least one line item')
      const payload = {
        supplierId: values.supplierId,
        orderDate: values.orderDate,
        expectedDeliveryDate: values.expectedDeliveryDate || undefined,
        notes: values.notes,
        items: items.map(
          ({
            productId,
            description,
            quantity,
            rate,
            discountPercent,
            taxRate,
            taxType,
            splitStrategy,
            cgstSharePercent,
            sgstSharePercent,
          }) => ({
            productId,
            description,
            quantity,
            rate,
            discountPercent,
            taxRate,
            taxType,
            splitStrategy,
            cgstSharePercent,
            sgstSharePercent,
          }),
        ),
      }
      const saved = isEdit ? await purchaseApi.updateOrder(editId!, payload) : await purchaseApi.createOrder(payload)
      await queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
      toast.success(isEdit ? 'Purchase order updated' : 'Purchase order created')
      navigate(saved?.id ? `/purchases/orders/${String(saved.id)}` : '/purchases/orders')
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, isEdit ? 'Unable to update purchase order' : 'Unable to create purchase order'),
      )
    }
  })

  if (isEdit && loadingExisting) {
    return <p className="py-16 text-center text-sm text-slate-500">Loading purchase order…</p>
  }

  if (isEdit && existing && String(existing.status ?? 'DRAFT') !== 'DRAFT') {
    return (
      <Card>
        <CardContent className="space-y-4 py-10 text-center">
          <p className="text-sm text-slate-600">
            Purchase order {String(existing.poNumber ?? '')} is {String(existing.status)} and can no longer be edited.
          </p>
          <div className="flex justify-center gap-2">
            <Button variant="outline" onClick={() => navigate(`/purchases/orders/${editId}`)}>
              View purchase order
            </Button>
            <Button onClick={() => navigate('/purchases/orders')}>Back to list</Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h1 className="page-title">{isEdit ? 'Edit purchase order' : 'Create purchase order'}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {isEdit ? 'Update draft purchase order lines and header.' : 'Order stock from a supplier with line items.'}
          </p>
        </div>
        <Button onClick={save}>{isEdit ? 'Save changes' : 'Save purchase order'}</Button>
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Supplier</Label>
                <Select value={supplierId} onValueChange={(value) => form.setValue('supplierId', value)}>
                  <SelectTrigger className="h-auto min-h-10 py-2">
                    {(() => {
                      const selected = suppliers.find((s) => s.id === form.watch('supplierId'))
                      return selected ? <PartySelectLabel party={selected} /> : 'Select supplier'
                    })()}
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((supplier) => (
                      <SelectItem key={supplier.id} value={supplier.id} textValue={supplierLabel(supplier)}>
                        <PartySelectLabel party={supplier} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Order date</Label>
                <Input type="date" {...form.register('orderDate')} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Expected delivery</Label>
                <Input
                  type="date"
                  {...form.register('expectedDeliveryDate', {
                    onChange: () => setDeliveryDateTouched(true),
                  })}
                />
                <p className="text-xs text-slate-500">
                  Defaults from the longest supplier catalog lead time on selected lines.
                </p>
              </div>
            </CardContent>
          </Card>
          <LineItemsEditor
            lines={lines}
            products={products}
            onSelectProduct={selectProduct}
            onUpdate={update}
            onPatch={patch}
            onRemove={removeLine}
            onAdd={addLine}
            disabled={!supplierId || isLoadingProducts}
            emptyMessage="This supplier has no active catalog items (products or services). Add pricing from the supplier or product detail page first."
            lineAmountFor={lineAmountFor}
          />
        </div>
        <Card>
          <CardHeader>
            <h2 className="font-semibold text-slate-900">Totals</h2>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <b>{currency(subtotal)}</b>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <b>−{currency(discountTotal)}</b>
            </div>
            <div className="flex justify-between">
              <span>Tax</span>
              <b>{currency(tax)}</b>
            </div>
            <div className="flex justify-between border-t pt-3 text-base font-semibold">
              <span>Grand total</span>
              <span>{currency(Math.round(subtotal - discountTotal + tax))}</span>
            </div>
            <div className="pt-2">
              <Label>Notes</Label>
              <Textarea className="mt-2" {...form.register('notes')} />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

const paymentSchema = z.object({
  paymentType: z.enum(['RECEIPT', 'PAYMENT']),
  partyType: z.enum(['CUSTOMER', 'SUPPLIER']),
  partyId: z.string().uuid('Select a party'),
  amount: z.coerce.number().positive('Amount is required'),
  paymentDate: z.string().min(1),
  paymentMode: z.string().min(1, 'Payment mode is required'),
  referenceNumber: z.string().optional(),
  notes: z.string().optional(),
  allocations: z
    .array(
      z.object({
        documentId: z.string().min(1),
        amount: z.coerce.number().positive(),
      }),
    )
    .optional(),
})

export function PaymentCreatePage({ defaultType = 'RECEIPT' }: { defaultType?: 'RECEIPT' | 'PAYMENT' }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()
  const initialType = (searchParams.get('type') as 'RECEIPT' | 'PAYMENT' | null) ?? defaultType
  const prefillCustomerId = searchParams.get('customerId') ?? searchParams.get('supplierId') ?? ''
  const prefillInvoiceId = searchParams.get('invoiceId') ?? ''
  const prefillAmount = Number(searchParams.get('amount') ?? 0)
  const form = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      paymentType: initialType,
      partyType: initialType === 'RECEIPT' ? 'CUSTOMER' : 'SUPPLIER',
      partyId: prefillCustomerId,
      amount: Number.isFinite(prefillAmount) && prefillAmount > 0 ? prefillAmount : 0,
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentMode: 'BANK_TRANSFER',
      referenceNumber: '',
      notes: '',
      allocations: prefillInvoiceId
        ? [
            {
              documentId: prefillInvoiceId,
              amount: Number.isFinite(prefillAmount) && prefillAmount > 0 ? prefillAmount : 0,
            },
          ]
        : [],
    },
  })
  const paymentType = form.watch('paymentType')
  const partyType = form.watch('partyType')
  const partyId = form.watch('partyId')
  const paymentAmount = Number(form.watch('amount') ?? 0)
  const allocations = form.watch('allocations') ?? []

  const { data: customers = [] } = useQuery({
    queryKey: ['customers', 'payment'],
    queryFn: () => customerApi.listAll({ size: 100 }),
    enabled: partyType === 'CUSTOMER',
  })
  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', 'payment'],
    queryFn: () => supplierApi.listAll({ size: 100 }),
    enabled: partyType === 'SUPPLIER',
  })
  const { data: salesInvoices = [], isFetching: loadingSalesInvoices } = useQuery({
    queryKey: ['invoices', 'payment-alloc', partyId],
    queryFn: () => salesApi.listInvoices({ customerId: partyId, size: 200 }).then((p) => p.content),
    enabled: paymentType === 'RECEIPT' && !!partyId,
  })
  const { data: purchaseInvoices = [], isFetching: loadingPurchaseInvoices } = useQuery({
    queryKey: ['purchase-invoices', 'payment-alloc', partyId],
    queryFn: () => purchaseApi.listInvoices({ size: 200 }).then((p) => p.content),
    enabled: paymentType === 'PAYMENT' && !!partyId,
  })

  const outstandingInvoices = useMemo(() => {
    if (paymentType === 'RECEIPT') {
      return salesInvoices
        .filter((inv) => Number(inv.outstandingAmount ?? 0) > 0)
        .map((inv) => ({
          id: inv.id,
          number: inv.invoiceNumber,
          date: inv.invoiceDate,
          dueDate: inv.dueDate,
          outstanding: Number(inv.outstandingAmount ?? 0),
          grandTotal: Number(inv.grandTotal ?? 0),
          path: `/sales/invoices/${inv.id}`,
        }))
        .sort((a, b) => a.date.localeCompare(b.date))
    }
    return purchaseInvoices
      .filter((inv) => {
        if (partyId && String(inv.supplierId) !== String(partyId)) return false
        const due = Number(
          (inv as { outstandingAmount?: number; outstanding?: number }).outstandingAmount ??
            (inv as { outstanding?: number }).outstanding ??
            0,
        )
        return due > 0
      })
      .map((inv) => {
        const due = Number(
          (inv as { outstandingAmount?: number; outstanding?: number }).outstandingAmount ??
            (inv as { outstanding?: number }).outstanding ??
            0,
        )
        return {
          id: String(inv.id),
          number: String(inv.invoiceNumber ?? inv.id),
          date: String((inv as { invoiceDate?: string }).invoiceDate ?? ''),
          dueDate: (inv as { dueDate?: string | null }).dueDate ?? null,
          outstanding: due,
          grandTotal: Number((inv as { grandTotal?: number }).grandTotal ?? 0),
          path: `/purchases/invoices/${inv.id}`,
        }
      })
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [paymentType, partyId, salesInvoices, purchaseInvoices])

  const allocatedTotal = useMemo(
    () => allocations.reduce((sum, row) => sum + (row.documentId && row.amount > 0 ? row.amount : 0), 0),
    [allocations],
  )
  const unallocatedTotal = Math.max(0, paymentAmount - allocatedTotal)
  const loadingInvoices = paymentType === 'RECEIPT' ? loadingSalesInvoices : loadingPurchaseInvoices

  const getAllocationAmount = (documentId: string) =>
    allocations.find((row) => row.documentId === documentId)?.amount ?? 0

  const setInvoiceAllocation = (documentId: string, amount: number) => {
    const others = allocations.filter((row) => row.documentId !== documentId)
    form.setValue('allocations', amount > 0 ? [...others, { documentId, amount }] : others)
  }

  const applyFullToInvoice = (documentId: string, outstanding: number) => {
    const othersTotal = allocations
      .filter((row) => row.documentId !== documentId)
      .reduce((sum, row) => sum + (row.amount > 0 ? row.amount : 0), 0)
    const room = Math.max(0, paymentAmount - othersTotal)
    setInvoiceAllocation(documentId, Math.min(outstanding, room))
  }

  const autoAllocateOldestFirst = () => {
    if (paymentAmount <= 0) {
      toast.error('Enter a payment amount first')
      return
    }
    let remaining = paymentAmount
    const next: { documentId: string; amount: number }[] = []
    for (const invoice of outstandingInvoices) {
      if (remaining <= 0) break
      const amount = Math.min(invoice.outstanding, remaining)
      if (amount > 0) {
        next.push({ documentId: invoice.id, amount })
        remaining -= amount
      }
    }
    form.setValue('allocations', next)
  }

  const save = form.handleSubmit(async (values) => {
    try {
      const documentType = values.paymentType === 'RECEIPT' ? 'SALES_INVOICE' : 'PURCHASE_INVOICE'
      const allocLines = (values.allocations ?? [])
        .filter((a) => a.documentId && a.amount > 0)
        .map((a) => ({
          documentType,
          documentId: a.documentId,
          amount: a.amount,
        }))
      const allocTotal = allocLines.reduce((sum, a) => sum + a.amount, 0)
      if (allocTotal > values.amount) {
        toast.error('Allocated total exceeds payment amount')
        return
      }
      await paymentApi.create({
        paymentDate: values.paymentDate,
        paymentType: values.paymentType,
        partyType: values.partyType,
        customerId: values.partyType === 'CUSTOMER' ? values.partyId : undefined,
        supplierId: values.partyType === 'SUPPLIER' ? values.partyId : undefined,
        amount: values.amount,
        paymentMode: values.paymentMode,
        transactionReference: values.referenceNumber || undefined,
        notes: values.notes || undefined,
        allocations: allocLines.length ? allocLines : undefined,
      })
      await queryClient.invalidateQueries({ queryKey: ['received'] })
      await queryClient.invalidateQueries({ queryKey: ['suppliers-payments'] })
      for (const line of allocLines) {
        await queryClient.invalidateQueries({ queryKey: ['sales-invoice', line.documentId] })
      }
      await queryClient.invalidateQueries({ queryKey: ['invoices'] })
      await queryClient.invalidateQueries({ queryKey: ['purchase-invoices'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Payment recorded')
      navigate(values.paymentType === 'RECEIPT' ? '/payments/received' : '/payments/suppliers')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to record payment'))
    }
  })

  const partyOptions =
    partyType === 'CUSTOMER'
      ? customers.map((c) => ({ id: c.id, label: customerLabel(c), party: c }))
      : suppliers.map((s) => ({ id: s.id, label: supplierLabel(s), party: s }))

  const resetParty = () => {
    form.setValue('partyId', '')
    form.setValue('allocations', [])
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="page-title">
            {paymentType === 'RECEIPT' ? 'Record payment received' : 'Record supplier payment'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter payment details, then apply all or part of it to open invoices. Any remainder stays unallocated.
          </p>
        </div>
        <Button onClick={save} className="shrink-0">
          Save payment
        </Button>
      </div>

      {paymentAmount > 0 || allocatedTotal > 0 ? (
        <Card className="border-teal-100 bg-teal-50/40">
          <CardContent className="grid gap-4 p-5 sm:grid-cols-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">Payment amount</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-teal-950">{currency(paymentAmount)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">Allocated</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-teal-950">{currency(allocatedTotal)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">Unallocated</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-teal-950">{currency(unallocatedTotal)}</p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <h2 className="text-sm font-semibold text-slate-800">Payment details</h2>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Payment type</Label>
            <Select
              value={form.watch('paymentType')}
              onValueChange={(value) => {
                form.setValue('paymentType', value as 'RECEIPT' | 'PAYMENT')
                form.setValue('partyType', value === 'RECEIPT' ? 'CUSTOMER' : 'SUPPLIER')
                resetParty()
              }}
            >
              <SelectTrigger>{form.watch('paymentType')}</SelectTrigger>
              <SelectContent>
                <SelectItem value="RECEIPT">Receipt (from customer)</SelectItem>
                <SelectItem value="PAYMENT">Payment (to supplier)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Party type</Label>
            <Select
              value={form.watch('partyType')}
              onValueChange={(value) => {
                form.setValue('partyType', value as 'CUSTOMER' | 'SUPPLIER')
                resetParty()
              }}
            >
              <SelectTrigger>{form.watch('partyType')}</SelectTrigger>
              <SelectContent>
                <SelectItem value="CUSTOMER">Customer</SelectItem>
                <SelectItem value="SUPPLIER">Supplier</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>{partyType === 'CUSTOMER' ? 'Customer' : 'Supplier'}</Label>
            <Select
              value={form.watch('partyId')}
              onValueChange={(value) => {
                form.setValue('partyId', value)
                form.setValue('allocations', [])
              }}
            >
              <SelectTrigger className="h-auto min-h-10 py-2">
                {(() => {
                  const selected = partyOptions.find((p) => p.id === form.watch('partyId'))
                  return selected ? <PartySelectLabel party={selected.party} /> : 'Select party'
                })()}
              </SelectTrigger>
              <SelectContent>
                {partyOptions.map((party) => (
                  <SelectItem key={party.id} value={party.id} textValue={party.label}>
                    <PartySelectLabel party={party.party} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-slate-500">
              Select a {partyType === 'CUSTOMER' ? 'customer' : 'supplier'} to load their open invoices below.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Amount</Label>
            <NumberInput
              value={paymentAmount}
              onValueChange={(value) => form.setValue('amount', value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Payment date</Label>
            <Input type="date" {...form.register('paymentDate')} />
          </div>
          <div className="space-y-1.5">
            <Label>Payment mode</Label>
            <Select value={form.watch('paymentMode')} onValueChange={(value) => form.setValue('paymentMode', value)}>
              <SelectTrigger>{form.watch('paymentMode')}</SelectTrigger>
              <SelectContent>
                {['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'CARD'].map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {mode.replace(/_/g, ' ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Reference number</Label>
            <Input {...form.register('referenceNumber')} placeholder="Cheque / UTR / receipt no." />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Notes</Label>
            <Textarea {...form.register('notes')} placeholder="Optional internal note" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              Open {paymentType === 'RECEIPT' ? 'sales' : 'purchase'} invoices
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Apply this payment to one or more invoices. Partial allocation is supported.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!partyId || !outstandingInvoices.length || paymentAmount <= 0}
              onClick={autoAllocateOldestFirst}
            >
              Auto-allocate oldest first
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!allocations.length}
              onClick={() => form.setValue('allocations', [])}
            >
              Clear allocations
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {!partyId ? (
            <p className="px-5 py-12 text-center text-sm text-slate-500">
              Select a {partyType === 'CUSTOMER' ? 'customer' : 'supplier'} above to view outstanding invoices.
            </p>
          ) : loadingInvoices ? (
            <p className="px-5 py-12 text-center text-sm text-slate-500">Loading open invoices…</p>
          ) : outstandingInvoices.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-slate-500">
              No open invoices with outstanding balance for this {partyType === 'CUSTOMER' ? 'customer' : 'supplier'}.
              You can still save the payment as unallocated.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="p-3">Invoice</th>
                    <th className="p-3">Date</th>
                    <th className="p-3 text-right">Outstanding</th>
                    <th className="p-3 text-right">Allocate</th>
                    <th className="p-3 w-28" />
                  </tr>
                </thead>
                <tbody>
                  {outstandingInvoices.map((invoice) => {
                    const allocated = getAllocationAmount(invoice.id)
                    return (
                      <tr key={invoice.id} className="border-b text-sm">
                        <td className="p-3">
                          <Link
                            to={invoice.path}
                            className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
                          >
                            {invoice.number}
                            <Link2 className="size-3.5 opacity-60" />
                          </Link>
                          {invoice.dueDate ? (
                            <p className="mt-0.5 text-xs text-slate-500">Due {invoice.dueDate}</p>
                          ) : null}
                        </td>
                        <td className="p-3 text-slate-600">{invoice.date || '—'}</td>
                        <td className="p-3 text-right font-medium tabular-nums">{currency(invoice.outstanding)}</td>
                        <td className="p-3">
                          <NumberInput
                            value={allocated}
                            onValueChange={(value) => {
                              const capped = Math.min(value, invoice.outstanding)
                              const othersTotal = allocations
                                .filter((row) => row.documentId !== invoice.id)
                                .reduce((sum, row) => sum + (row.amount > 0 ? row.amount : 0), 0)
                              const maxAllowed = Math.max(0, paymentAmount - othersTotal)
                              setInvoiceAllocation(invoice.id, Math.min(capped, maxAllowed))
                            }}
                          />
                        </td>
                        <td className="p-3">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={paymentAmount <= 0}
                            onClick={() => applyFullToInvoice(invoice.id, invoice.outstanding)}
                          >
                            Apply full
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            </div>
          )}
          {allocatedTotal > paymentAmount && paymentAmount > 0 ? (
            <p className="border-t border-rose-100 bg-rose-50 px-5 py-3 text-sm text-rose-700">
              Allocated total exceeds payment amount. Reduce allocations before saving.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
