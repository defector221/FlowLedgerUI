import { useMemo, useState } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  FileText,
  Hash,
  StickyNote,
  UserRound,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  NumberInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  Skeleton,
  Table,
} from '@/components/ui'
import { DocumentSummaryCard } from '@/components/documents/DocumentSummaryCard'
import { customerApi, paymentApi, purchaseApi, salesApi, supplierApi } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { PageHeader } from '@/components/layout/PageChrome'
import { currency, customerLabel, supplierLabel } from '@/lib/utils'
import type { PaymentAllocationResponse, PaymentResponse } from '@/types/api'

function allocationDocumentPath(documentType: string, documentId: string) {
  switch (documentType.toUpperCase()) {
    case 'SALES_INVOICE':
      return `/sales/invoices/${documentId}`
    case 'PURCHASE_INVOICE':
      return `/purchases/invoices/${documentId}`
    default:
      return null
  }
}

function allocationDocumentLabel(documentType: string) {
  switch (documentType.toUpperCase()) {
    case 'SALES_INVOICE':
      return 'Sales invoice'
    case 'PURCHASE_INVOICE':
      return 'Purchase invoice'
    default:
      return documentType.replace(/_/g, ' ')
  }
}

function formatPaymentMode(mode?: string | null) {
  if (!mode) return '—'
  return mode
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function paymentStatusVariant(status?: string | null): 'default' | 'success' | 'warning' | 'danger' {
  if (status === 'CANCELLED') return 'danger'
  if (status === 'ACTIVE') return 'success'
  return 'default'
}

function useAllocationDocuments(allocations: PaymentAllocationResponse[] | undefined) {
  const unique = useMemo(() => {
    const seen = new Set<string>()
    return (allocations ?? []).filter((line) => {
      const key = `${line.documentType}:${line.documentId}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [allocations])

  const queries = useQueries({
    queries: unique.map((line) => ({
      queryKey: ['payment-allocation-doc', line.documentType, line.documentId],
      queryFn: async () => {
        if (line.documentType.toUpperCase() === 'SALES_INVOICE') {
          const invoice = await salesApi.getInvoice(line.documentId)
          return {
            id: line.documentId,
            type: line.documentType,
            number: invoice.invoiceNumber,
            path: allocationDocumentPath(line.documentType, line.documentId)!,
          }
        }
        if (line.documentType.toUpperCase() === 'PURCHASE_INVOICE') {
          const invoice = await purchaseApi.getInvoice(line.documentId)
          return {
            id: line.documentId,
            type: line.documentType,
            number: String(invoice.invoiceNumber ?? line.documentId),
            path: allocationDocumentPath(line.documentType, line.documentId)!,
          }
        }
        return {
          id: line.documentId,
          type: line.documentType,
          number: line.documentId,
          path: null as string | null,
        }
      },
      enabled: !!line.documentId && !!allocationDocumentPath(line.documentType, line.documentId),
      staleTime: 60_000,
    })),
  })

  return useMemo(() => {
    const map = new Map<string, { number: string; path: string | null }>()
    for (const query of queries) {
      if (query.data) {
        map.set(`${query.data.type}:${query.data.id}`, {
          number: query.data.number,
          path: query.data.path,
        })
      }
    }
    return map
  }, [queries])
}

export function PaymentDetailPage({ kind }: { kind: 'received' | 'suppliers' }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const listPath = kind === 'received' ? '/payments/received' : '/payments/suppliers'
  const pageTitle = kind === 'received' ? 'Payment received' : 'Supplier payment'
  const { data, isLoading, error } = useQuery({
    queryKey: ['payment', id],
    queryFn: () => paymentApi.get(id),
    enabled: !!id,
  })

  const { data: customer } = useQuery({
    queryKey: ['customers', data?.customerId],
    queryFn: () => customerApi.get(String(data?.customerId)),
    enabled: !!data?.customerId,
  })
  const { data: supplier } = useQuery({
    queryKey: ['suppliers', data?.supplierId],
    queryFn: () => supplierApi.get(String(data?.supplierId)),
    enabled: !!data?.supplierId,
  })

  const isReceipt = data?.paymentType === 'RECEIPT'
  const { data: salesInvoices = [] } = useQuery({
    queryKey: ['invoices', 'payment-detail-alloc', data?.customerId],
    queryFn: () =>
      salesApi.listInvoices({ customerId: data?.customerId ?? undefined, size: 200 }).then((p) => p.content),
    enabled: !!data && isReceipt && Number(data.unallocatedAmount ?? 0) > 0,
  })
  const { data: purchaseInvoices = [] } = useQuery({
    queryKey: ['purchase-invoices', 'payment-detail-alloc', data?.supplierId],
    queryFn: () => purchaseApi.listInvoices({ size: 200 }).then((p) => p.content),
    enabled: !!data && !isReceipt && Number(data.unallocatedAmount ?? 0) > 0,
  })

  const allocationDocs = useAllocationDocuments(data?.allocations)

  const [documentId, setDocumentId] = useState('')
  const [allocAmount, setAllocAmount] = useState(0)
  const [busy, setBusy] = useState(false)

  const invoiceOptions = useMemo(() => {
    if (!data) return []
    if (isReceipt) {
      return salesInvoices
        .filter((inv) => Number(inv.outstandingAmount ?? 0) > 0)
        .map((inv) => ({
          id: inv.id,
          label: `${inv.invoiceNumber} · due ${currency(Number(inv.outstandingAmount ?? 0))}`,
          outstanding: Number(inv.outstandingAmount ?? 0),
        }))
    }
    return purchaseInvoices
      .filter((inv) => {
        if (data.supplierId && String(inv.supplierId) !== String(data.supplierId)) return false
        return (
          Number(
            (inv as { outstandingAmount?: number }).outstandingAmount ??
              (inv as { outstanding?: number }).outstanding ??
              0,
          ) > 0
        )
      })
      .map((inv) => {
        const due = Number(
          (inv as { outstandingAmount?: number }).outstandingAmount ??
            (inv as { outstanding?: number }).outstanding ??
            0,
        )
        return {
          id: String(inv.id),
          label: `${String(inv.invoiceNumber ?? inv.id)} · due ${currency(due)}`,
          outstanding: due,
        }
      })
  }, [data, isReceipt, salesInvoices, purchaseInvoices])

  const refresh = async (payment?: PaymentResponse) => {
    await queryClient.invalidateQueries({ queryKey: ['payment', id] })
    await queryClient.invalidateQueries({ queryKey: ['received'] })
    await queryClient.invalidateQueries({ queryKey: ['suppliers-payments'] })
    await queryClient.invalidateQueries({ queryKey: ['invoices'] })
    await queryClient.invalidateQueries({ queryKey: ['purchase-invoices'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    if (payment) {
      setDocumentId('')
      setAllocAmount(Number(payment.unallocatedAmount ?? 0))
    }
  }

  const allocate = async () => {
    if (!data || !documentId || allocAmount <= 0) {
      toast.error('Select an invoice and amount')
      return
    }
    setBusy(true)
    try {
      const updated = await paymentApi.allocate(id, [
        {
          documentType: isReceipt ? 'SALES_INVOICE' : 'PURCHASE_INVOICE',
          documentId,
          amount: allocAmount,
        },
      ])
      toast.success('Allocation saved')
      await refresh(updated)
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to allocate'))
    } finally {
      setBusy(false)
    }
  }

  const cancel = async () => {
    if (!window.confirm('Cancel this payment and reverse allocations?')) return
    setBusy(true)
    try {
      await paymentApi.cancel(id)
      toast.success('Payment cancelled')
      await refresh()
      navigate(listPath)
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to cancel payment'))
    } finally {
      setBusy(false)
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-3">
        <PageHeader title={pageTitle} subtitle="Unable to load payment." />
        <Button variant="outline" asChild>
          <Link to={listPath}>Back to list</Link>
        </Button>
      </div>
    )
  }

  const partyName = customer
    ? customerLabel(customer)
    : supplier
      ? supplierLabel(supplier)
      : data.customerId || data.supplierId || '—'
  const partyPath = data.customerId
    ? `/customers/${data.customerId}`
    : data.supplierId
      ? `/suppliers/${data.supplierId}`
      : null
  const amount = Number(data.amount ?? 0)
  const allocated = Number(data.allocatedAmount ?? 0)
  const unallocated = Number(data.unallocatedAmount ?? 0)
  const cancelled = data.status === 'CANCELLED'
  const allocationPercent = amount > 0 ? Math.min(100, Math.round((allocated / amount) * 100)) : 0

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.paymentNumber || pageTitle}
        subtitle={`${isReceipt ? 'Customer receipt' : 'Supplier payment'} · ${data.paymentDate}`}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link to={listPath}>Back</Link>
            </Button>
            {!cancelled && (
              <Button variant="outline" disabled={busy} onClick={cancel}>
                Cancel payment
              </Button>
            )}
          </div>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)]">
        <DocumentSummaryCard
          title={pageTitle}
          documentNumber={data.paymentNumber}
          status={data.status ?? 'ACTIVE'}
          statusVariant={paymentStatusVariant(data.status)}
          fields={[
            {
              key: 'party',
              label: isReceipt ? 'Customer' : 'Supplier',
              icon: isReceipt ? UserRound : Building2,
              iconTone: 'teal',
              value: partyPath ? (
                <Link to={partyPath} className="font-medium text-teal-700 hover:underline">
                  {partyName}
                </Link>
              ) : (
                partyName
              ),
            },
            {
              key: 'date',
              label: 'Payment date',
              icon: CalendarDays,
              iconTone: 'blue',
              value: data.paymentDate,
            },
            {
              key: 'mode',
              label: 'Payment mode',
              icon: CreditCard,
              iconTone: 'violet',
              value: formatPaymentMode(data.paymentMode),
            },
            {
              key: 'amount',
              label: 'Amount received',
              icon: Wallet,
              iconTone: 'teal',
              value: currency(amount),
              detail: allocated > 0 ? `${currency(allocated)} allocated` : undefined,
            },
            {
              key: 'reference',
              label: 'Transaction reference',
              icon: Hash,
              iconTone: 'slate',
              value: data.transactionReference || '—',
            },
            {
              key: 'bank',
              label: 'Bank reference',
              icon: FileText,
              iconTone: 'slate',
              value: data.bankReference || '—',
            },
          ]}
          notes={
            data.notes ? (
              <div className="flex gap-3 px-5 py-4 sm:px-6">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-700">
                  <StickyNote className="size-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{data.notes}</p>
                </div>
              </div>
            ) : undefined
          }
        />

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <h2 className="text-sm font-semibold text-slate-800">Allocation summary</h2>
              <p className="mt-0.5 text-xs text-slate-500">How this payment is applied to open invoices.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="text-slate-600">Allocated</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {currency(allocated)} / {currency(amount)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${cancelled ? 'bg-slate-400' : 'bg-teal-600'}`}
                    style={{ width: `${allocationPercent}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-slate-500">{allocationPercent}% of payment allocated</p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
                  <p className="text-xs text-slate-500">Allocated</p>
                  <p className="mt-0.5 font-semibold tabular-nums text-slate-900">{currency(allocated)}</p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
                  <p className="text-xs text-slate-500">Unallocated</p>
                  <p className="mt-0.5 font-semibold tabular-nums text-slate-900">{currency(unallocated)}</p>
                </div>
              </div>

              {cancelled ? (
                <p className="text-sm text-rose-700">Payment cancelled — allocations reversed.</p>
              ) : unallocated <= 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
                  <CheckCircle2 className="size-4 shrink-0" />
                  Fully allocated to invoices.
                </div>
              ) : (
                <p className="text-sm text-amber-800">
                  {currency(unallocated)} remains unallocated. Apply it to an open invoice below.
                </p>
              )}
            </CardContent>
          </Card>

          {!cancelled && unallocated > 0 ? (
            <Card>
              <CardHeader className="pb-2">
                <h2 className="text-sm font-semibold text-slate-800">Allocate remainder</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Link the remaining balance to an open {isReceipt ? 'sales' : 'purchase'} invoice.
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                <Select
                  value={documentId || undefined}
                  onValueChange={(value) => {
                    setDocumentId(value)
                    const inv = invoiceOptions.find((o) => o.id === value)
                    const max = Math.min(unallocated, inv?.outstanding ?? unallocated)
                    setAllocAmount(max)
                  }}
                >
                  <SelectTrigger>
                    {invoiceOptions.find((o) => o.id === documentId)?.label ?? 'Select invoice'}
                  </SelectTrigger>
                  <SelectContent>
                    {invoiceOptions.length ? (
                      invoiceOptions.map((opt) => (
                        <SelectItem key={opt.id} value={opt.id}>
                          {opt.label}
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem value="__none__" disabled>
                        No open invoices with outstanding balance
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
                <div className="space-y-1">
                  <p className="text-xs font-medium text-slate-600">Allocation amount</p>
                  <NumberInput value={allocAmount} onValueChange={setAllocAmount} />
                  <p className="text-xs text-slate-500">Maximum available: {currency(unallocated)}</p>
                </div>
                <Button disabled={busy || !documentId || allocAmount <= 0} onClick={allocate} className="w-full">
                  Save allocation
                </Button>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">Invoice allocations</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Documents this payment has been applied to. Open a linked invoice to review the full transaction.
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {(data.allocations?.length ?? 0) === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              No invoice allocations yet. Use <strong>Allocate remainder</strong> to link this payment to an open
              invoice.
            </p>
          ) : (
            <Table>
              <thead>
                <tr className="border-b bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="p-3">Document</th>
                  <th className="p-3">Type</th>
                  <th className="p-3 text-right">Amount</th>
                  <th className="p-3 w-12" aria-label="Open document" />
                </tr>
              </thead>
              <tbody>
                {data.allocations?.map((line) => {
                  const doc = allocationDocs.get(`${line.documentType}:${line.documentId}`)
                  const path = doc?.path ?? allocationDocumentPath(line.documentType, line.documentId)
                  const label = doc?.number ?? line.documentId.slice(0, 8) + '…'
                  return (
                    <tr key={line.id} className="border-b text-sm">
                      <td className="p-3">
                        {path ? (
                          <Link to={path} className="inline-flex items-center gap-1.5 font-medium text-teal-700 hover:underline">
                            {label}
                          </Link>
                        ) : (
                          <span className="font-medium text-slate-800">{label}</span>
                        )}
                        {!doc?.number ? (
                          <p className="mt-0.5 font-mono text-[0.7rem] text-slate-400">{line.documentId}</p>
                        ) : null}
                      </td>
                      <td className="p-3">
                        <Badge variant="outline">{allocationDocumentLabel(line.documentType)}</Badge>
                      </td>
                      <td className="p-3 text-right font-medium tabular-nums">
                        {currency(Number(line.allocatedAmount ?? 0))}
                      </td>
                      <td className="p-3 text-right">
                        {path ? (
                          <Button variant="ghost" size="icon" className="size-8 text-slate-500" asChild>
                            <Link to={path} aria-label={`Open ${label}`}>
                              <ArrowUpRight className="size-4" />
                            </Link>
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
