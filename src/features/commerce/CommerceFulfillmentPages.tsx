import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { NavLink, Route, Routes } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/PageChrome'
import { Button, Card, CardContent, Input, Label, Skeleton } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { commerceApi, retailApi } from '@/services/api'
import { CommerceModuleGate } from './CommerceModuleGate'

const tabs = [
  { to: '/commerce/fulfillment', end: true, label: 'Dashboard' },
  { to: '/commerce/fulfillment/picking', label: 'Picking' },
  { to: '/commerce/fulfillment/packing', label: 'Packing' },
  { to: '/commerce/fulfillment/pickup', label: 'Pickup' },
  { to: '/commerce/fulfillment/delivery', label: 'Delivery' },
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
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Pending', dashboard.data.pendingAcceptance],
            ['Picking', dashboard.data.picking],
            ['Packing', dashboard.data.packing],
            ['Ready', dashboard.data.ready],
            ['Delivery', dashboard.data.delivery],
            ['Pickup', dashboard.data.pickup],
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

function QueuePage({ status, actionLabel, onAction }: {
  status: string
  actionLabel: string
  onAction: (id: string) => Promise<unknown>
}) {
  const [storeId, setStoreId] = useState('')
  const queryClient = useQueryClient()
  const orders = useQuery({
    queryKey: ['fulfillment', 'orders', storeId, status],
    queryFn: () => commerceApi.fulfillment.listOrders(storeId, status),
    enabled: !!storeId,
  })
  const action = useMutation({
    mutationFn: onAction,
    onSuccess: () => {
      toast.success('Updated')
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
                  <p className="text-slate-500">{o.subStatus ?? o.status}</p>
                </div>
                <Button size="sm" disabled={action.isPending} onClick={() => action.mutate(o.id)}>
                  {actionLabel}
                </Button>
              </div>
            ))}
            {!orders.data?.length && <p className="text-sm text-slate-500">Queue empty.</p>}
          </CardContent>
        </Card>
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
            actionLabel="Complete pick"
            onAction={(id) => commerceApi.fulfillment.completePicking(id)}
          />
        }
      />
      <Route
        path="packing"
        element={
          <QueuePage
            status="PACKING"
            actionLabel="Complete pack"
            onAction={(id) => commerceApi.fulfillment.completePacking(id)}
          />
        }
      />
      <Route
        path="pickup"
        element={
          <QueuePage
            status="READY"
            actionLabel="Verify pickup"
            onAction={(id) => commerceApi.fulfillment.verifyPickup(id)}
          />
        }
      />
      <Route
        path="delivery"
        element={
          <QueuePage
            status="FULFILLING"
            actionLabel="Mark delivered"
            onAction={(id) => commerceApi.fulfillment.markDelivered(id)}
          />
        }
      />
    </Routes>
  )
}
