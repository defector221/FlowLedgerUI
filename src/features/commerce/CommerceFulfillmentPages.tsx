import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { NavLink, Route, Routes, Link } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/PageChrome'
import { Button, Card, CardContent, Input, Label, Skeleton } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { commerceApi, retailApi } from '@/services/api'
import { CommerceModuleGate } from './CommerceModuleGate'
import { todayIso } from '@/lib/dates'

const tabs = [
  { to: '/commerce/fulfillment', end: true, label: 'Dashboard' },
  { to: '/commerce/fulfillment/picking', label: 'Picking' },
  { to: '/commerce/fulfillment/packing', label: 'Packing' },
  { to: '/commerce/fulfillment/pickup', label: 'Pickup' },
  { to: '/commerce/fulfillment/delivery', label: 'Delivery' },
  { to: '/commerce/fulfillment/history', label: 'History' },
]

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <CommerceModuleGate title="Fulfillment">
      <div className="space-y-6">
        <PageHeader title="Fulfillment" subtitle="Accept orders, pick, pack, and hand off to customers or drivers" />
        <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-primary-50 text-primary-700 font-medium' : 'text-slate-600 hover:bg-slate-50'}`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
        {children}
      </div>
    </CommerceModuleGate>
  )
}

function StorePicker({ storeId, onStoreId }: { storeId: string; onStoreId: (id: string) => void }) {
  const stores = useQuery({ queryKey: ['retail', 'stores'], queryFn: () => retailApi.stores.list() })
  if (stores.isLoading) return <Skeleton className="h-10 w-64" />
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="store">Store</Label>
      <select
        id="store"
        className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        value={storeId}
        onChange={(e) => onStoreId(e.target.value)}
      >
        <option value="">Select store</option>
        {(stores.data ?? []).map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </div>
  )
}

function DashboardPage() {
  const [storeId, setStoreId] = useState('')
  const dashboard = useQuery({
    queryKey: ['fulfillment', 'dashboard', storeId],
    queryFn: () => commerceApi.fulfillment.dashboard(storeId),
    enabled: !!storeId,
  })
  const orders = useQuery({
    queryKey: ['fulfillment', 'orders', storeId, 'CREATED'],
    queryFn: () => commerceApi.fulfillment.listOrders(storeId, 'CREATED'),
    enabled: !!storeId,
  })
  const accept = useMutation({
    mutationFn: (id: string) => commerceApi.fulfillment.accept(id),
    onSuccess: () => {
      toast.success('Order accepted')
      void dashboard.refetch()
      void orders.refetch()
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Accept failed')),
  })

  return (
    <Layout>
      <StorePicker storeId={storeId} onStoreId={setStoreId} />
      {storeId && dashboard.data && (
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-7">
          {[
            ['Pending', dashboard.data.pendingAcceptance],
            ['Picking', dashboard.data.picking],
            ['Packing', dashboard.data.packing],
            ['Ready', dashboard.data.ready],
            ['Delivery', dashboard.data.delivery],
            ['Pickup', dashboard.data.pickup],
            ['Completed', dashboard.data.completed ?? 0],
          ].map(([label, count]) => (
            <Card key={label as string}>
              <CardContent className="p-4 text-center">
                <p className="text-2xl font-bold">{count as number}</p>
                <p className="text-xs text-slate-500">{label as string}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {storeId && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <h3 className="font-semibold">Awaiting acceptance</h3>
            {(orders.data ?? []).map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <div>
                  <p className="font-medium">{o.orderNumber}</p>
                  <p className="text-slate-500">{o.fulfillmentType}</p>
                </div>
                <Button size="sm" onClick={() => accept.mutate(o.id)}>
                  Accept
                </Button>
              </div>
            ))}
            {!orders.data?.length && <p className="text-sm text-slate-500">No pending orders.</p>}
          </CardContent>
        </Card>
      )}
    </Layout>
  )
}

function formatFulfillmentType(type: string) {
  return type.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatCompletedAt(iso?: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function formatQueueStatus(status: string, subStatus?: string | null) {
  if (status === 'PICKING') return 'Awaiting pick'
  if (status === 'PACKING') return 'Awaiting pack'
  if (status === 'READY') return 'Ready for handoff'
  if (status === 'FULFILLING') return subStatus?.replaceAll('_', ' ').toLowerCase() ?? 'In progress'
  if (subStatus && subStatus !== 'NONE') return subStatus.replaceAll('_', ' ').toLowerCase()
  return status.replaceAll('_', ' ').toLowerCase()
}

function QueuePage({
  status,
  fulfillmentTypes,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
}: {
  status: string
  fulfillmentTypes?: string
  primaryLabel: string
  onPrimary: (id: string) => Promise<unknown>
  secondaryLabel?: string
  onSecondary?: (id: string) => Promise<unknown>
}) {
  const [storeId, setStoreId] = useState('')
  const queryClient = useQueryClient()
  const orders = useQuery({
    queryKey: ['fulfillment', 'orders', storeId, status, fulfillmentTypes],
    queryFn: () => commerceApi.fulfillment.listOrders(storeId, status, fulfillmentTypes),
    enabled: !!storeId,
  })
  const primary = useMutation({
    mutationFn: onPrimary,
    onSuccess: () => {
      toast.success('Updated')
      void queryClient.invalidateQueries({ queryKey: ['fulfillment'] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Action failed')),
  })
  const secondary = useMutation({
    mutationFn: (id: string) => onSecondary?.(id) ?? Promise.resolve(),
    onSuccess: () => {
      toast.success('Started')
      void queryClient.invalidateQueries({ queryKey: ['fulfillment'] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Action failed')),
  })

  return (
    <Layout>
      <StorePicker storeId={storeId} onStoreId={setStoreId} />
      {storeId && (
        <Card>
          <CardContent className="space-y-3 p-4">
            {(orders.data ?? []).map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <div>
                  <p className="font-medium">{o.orderNumber}</p>
                  <p className="text-slate-500 capitalize">{formatQueueStatus(o.status, o.subStatus)}</p>
                </div>
                <div className="flex gap-2">
                  {secondaryLabel && onSecondary && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={secondary.isPending || primary.isPending}
                      onClick={() => secondary.mutate(o.id)}
                    >
                      {secondaryLabel}
                    </Button>
                  )}
                  <Button size="sm" disabled={primary.isPending} onClick={() => primary.mutate(o.id)}>
                    {primaryLabel}
                  </Button>
                </div>
              </div>
            ))}
            {!orders.data?.length && <p className="text-sm text-slate-500">Queue empty.</p>}
          </CardContent>
        </Card>
      )}
    </Layout>
  )
}

function DeliveryQueuePage() {
  const [storeId, setStoreId] = useState('')
  const queryClient = useQueryClient()
  const orders = useQuery({
    queryKey: ['fulfillment', 'orders', storeId, 'delivery'],
    queryFn: () =>
      commerceApi.fulfillment.listOrders(storeId, 'READY,FULFILLING', 'HOME_DELIVERY'),
    enabled: !!storeId,
  })
  const dispatch = useMutation({
    mutationFn: (id: string) => commerceApi.fulfillment.dispatchDelivery(id),
    onSuccess: () => {
      toast.success('Out for delivery')
      void queryClient.invalidateQueries({ queryKey: ['fulfillment'] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Dispatch failed')),
  })
  const deliver = useMutation({
    mutationFn: (id: string) => commerceApi.fulfillment.markDelivered(id),
    onSuccess: () => {
      toast.success('Delivered')
      void queryClient.invalidateQueries({ queryKey: ['fulfillment'] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Could not mark delivered')),
  })

  return (
    <Layout>
      <StorePicker storeId={storeId} onStoreId={setStoreId} />
      {storeId && (
        <Card>
          <CardContent className="space-y-3 p-4">
            {(orders.data ?? []).map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <div>
                  <p className="font-medium">{o.orderNumber}</p>
                  <p className="text-slate-500 capitalize">{formatQueueStatus(o.status, o.subStatus)}</p>
                </div>
                {o.status === 'READY' ? (
                  <Button
                    size="sm"
                    disabled={dispatch.isPending}
                    onClick={() => dispatch.mutate(o.id)}
                  >
                    Dispatch
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    disabled={deliver.isPending}
                    onClick={() => deliver.mutate(o.id)}
                  >
                    Mark delivered
                  </Button>
                )}
              </div>
            ))}
            {!orders.data?.length && <p className="text-sm text-slate-500">No delivery orders in queue.</p>}
          </CardContent>
        </Card>
      )}
    </Layout>
  )
}

function PickupQueuePage() {
  const [storeId, setStoreId] = useState('')
  const [collectCode, setCollectCode] = useState('')
  const queryClient = useQueryClient()
  const orders = useQuery({
    queryKey: ['fulfillment', 'orders', storeId, 'READY', 'pickup'],
    queryFn: () =>
      commerceApi.fulfillment.listOrders(storeId, 'READY', 'STORE_PICKUP,CLICK_AND_COLLECT'),
    enabled: !!storeId,
  })
  const verifyPickup = useMutation({
    mutationFn: (id: string) => commerceApi.fulfillment.verifyPickup(id),
    onSuccess: () => {
      toast.success('Pickup verified')
      void queryClient.invalidateQueries({ queryKey: ['fulfillment'] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Verify failed')),
  })
  const verifyCode = useMutation({
    mutationFn: (code: string) => commerceApi.fulfillment.verifyCollectCode(code),
    onSuccess: () => {
      toast.success('Collect code verified')
      setCollectCode('')
      void queryClient.invalidateQueries({ queryKey: ['fulfillment'] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Invalid code')),
  })

  return (
    <Layout>
      <StorePicker storeId={storeId} onStoreId={setStoreId} />
      {storeId && (
        <Card>
          <CardContent className="space-y-4 p-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-medium text-slate-800">Enter customer collect code</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Input
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6-digit code"
                  className="max-w-[10rem] font-mono text-lg tracking-widest"
                  value={collectCode}
                  onChange={(e) => setCollectCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <Button
                  size="sm"
                  disabled={collectCode.length !== 6 || verifyCode.isPending}
                  onClick={() => verifyCode.mutate(collectCode)}
                >
                  Verify code
                </Button>
              </div>
            </div>
            {(orders.data ?? []).map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <div>
                  <p className="font-medium">{o.orderNumber}</p>
                  <p className="text-slate-500 capitalize">
                    {formatQueueStatus(o.status, o.subStatus)} · {o.fulfillmentType.replaceAll('_', ' ').toLowerCase()}
                  </p>
                </div>
                {o.fulfillmentType === 'STORE_PICKUP' && (
                  <Button
                    size="sm"
                    disabled={verifyPickup.isPending}
                    onClick={() => verifyPickup.mutate(o.id)}
                  >
                    Verify pickup
                  </Button>
                )}
              </div>
            ))}
            {!orders.data?.length && <p className="text-sm text-slate-500">No pickup orders waiting.</p>}
          </CardContent>
        </Card>
      )}
    </Layout>
  )
}

const historyFilters = [
  { id: 'all', label: 'All', types: undefined },
  { id: 'delivery', label: 'Delivery', types: 'HOME_DELIVERY' },
  { id: 'pickup', label: 'Pickup', types: 'STORE_PICKUP,CLICK_AND_COLLECT' },
  { id: 'scan', label: 'Scan & Go', types: 'SCAN_AND_GO' },
] as const

function HistoryOrderRow({ orderId, summary }: { orderId: string; summary: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [returnOpen, setReturnOpen] = useState(false)
  const [notes, setNotes] = useState('')
  const [returnQty, setReturnQty] = useState<Record<string, number>>({})
  const queryClient = useQueryClient()
  const detail = useQuery({
    queryKey: ['fulfillment', 'order', orderId],
    queryFn: () => commerceApi.fulfillment.getOrder(orderId),
    enabled: open || returnOpen,
  })

  const processReturn = useMutation({
    mutationFn: () => {
      const lines = (detail.data?.lines ?? [])
        .filter((line) => (returnQty[line.id] ?? 0) > 0)
        .map((line) => ({ orderLineId: line.id, quantity: returnQty[line.id] ?? 0 }))
      return commerceApi.fulfillment.processReturn(orderId, {
        returnDate: todayIso(),
        notes: notes || undefined,
        lines,
      })
    },
    onSuccess: (result) => {
      toast.success(`Return ${result.returnNumber} confirmed — stock restocked`)
      setReturnOpen(false)
      setNotes('')
      setReturnQty({})
      void queryClient.invalidateQueries({ queryKey: ['fulfillment'] })
      void detail.refetch()
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Return failed')),
  })

  const canReturn =
    !!detail.data?.erpInvoiceId &&
    (detail.data?.lines ?? []).some((line) => Number(line.returnableQty) > 0)

  return (
    <div className="rounded border">
      <button
        type="button"
        className="flex w-full items-center justify-between p-3 text-left text-sm hover:bg-slate-50"
        onClick={() => setOpen((v) => !v)}
      >
        {summary}
        <span className="ml-2 shrink-0 text-xs text-slate-400">{open ? 'Hide items' : 'View items'}</span>
      </button>
      {open && (
        <div className="border-t bg-slate-50 px-3 py-2 text-sm">
          {detail.isLoading && <p className="text-slate-500">Loading items…</p>}
          {detail.isError && <p className="text-red-600">Could not load order items.</p>}
          {detail.data && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {detail.data.lines.length} item{detail.data.lines.length === 1 ? '' : 's'} ·{' '}
                  {detail.data.currency} {Number(detail.data.grandTotal).toFixed(2)}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {detail.data.erpInvoiceId ? (
                    <Button size="sm" variant="outline" asChild>
                      <Link to={`/sales/invoices/${detail.data.erpInvoiceId}`}>
                        Sales invoice{detail.data.erpInvoiceNumber ? ` · ${detail.data.erpInvoiceNumber}` : ''}
                      </Link>
                    </Button>
                  ) : detail.data.fulfillmentType === 'HOME_DELIVERY' ? (
                    <p className="text-xs text-amber-800">
                      No ERP invoice yet — created when the order is dispatched from the Delivery queue.
                    </p>
                  ) : (
                    <p className="text-xs text-amber-800">
                      No ERP invoice linked — invoice is created at pickup handoff or scan &amp; go exit.
                    </p>
                  )}
                  {detail.data.erpSalesOrderId && (
                    <Button size="sm" variant="ghost" asChild>
                      <Link to={`/sales/orders/${detail.data.erpSalesOrderId}`}>
                        Sales order{detail.data.erpSalesOrderNumber ? ` · ${detail.data.erpSalesOrderNumber}` : ''}
                      </Link>
                    </Button>
                  )}
                  {canReturn && (
                    <Button size="sm" variant="outline" onClick={() => setReturnOpen((v) => !v)}>
                      {returnOpen ? 'Cancel return' : 'Return items'}
                    </Button>
                  )}
                </div>
              </div>
              {returnOpen && (
                <div className="space-y-3 rounded border border-amber-200 bg-amber-50/50 p-3">
                  <p className="text-xs text-amber-900">
                    Select quantities to return. ERP sales return is created and stock is restocked on confirm.
                  </p>
                  <ul className="space-y-2">
                    {detail.data.lines
                      .filter((line) => Number(line.returnableQty) > 0)
                      .map((line) => (
                        <li key={line.id} className="flex items-center justify-between gap-2 text-sm">
                          <span className="font-medium">{line.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-500">
                              max {Number(line.returnableQty)}
                            </span>
                            <Input
                              type="number"
                              min={0}
                              max={Number(line.returnableQty)}
                              className="h-8 w-20"
                              value={returnQty[line.id] ?? 0}
                              onChange={(e) =>
                                setReturnQty((prev) => ({
                                  ...prev,
                                  [line.id]: Math.min(
                                    Number(line.returnableQty),
                                    Math.max(0, Number(e.target.value) || 0),
                                  ),
                                }))
                              }
                            />
                          </div>
                        </li>
                      ))}
                  </ul>
                  <Input
                    placeholder="Return notes (optional)"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                  <Button
                    size="sm"
                    disabled={processReturn.isPending}
                    onClick={() => processReturn.mutate()}
                  >
                    Confirm return
                  </Button>
                </div>
              )}
              <ul className="divide-y divide-slate-200 rounded border border-slate-200 bg-white">
                {detail.data.lines.map((line) => (
                  <li key={line.id} className="flex items-center justify-between px-3 py-2">
                    <div>
                      <p className="font-medium text-slate-800">{line.name}</p>
                      {line.sku && <p className="text-xs text-slate-500">SKU {line.sku}</p>}
                    </div>
                    <div className="text-right text-slate-600">
                      <p>
                        × {Number(line.quantity)}
                        {Number(line.returnableQty) < Number(line.quantity) && (
                          <span className="ml-1 text-xs text-amber-700">
                            ({Number(line.returnableQty)} returnable)
                          </span>
                        )}
                      </p>
                      <p className="text-xs">{Number(line.lineTotal).toFixed(2)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function HistoryPage() {
  const [storeId, setStoreId] = useState('')
  const [filter, setFilter] = useState<(typeof historyFilters)[number]['id']>('all')
  const activeFilter = historyFilters.find((f) => f.id === filter) ?? historyFilters[0]
  const orders = useQuery({
    queryKey: ['fulfillment', 'orders', storeId, 'COMPLETED', activeFilter.types],
    queryFn: () => commerceApi.fulfillment.listOrders(storeId, 'COMPLETED', activeFilter.types),
    enabled: !!storeId,
  })

  return (
    <Layout>
      <StorePicker storeId={storeId} onStoreId={setStoreId} />
      {storeId && (
        <>
          <div className="flex flex-wrap gap-2">
            {historyFilters.map((f) => (
              <Button
                key={f.id}
                size="sm"
                variant={filter === f.id ? 'default' : 'outline'}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </Button>
            ))}
          </div>
          <Card>
            <CardContent className="space-y-3 p-4">
              <p className="text-sm text-slate-600">
                Completed deliveries, customer pickups, and scan &amp; go exits for this store.
              </p>
              {(orders.data ?? []).map((o) => (
                <HistoryOrderRow
                  key={o.id}
                  orderId={o.id}
                  summary={
                    <>
                      <div>
                        <p className="font-medium">{o.orderNumber}</p>
                        <p className="text-slate-500">
                          {formatFulfillmentType(o.fulfillmentType)} · {formatCompletedAt(o.completedAt)}
                        </p>
                      </div>
                    </>
                  }
                />
              ))}
              {!orders.data?.length && (
                <p className="text-sm text-slate-500">No completed orders yet for this filter.</p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </Layout>
  )
}

export function CommerceFulfillmentRoutes() {
  return (
    <Routes>
      <Route index element={<DashboardPage />} />
      <Route
        path="picking"
        element={
          <QueuePage
            status="PICKING"
            secondaryLabel="Start pick"
            onSecondary={(id) => commerceApi.fulfillment.startPicking(id)}
            primaryLabel="Complete pick"
            onPrimary={(id) => commerceApi.fulfillment.completePicking(id)}
          />
        }
      />
      <Route
        path="packing"
        element={
          <QueuePage
            status="PACKING"
            secondaryLabel="Start pack"
            onSecondary={(id) => commerceApi.fulfillment.startPacking(id)}
            primaryLabel="Complete pack"
            onPrimary={(id) => commerceApi.fulfillment.completePacking(id)}
          />
        }
      />
      <Route path="pickup" element={<PickupQueuePage />} />
      <Route path="delivery" element={<DeliveryQueuePage />} />
      <Route path="history" element={<HistoryPage />} />
    </Routes>
  )
}
