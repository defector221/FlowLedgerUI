import { CalendarDays, FileText, Package, RotateCcw, UserRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Label,
  NumberInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  Skeleton,
  Table,
  Textarea,
} from '@/components/ui'
import { PageHeader } from '@/components/layout/PageChrome'
import { DocumentSummaryCard } from '@/components/documents/DocumentSummaryCard'
import { customerApi, productApi, purchaseApi, salesApi, supplierApi } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { todayIso } from '@/lib/dates'
import { currency, customerLabel, supplierLabel } from '@/lib/utils'
import { PartySelectLabel } from '@/components/party/PartySelectLabel'

type ReturnLine = {
  productId: string
  productName: string
  quantity: number
  maxQuantity: number
  rate: number
  selected: boolean
}

function lineTotal(qty: number, rate: number) {
  return Math.round(qty * rate * 100) / 100
}

function formatMoney(value: unknown) {
  const amount = typeof value === 'number' ? value : Number(value ?? 0)
  return currency(Number.isFinite(amount) ? amount : 0)
}

/* ─── Sales Return ─────────────────────────────────────────────────────── */

export function CreateSalesReturnPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const preselectedInvoiceId = params.get('invoiceId') ?? ''
  const [invoiceId, setInvoiceId] = useState(preselectedInvoiceId)
  const [returnDate, setReturnDate] = useState(todayIso())
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<ReturnLine[]>([])
  const [saving, setSaving] = useState(false)

  const invoices = useQuery({
    queryKey: ['invoices', 'for-returns'],
    queryFn: () => salesApi.listInvoices({ size: 100 }),
  })
  const invoice = useQuery({
    queryKey: ['sales-invoice', invoiceId],
    queryFn: () => salesApi.getInvoice(invoiceId),
    enabled: !!invoiceId,
  })
  const products = useQuery({ queryKey: ['products', 'all'], queryFn: () => productApi.listAll() })

  useEffect(() => {
    if (!invoice.data?.items?.length) {
      setLines([])
      return
    }
    const nameById = new Map((products.data ?? []).map((p) => [p.id, p.name]))
    setLines(
      invoice.data.items
        .filter((item) => item.productId && (item.itemType ?? 'PRODUCT') !== 'SERVICE')
        .map((item) => ({
          productId: String(item.productId),
          productName: item.productName || nameById.get(String(item.productId)) || String(item.productId),
          quantity: Number(item.quantity ?? 0),
          maxQuantity: Number(item.quantity ?? 0),
          rate: Number(item.rate ?? 0),
          selected: true,
        })),
    )
  }, [invoice.data, products.data])

  const selected = lines.filter((l) => l.selected && l.quantity > 0)
  const total = selected.reduce((sum, l) => sum + lineTotal(l.quantity, l.rate), 0)
  const invoiceOptions = (invoices.data?.content ?? []).filter((row) => String(row.status) !== 'CANCELLED')

  const submit = async () => {
    if (!invoiceId) {
      toast.error('Select a sales invoice')
      return
    }
    if (!selected.length) {
      toast.error('Select at least one line to return')
      return
    }
    setSaving(true)
    try {
      const created = await salesApi.createReturn({
        salesInvoiceId: invoiceId,
        returnDate,
        notes: notes || undefined,
        items: selected.map((l) => ({
          productId: l.productId,
          quantity: l.quantity,
          rate: l.rate,
        })),
      })
      toast.success('Sales return created as draft')
      navigate(`/sales/returns/${created.id}`)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to create sales return'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs="Sales returns"
        title="Create sales return"
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/sales/returns">Cancel</Link>
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving ? 'Saving…' : 'Create draft return'}
            </Button>
          </>
        }
      />

      <Card>
        <CardContent className="grid gap-4 p-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Sales invoice</Label>
            <Select value={invoiceId} onValueChange={setInvoiceId}>
              <SelectTrigger>
                {invoiceId
                  ? String(invoiceOptions.find((row) => String(row.id) === invoiceId)?.invoiceNumber ?? invoiceId)
                  : 'Select invoice'}
              </SelectTrigger>
              <SelectContent>
                {invoiceOptions.map((row) => (
                  <SelectItem key={String(row.id)} value={String(row.id)}>
                    {String(row.invoiceNumber)} · {formatMoney(row.grandTotal)} · {String(row.status)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Return date</Label>
            <Input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
        </CardContent>
      </Card>

      <ReturnLinesEditor
        lines={lines}
        loading={!!invoiceId && invoice.isLoading}
        emptyMessage={invoiceId ? 'No returnable product lines on this invoice.' : 'Select an invoice to load lines.'}
        onChange={setLines}
        total={total}
      />
    </div>
  )
}

export function SalesReturnDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const ret = useQuery({
    queryKey: ['sales-return', id],
    queryFn: () => salesApi.getReturn(id),
    enabled: !!id,
  })
  const customer = useQuery({
    queryKey: ['customers', ret.data?.customerId],
    queryFn: () => customerApi.get(String(ret.data?.customerId)),
    enabled: !!ret.data?.customerId,
  })
  const products = useQuery({ queryKey: ['products', 'all'], queryFn: () => productApi.listAll() })
  const nameById = useMemo(() => new Map((products.data ?? []).map((p) => [p.id, p.name])), [products.data])

  const confirm = async () => {
    setBusy(true)
    try {
      await salesApi.confirmReturn(id)
      await queryClient.invalidateQueries({ queryKey: ['sales-return', id] })
      await queryClient.invalidateQueries({ queryKey: ['returns'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success('Sales return confirmed')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to confirm return'))
    } finally {
      setBusy(false)
    }
  }

  const issueCreditNote = () => {
    if (!ret.data) return
    navigate(
      `/sales/credit-notes/new?returnId=${id}&invoiceId=${ret.data.salesInvoiceId}&customerId=${ret.data.customerId}&amount=${ret.data.grandTotal}`,
    )
  }

  if (ret.isLoading) return <Skeleton className="h-48 w-full" />
  if (!ret.data) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-rose-600">Sales return not found.</CardContent>
      </Card>
    )
  }

  const status = String(ret.data.status ?? 'DRAFT')
  const isDraft = status === 'DRAFT'
  const items = (ret.data.items as Array<Record<string, unknown>> | undefined) ?? []

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs="Sales returns"
        title={String(ret.data.returnNumber ?? 'Sales return')}
        actions={
          <>
            <Badge variant={status === 'CONFIRMED' ? 'success' : status === 'CANCELLED' ? 'danger' : 'warning'}>
              {status}
            </Badge>
            {isDraft ? (
              <Button onClick={confirm} disabled={busy}>
                {busy ? 'Confirming…' : 'Confirm return'}
              </Button>
            ) : null}
            {status === 'CONFIRMED' ? (
              <Button variant="outline" onClick={issueCreditNote}>
                Issue credit note
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link to="/sales/returns">Back to list</Link>
            </Button>
          </>
        }
      />

      <DocumentSummaryCard
        title="Return summary"
        documentNumber={String(ret.data.returnNumber ?? '—')}
        status={status}
        statusVariant={status === 'CONFIRMED' ? 'success' : status === 'CANCELLED' ? 'danger' : 'warning'}
        notes={ret.data.notes ? String(ret.data.notes) : undefined}
        fields={[
          {
            key: 'customer',
            label: 'Customer',
            icon: UserRound,
            iconTone: 'violet',
            value: customer.data ? <PartySelectLabel party={customer.data} /> : String(ret.data.customerId ?? '—'),
          },
          {
            key: 'invoice',
            label: 'Sales invoice',
            icon: FileText,
            iconTone: 'blue',
            value: (
              <Link className="text-teal-700 hover:underline" to={`/sales/invoices/${ret.data.salesInvoiceId}`}>
                Open invoice
              </Link>
            ),
          },
          { key: 'date', label: 'Return date', icon: CalendarDays, iconTone: 'amber', value: String(ret.data.returnDate ?? '—') },
          { key: 'total', label: 'Total', icon: Package, iconTone: 'teal', value: formatMoney(ret.data.grandTotal) },
        ]}
      />

      <Card>
        <CardContent className="p-0">
          <Table>
            <thead>
              <tr className="border-b text-left text-xs uppercase text-slate-500">
                <th className="p-3">Product</th>
                <th className="p-3">Qty</th>
                <th className="p-3">Rate</th>
                <th className="p-3">Line total</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={String(item.id)} className="border-b text-sm">
                  <td className="p-3">{nameById.get(String(item.productId)) ?? String(item.productId)}</td>
                  <td className="p-3">{String(item.quantity)}</td>
                  <td className="p-3">{formatMoney(item.rate)}</td>
                  <td className="p-3">{formatMoney(item.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

/* ─── Credit Note ──────────────────────────────────────────────────────── */

export function CreateCreditNotePage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [customerId, setCustomerId] = useState(params.get('customerId') ?? '')
  const [salesInvoiceId, setSalesInvoiceId] = useState(params.get('invoiceId') ?? '')
  const [salesReturnId, setSalesReturnId] = useState(params.get('returnId') ?? '')
  const [creditNoteDate, setCreditNoteDate] = useState(todayIso())
  const [amount, setAmount] = useState(Number(params.get('amount') ?? 0))
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const customers = useQuery({
    queryKey: ['customers', 'all'],
    queryFn: () => customerApi.listAll({ size: 200 }),
  })
  const invoices = useQuery({
    queryKey: ['invoices', 'for-credit-notes'],
    queryFn: () => salesApi.listInvoices({ size: 100 }),
  })
  const returns = useQuery({
    queryKey: ['returns', 'for-credit-notes'],
    queryFn: () => salesApi.listReturns({ size: 100 }),
  })

  useEffect(() => {
    if (!salesReturnId) return
    const row = (returns.data?.content ?? []).find((r) => String(r.id) === salesReturnId)
    if (!row) return
    if (!customerId && row.customerId) setCustomerId(String(row.customerId))
    if (!salesInvoiceId && row.salesInvoiceId) setSalesInvoiceId(String(row.salesInvoiceId))
    if (!amount && row.grandTotal != null) setAmount(Number(row.grandTotal))
  }, [salesReturnId, returns.data, customerId, salesInvoiceId, amount])

  useEffect(() => {
    if (!salesInvoiceId || salesReturnId) return
    const row = (invoices.data?.content ?? []).find((r) => String(r.id) === salesInvoiceId)
    if (!row) return
    if (!customerId && row.customerId) setCustomerId(String(row.customerId))
    if (!amount && row.grandTotal != null) setAmount(Number(row.grandTotal))
  }, [salesInvoiceId, salesReturnId, invoices.data, customerId, amount])

  const submit = async () => {
    if (!customerId) {
      toast.error('Customer is required')
      return
    }
    if (!salesReturnId && !salesInvoiceId) {
      toast.error('Link a sales return or sales invoice')
      return
    }
    if (!(amount >= 0)) {
      toast.error('Enter a valid amount')
      return
    }
    setSaving(true)
    try {
      const created = await salesApi.createCreditNote({
        customerId,
        salesReturnId: salesReturnId || undefined,
        salesInvoiceId: salesInvoiceId || undefined,
        creditNoteDate,
        amount,
        notes: notes || undefined,
      })
      toast.success('Credit note issued')
      navigate(`/sales/credit-notes/${created.id}`)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to create credit note'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs="Credit notes"
        title="Issue credit note"
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/sales/credit-notes">Cancel</Link>
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving ? 'Issuing…' : 'Issue credit note'}
            </Button>
          </>
        }
      />
      <Card>
        <CardContent className="grid gap-4 p-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Customer</Label>
            <Select value={customerId} onValueChange={setCustomerId}>
              <SelectTrigger>
                {customerId
                  ? customerLabel(customers.data?.find((c) => c.id === customerId) ?? { id: customerId })
                  : 'Select customer'}
              </SelectTrigger>
              <SelectContent>
                {(customers.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    <PartySelectLabel party={c} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Sales return (optional)</Label>
            <Select value={salesReturnId || '__none__'} onValueChange={(v) => setSalesReturnId(v === '__none__' ? '' : v)}>
              <SelectTrigger>
                {salesReturnId
                  ? String((returns.data?.content ?? []).find((r) => String(r.id) === salesReturnId)?.returnNumber ?? salesReturnId)
                  : 'None'}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None</SelectItem>
                {(returns.data?.content ?? []).map((row) => (
                  <SelectItem key={String(row.id)} value={String(row.id)}>
                    {String(row.returnNumber)} · {formatMoney(row.grandTotal)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Sales invoice (optional)</Label>
            <Select
              value={salesInvoiceId || '__none__'}
              onValueChange={(v) => setSalesInvoiceId(v === '__none__' ? '' : v)}
            >
              <SelectTrigger>
                {salesInvoiceId
                  ? String(
                      (invoices.data?.content ?? []).find((r) => String(r.id) === salesInvoiceId)?.invoiceNumber ??
                        salesInvoiceId,
                    )
                  : 'None'}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None</SelectItem>
                {(invoices.data?.content ?? []).map((row) => (
                  <SelectItem key={String(row.id)} value={String(row.id)}>
                    {String(row.invoiceNumber)} · {formatMoney(row.grandTotal)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Credit note date</Label>
            <Input type="date" value={creditNoteDate} onChange={(e) => setCreditNoteDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Amount</Label>
            <NumberInput value={amount} onValueChange={(v) => setAmount(Number(v ?? 0))} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export function CreditNoteDetailPage() {
  const { id = '' } = useParams()
  const note = useQuery({
    queryKey: ['credit-note', id],
    queryFn: () => salesApi.getCreditNote(id),
    enabled: !!id,
  })
  const customer = useQuery({
    queryKey: ['customers', note.data?.customerId],
    queryFn: () => customerApi.get(String(note.data?.customerId)),
    enabled: !!note.data?.customerId,
  })

  if (note.isLoading) return <Skeleton className="h-48 w-full" />
  if (!note.data) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-rose-600">Credit note not found.</CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs="Credit notes"
        title={String(note.data.creditNoteNumber ?? 'Credit note')}
        actions={
          <>
            <Badge>{String(note.data.status ?? 'ISSUED')}</Badge>
            <Button variant="outline" asChild>
              <Link to="/sales/credit-notes">Back to list</Link>
            </Button>
          </>
        }
      />
      <DocumentSummaryCard
        title="Credit note"
        documentNumber={String(note.data.creditNoteNumber ?? '—')}
        status={String(note.data.status ?? 'ISSUED')}
        notes={note.data.notes ? String(note.data.notes) : undefined}
        fields={[
          {
            key: 'customer',
            label: 'Customer',
            icon: UserRound,
            iconTone: 'violet',
            value: customer.data ? <PartySelectLabel party={customer.data} /> : String(note.data.customerId ?? '—'),
          },
          {
            key: 'invoice',
            label: 'Sales invoice',
            icon: FileText,
            iconTone: 'blue',
            value: note.data.salesInvoiceId ? (
              <Link className="text-teal-700 hover:underline" to={`/sales/invoices/${note.data.salesInvoiceId}`}>
                Open invoice
              </Link>
            ) : (
              '—'
            ),
          },
          {
            key: 'return',
            label: 'Sales return',
            icon: RotateCcw,
            iconTone: 'amber',
            value: note.data.salesReturnId ? (
              <Link className="text-teal-700 hover:underline" to={`/sales/returns/${note.data.salesReturnId}`}>
                Open return
              </Link>
            ) : (
              '—'
            ),
          },
          { key: 'date', label: 'Date', icon: CalendarDays, iconTone: 'slate', value: String(note.data.creditNoteDate ?? '—') },
          { key: 'amount', label: 'Amount', icon: Package, iconTone: 'teal', value: formatMoney(note.data.amount) },
        ]}
      />
    </div>
  )
}

/* ─── Purchase Return ──────────────────────────────────────────────────── */

export function CreatePurchaseReturnPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [invoiceId, setInvoiceId] = useState(params.get('invoiceId') ?? '')
  const [returnDate, setReturnDate] = useState(todayIso())
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<ReturnLine[]>([])
  const [saving, setSaving] = useState(false)

  const invoices = useQuery({
    queryKey: ['purchase-invoices', 'for-returns'],
    queryFn: () => purchaseApi.listInvoices({ size: 100 }),
  })
  const invoice = useQuery({
    queryKey: ['purchase-invoice', invoiceId],
    queryFn: () => purchaseApi.getInvoice(invoiceId),
    enabled: !!invoiceId,
  })
  const products = useQuery({ queryKey: ['products', 'all'], queryFn: () => productApi.listAll() })

  useEffect(() => {
    const items = (invoice.data?.items as Array<Record<string, unknown>> | undefined) ?? []
    if (!items.length) {
      setLines([])
      return
    }
    const nameById = new Map((products.data ?? []).map((p) => [p.id, p.name]))
    setLines(
      items
        .filter((item) => item.productId)
        .map((item) => ({
          productId: String(item.productId),
          productName: String(item.productName ?? nameById.get(String(item.productId)) ?? item.productId),
          quantity: Number(item.quantity ?? 0),
          maxQuantity: Number(item.quantity ?? 0),
          rate: Number(item.rate ?? 0),
          selected: true,
        })),
    )
  }, [invoice.data, products.data])

  const selected = lines.filter((l) => l.selected && l.quantity > 0)
  const total = selected.reduce((sum, l) => sum + lineTotal(l.quantity, l.rate), 0)
  const invoiceOptions = (invoices.data?.content ?? []).filter((row) => String(row.status) !== 'CANCELLED')

  const submit = async () => {
    if (!invoiceId) {
      toast.error('Select a purchase invoice')
      return
    }
    if (!selected.length) {
      toast.error('Select at least one line to return')
      return
    }
    setSaving(true)
    try {
      const created = await purchaseApi.createReturn({
        purchaseInvoiceId: invoiceId,
        returnDate,
        notes: notes || undefined,
        items: selected.map((l) => ({
          productId: l.productId,
          quantity: l.quantity,
          rate: l.rate,
        })),
      })
      toast.success('Purchase return created as draft')
      navigate(`/purchases/returns/${created.id}`)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to create purchase return'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs="Purchase returns"
        title="Create purchase return"
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/purchases/returns">Cancel</Link>
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving ? 'Saving…' : 'Create draft return'}
            </Button>
          </>
        }
      />
      <Card>
        <CardContent className="grid gap-4 p-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Purchase invoice</Label>
            <Select value={invoiceId} onValueChange={setInvoiceId}>
              <SelectTrigger>
                {invoiceId
                  ? String(invoiceOptions.find((row) => String(row.id) === invoiceId)?.invoiceNumber ?? invoiceId)
                  : 'Select invoice'}
              </SelectTrigger>
              <SelectContent>
                {invoiceOptions.map((row) => (
                  <SelectItem key={String(row.id)} value={String(row.id)}>
                    {String(row.invoiceNumber)} · {formatMoney(row.grandTotal)} · {String(row.status)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Return date</Label>
            <Input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
        </CardContent>
      </Card>
      <ReturnLinesEditor
        lines={lines}
        loading={!!invoiceId && invoice.isLoading}
        emptyMessage={invoiceId ? 'No returnable lines on this invoice.' : 'Select an invoice to load lines.'}
        onChange={setLines}
        total={total}
      />
    </div>
  )
}

export function PurchaseReturnDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const ret = useQuery({
    queryKey: ['purchase-return', id],
    queryFn: () => purchaseApi.getReturn(id),
    enabled: !!id,
  })
  const supplier = useQuery({
    queryKey: ['suppliers', ret.data?.supplierId],
    queryFn: () => supplierApi.get(String(ret.data?.supplierId)),
    enabled: !!ret.data?.supplierId,
  })
  const products = useQuery({ queryKey: ['products', 'all'], queryFn: () => productApi.listAll() })
  const nameById = useMemo(() => new Map((products.data ?? []).map((p) => [p.id, p.name])), [products.data])

  const confirm = async () => {
    setBusy(true)
    try {
      await purchaseApi.confirmReturn(id)
      await queryClient.invalidateQueries({ queryKey: ['purchase-return', id] })
      await queryClient.invalidateQueries({ queryKey: ['purchase-returns'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success('Purchase return confirmed')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to confirm return'))
    } finally {
      setBusy(false)
    }
  }

  if (ret.isLoading) return <Skeleton className="h-48 w-full" />
  if (!ret.data) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-rose-600">Purchase return not found.</CardContent>
      </Card>
    )
  }

  const status = String(ret.data.status ?? 'DRAFT')
  const items = (ret.data.items as Array<Record<string, unknown>> | undefined) ?? []

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs="Purchase returns"
        title={String(ret.data.returnNumber ?? 'Purchase return')}
        actions={
          <>
            <Badge variant={status === 'CONFIRMED' ? 'success' : status === 'CANCELLED' ? 'danger' : 'warning'}>
              {status}
            </Badge>
            {status === 'DRAFT' ? (
              <Button onClick={confirm} disabled={busy}>
                {busy ? 'Confirming…' : 'Confirm return'}
              </Button>
            ) : null}
            {status === 'CONFIRMED' ? (
              <Button
                variant="outline"
                onClick={() =>
                  navigate(
                    `/purchases/debit-notes/new?returnId=${id}&invoiceId=${ret.data.purchaseInvoiceId}&supplierId=${ret.data.supplierId}&amount=${ret.data.grandTotal}`,
                  )
                }
              >
                Issue debit note
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link to="/purchases/returns">Back to list</Link>
            </Button>
          </>
        }
      />
      <DocumentSummaryCard
        title="Return summary"
        documentNumber={String(ret.data.returnNumber ?? '—')}
        status={status}
        statusVariant={status === 'CONFIRMED' ? 'success' : status === 'CANCELLED' ? 'danger' : 'warning'}
        notes={ret.data.notes ? String(ret.data.notes) : undefined}
        fields={[
          {
            key: 'supplier',
            label: 'Supplier',
            icon: UserRound,
            iconTone: 'violet',
            value: supplier.data ? <PartySelectLabel party={supplier.data} /> : String(ret.data.supplierId ?? '—'),
          },
          {
            key: 'invoice',
            label: 'Purchase invoice',
            icon: FileText,
            iconTone: 'blue',
            value: (
              <Link className="text-teal-700 hover:underline" to={`/purchases/invoices/${ret.data.purchaseInvoiceId}`}>
                Open invoice
              </Link>
            ),
          },
          { key: 'date', label: 'Return date', icon: CalendarDays, iconTone: 'amber', value: String(ret.data.returnDate ?? '—') },
          { key: 'total', label: 'Total', icon: Package, iconTone: 'teal', value: formatMoney(ret.data.grandTotal) },
        ]}
      />
      <Card>
        <CardContent className="p-0">
          <Table>
            <thead>
              <tr className="border-b text-left text-xs uppercase text-slate-500">
                <th className="p-3">Product</th>
                <th className="p-3">Qty</th>
                <th className="p-3">Rate</th>
                <th className="p-3">Line total</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={String(item.id)} className="border-b text-sm">
                  <td className="p-3">{nameById.get(String(item.productId)) ?? String(item.productId)}</td>
                  <td className="p-3">{String(item.quantity)}</td>
                  <td className="p-3">{formatMoney(item.rate)}</td>
                  <td className="p-3">{formatMoney(item.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

/* ─── Debit Note ───────────────────────────────────────────────────────── */

export function CreateDebitNotePage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [supplierId, setSupplierId] = useState(params.get('supplierId') ?? '')
  const [purchaseInvoiceId, setPurchaseInvoiceId] = useState(params.get('invoiceId') ?? '')
  const [purchaseReturnId, setPurchaseReturnId] = useState(params.get('returnId') ?? '')
  const [debitNoteDate, setDebitNoteDate] = useState(todayIso())
  const [amount, setAmount] = useState(Number(params.get('amount') ?? 0))
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const suppliers = useQuery({
    queryKey: ['suppliers', 'all'],
    queryFn: () => supplierApi.listAll({ size: 200 }),
  })
  const invoices = useQuery({
    queryKey: ['purchase-invoices', 'for-debit-notes'],
    queryFn: () => purchaseApi.listInvoices({ size: 100 }),
  })
  const returns = useQuery({
    queryKey: ['purchase-returns', 'for-debit-notes'],
    queryFn: () => purchaseApi.listReturns({ size: 100 }),
  })

  const submit = async () => {
    if (!purchaseReturnId && !purchaseInvoiceId) {
      toast.error('Link a purchase return or purchase invoice')
      return
    }
    setSaving(true)
    try {
      const created = await purchaseApi.createDebitNote({
        supplierId: supplierId || undefined,
        purchaseReturnId: purchaseReturnId || undefined,
        purchaseInvoiceId: purchaseInvoiceId || undefined,
        debitNoteDate,
        amount: amount || undefined,
        notes: notes || undefined,
      })
      toast.success('Debit note issued')
      navigate(`/purchases/debit-notes/${created.id}`)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Unable to create debit note'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs="Debit notes"
        title="Issue debit note"
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/purchases/debit-notes">Cancel</Link>
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving ? 'Issuing…' : 'Issue debit note'}
            </Button>
          </>
        }
      />
      <Card>
        <CardContent className="grid gap-4 p-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Supplier (optional if linked)</Label>
            <Select value={supplierId || '__none__'} onValueChange={(v) => setSupplierId(v === '__none__' ? '' : v)}>
              <SelectTrigger>
                {supplierId
                  ? supplierLabel(suppliers.data?.find((s) => s.id === supplierId) ?? { id: supplierId })
                  : 'Infer from document'}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Infer from document</SelectItem>
                {(suppliers.data ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    <PartySelectLabel party={s} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Purchase return</Label>
            <Select
              value={purchaseReturnId || '__none__'}
              onValueChange={(v) => setPurchaseReturnId(v === '__none__' ? '' : v)}
            >
              <SelectTrigger>
                {purchaseReturnId
                  ? String(
                      (returns.data?.content ?? []).find((r) => String(r.id) === purchaseReturnId)?.returnNumber ??
                        purchaseReturnId,
                    )
                  : 'None'}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None</SelectItem>
                {(returns.data?.content ?? []).map((row) => (
                  <SelectItem key={String(row.id)} value={String(row.id)}>
                    {String(row.returnNumber)} · {formatMoney(row.grandTotal)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Purchase invoice</Label>
            <Select
              value={purchaseInvoiceId || '__none__'}
              onValueChange={(v) => setPurchaseInvoiceId(v === '__none__' ? '' : v)}
            >
              <SelectTrigger>
                {purchaseInvoiceId
                  ? String(
                      (invoices.data?.content ?? []).find((r) => String(r.id) === purchaseInvoiceId)?.invoiceNumber ??
                        purchaseInvoiceId,
                    )
                  : 'None'}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None</SelectItem>
                {(invoices.data?.content ?? []).map((row) => (
                  <SelectItem key={String(row.id)} value={String(row.id)}>
                    {String(row.invoiceNumber)} · {formatMoney(row.grandTotal)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Debit note date</Label>
            <Input type="date" value={debitNoteDate} onChange={(e) => setDebitNoteDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Amount (optional — inferred if blank)</Label>
            <NumberInput value={amount} onValueChange={(v) => setAmount(Number(v ?? 0))} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export function DebitNoteDetailPage() {
  const { id = '' } = useParams()
  const note = useQuery({
    queryKey: ['debit-note', id],
    queryFn: () => purchaseApi.getDebitNote(id),
    enabled: !!id,
  })
  const supplier = useQuery({
    queryKey: ['suppliers', note.data?.supplierId],
    queryFn: () => supplierApi.get(String(note.data?.supplierId)),
    enabled: !!note.data?.supplierId,
  })

  if (note.isLoading) return <Skeleton className="h-48 w-full" />
  if (!note.data) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-rose-600">Debit note not found.</CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs="Debit notes"
        title={String(note.data.debitNoteNumber ?? 'Debit note')}
        actions={
          <>
            <Badge>{String(note.data.status ?? 'ISSUED')}</Badge>
            <Button variant="outline" asChild>
              <Link to="/purchases/debit-notes">Back to list</Link>
            </Button>
          </>
        }
      />
      <DocumentSummaryCard
        title="Debit note"
        documentNumber={String(note.data.debitNoteNumber ?? '—')}
        status={String(note.data.status ?? 'ISSUED')}
        notes={note.data.notes ? String(note.data.notes) : undefined}
        fields={[
          {
            key: 'supplier',
            label: 'Supplier',
            icon: UserRound,
            iconTone: 'violet',
            value: supplier.data ? <PartySelectLabel party={supplier.data} /> : String(note.data.supplierId ?? '—'),
          },
          {
            key: 'invoice',
            label: 'Purchase invoice',
            icon: FileText,
            iconTone: 'blue',
            value: note.data.purchaseInvoiceId ? (
              <Link className="text-teal-700 hover:underline" to={`/purchases/invoices/${note.data.purchaseInvoiceId}`}>
                Open invoice
              </Link>
            ) : (
              '—'
            ),
          },
          {
            key: 'return',
            label: 'Purchase return',
            icon: RotateCcw,
            iconTone: 'amber',
            value: note.data.purchaseReturnId ? (
              <Link className="text-teal-700 hover:underline" to={`/purchases/returns/${note.data.purchaseReturnId}`}>
                Open return
              </Link>
            ) : (
              '—'
            ),
          },
          { key: 'date', label: 'Date', icon: CalendarDays, iconTone: 'slate', value: String(note.data.debitNoteDate ?? '—') },
          { key: 'amount', label: 'Amount', icon: Package, iconTone: 'teal', value: formatMoney(note.data.amount) },
        ]}
      />
    </div>
  )
}

/* ─── Shared lines editor ──────────────────────────────────────────────── */

function ReturnLinesEditor({
  lines,
  loading,
  emptyMessage,
  onChange,
  total,
}: {
  lines: ReturnLine[]
  loading?: boolean
  emptyMessage: string
  onChange: (lines: ReturnLine[]) => void
  total: number
}) {
  if (loading) return <Skeleton className="h-40 w-full" />
  if (!lines.length) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-slate-500">{emptyMessage}</CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Return lines</h3>
          <p className="text-sm text-slate-600">
            Total <span className="font-semibold text-slate-900">{formatMoney(total)}</span>
          </p>
        </div>
        <Table>
          <thead>
            <tr className="border-b text-left text-xs uppercase text-slate-500">
              <th className="p-2">Include</th>
              <th className="p-2">Product</th>
              <th className="p-2">Qty</th>
              <th className="p-2">Rate</th>
              <th className="p-2">Line total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={line.productId} className="border-b text-sm">
                <td className="p-2">
                  <input
                    type="checkbox"
                    checked={line.selected}
                    onChange={(e) => {
                      const next = [...lines]
                      next[index] = { ...line, selected: e.target.checked }
                      onChange(next)
                    }}
                  />
                </td>
                <td className="p-2">{line.productName}</td>
                <td className="p-2">
                  <NumberInput
                    className="w-28"
                    value={line.quantity}
                    disabled={!line.selected}
                    onValueChange={(v) => {
                      const qty = Math.min(line.maxQuantity, Math.max(0, Number(v ?? 0)))
                      const next = [...lines]
                      next[index] = { ...line, quantity: qty }
                      onChange(next)
                    }}
                  />
                </td>
                <td className="p-2">{formatMoney(line.rate)}</td>
                <td className="p-2">{formatMoney(lineTotal(line.quantity, line.rate))}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </CardContent>
    </Card>
  )
}
