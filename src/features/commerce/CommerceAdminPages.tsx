import React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { NavLink, Route, Routes } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/PageChrome'
import { Button, Card, CardContent, Checkbox, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { commerceApi, retailApi } from '@/services/api'
import { CommerceModuleGate } from './CommerceModuleGate'

const tabs = [
  { to: '/commerce/admin', end: true, label: 'Overview' },
  { to: '/commerce/admin/capabilities', label: 'Capabilities' },
  { to: '/commerce/admin/integration', label: 'Integration' },
  { to: '/commerce/admin/stores', label: 'Store Commerce' },
  { to: '/commerce/admin/customers', label: 'Customers' },
]

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <CommerceModuleGate title="Commerce">
      <div className="space-y-6">
        <PageHeader title="Commerce" subtitle="Store commerce configuration and marketplace publication" />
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

function OverviewPage() {
  const query = useQuery({ queryKey: ['commerce', 'profile'], queryFn: () => commerceApi.merchant.profile() })
  if (query.isLoading) return <Skeleton className="h-32 w-full" />
  const p = query.data
  return (
    <Card>
      <CardContent className="space-y-2 p-6 text-sm">
        <p>
          Onboarding state: <strong>{p?.onboardingState}</strong>
        </p>
        <p>Merchant type: {p?.integration?.merchantType ?? '—'}</p>
        <p>Marketplace capability: {p?.capabilities?.supportsMarketplace ? 'Yes' : 'No'}</p>
      </CardContent>
    </Card>
  )
}

function CapabilitiesPage() {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['commerce', 'profile'], queryFn: () => commerceApi.merchant.profile() })
  const mutation = useMutation({
    mutationFn: (payload: Record<string, boolean>) => commerceApi.merchant.updateCapabilities(payload),
    onSuccess: () => {
      toast.success('Capabilities updated')
      void queryClient.invalidateQueries({ queryKey: ['commerce'] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Update failed')),
  })
  const caps = query.data?.capabilities
  if (query.isLoading || !caps) return <Skeleton className="h-32 w-full" />
  const toggle = (key: string, value: boolean) => mutation.mutate({ [key]: value })
  const fields = [
    ['supportsMarketplace', 'Marketplace'],
    ['supportsDelivery', 'Delivery'],
    ['supportsPickup', 'Pickup'],
    ['supportsClickCollect', 'Click & Collect'],
    ['supportsScanAndGo', 'Scan & Go'],
  ] as const
  return (
    <Card>
      <CardContent className="space-y-3 p-6">
        {fields.map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={(caps as Record<string, boolean>)[key]}
              onCheckedChange={(v) => toggle(key, Boolean(v))}
            />
            {label}
          </label>
        ))}
      </CardContent>
    </Card>
  )
}

function IntegrationPage() {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['commerce', 'profile'], queryFn: () => commerceApi.merchant.profile() })
  const mutation = useMutation({
    mutationFn: (configurationJson: string) =>
      commerceApi.merchant.updateIntegration({ configurationJson, status: 'ACTIVE' }),
    onSuccess: () => {
      toast.success('Integration updated')
      void queryClient.invalidateQueries({ queryKey: ['commerce'] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Update failed')),
  })
  const integration = query.data?.integration
  if (query.isLoading) return <Skeleton className="h-32 w-full" />
  return (
    <Card>
      <CardContent className="space-y-3 p-6">
        <p className="text-sm text-slate-600">
          Type: {integration?.merchantType} · Connector: {integration?.connectorType} · Health:{' '}
          {integration?.healthStatus}
        </p>
        <Label>Configuration JSON</Label>
        <Input
          defaultValue={integration?.configurationJson ?? '{}'}
          onBlur={(e) => mutation.mutate(e.target.value)}
        />
      </CardContent>
    </Card>
  )
}

function StoreCommercePage() {
  const queryClient = useQueryClient()
  const storesQuery = useQuery({ queryKey: ['retail', 'stores'], queryFn: () => retailApi.stores.list() })
  const [storeId, setStoreId] = React.useState('')
  const profileQuery = useQuery({
    queryKey: ['commerce', 'store', storeId],
    queryFn: () => commerceApi.stores.get(storeId),
    enabled: Boolean(storeId),
  })
  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => commerceApi.stores.update(storeId, payload),
    onSuccess: () => {
      toast.success('Store commerce updated')
      void queryClient.invalidateQueries({ queryKey: ['commerce', 'store', storeId] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Update failed')),
  })
  const publishMutation = useMutation({
    mutationFn: () => commerceApi.stores.publish(storeId),
    onSuccess: (r) => toast.success(`Published ${r.productsPublished} products`),
    onError: (e) => toast.error(getApiErrorMessage(e, 'Publish failed')),
  })
  const unpublishMutation = useMutation({
    mutationFn: () => commerceApi.stores.unpublish(storeId),
    onSuccess: () => toast.success('Store unpublished'),
    onError: (e) => toast.error(getApiErrorMessage(e, 'Unpublish failed')),
  })
  const profile = profileQuery.data
  return (
    <div className="space-y-4">
      <div className="max-w-md">
        <Label>Retail store</Label>
        <Select value={storeId} onValueChange={setStoreId}>
          <SelectTrigger>
            <SelectValue placeholder="Select store" />
          </SelectTrigger>
          <SelectContent>
            {(storesQuery.data ?? []).map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {profile ? (
        <Card>
          <CardContent className="space-y-3 p-6">
            {(
              [
                ['commerceEnabled', 'Enable Commerce'],
                ['publishedToMarketplace', 'Publish Store'],
                ['publishProducts', 'Publish Products'],
                ['publishInventory', 'Publish Inventory'],
                ['publishPrices', 'Publish Prices'],
                ['supportsDelivery', 'Delivery'],
                ['supportsPickup', 'Pickup'],
                ['supportsClickCollect', 'Click & Collect'],
                ['supportsScanAndGo', 'Scan & Go'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={Boolean(profile[key as keyof typeof profile])}
                  onCheckedChange={(v) => updateMutation.mutate({ [key]: Boolean(v) })}
                />
                {label}
              </label>
            ))}
            <div className="flex gap-2 pt-2">
              <Button onClick={() => publishMutation.mutate()} disabled={publishMutation.isPending}>
                Publish to Marketplace
              </Button>
              <Button variant="outline" onClick={() => unpublishMutation.mutate()} disabled={unpublishMutation.isPending}>
                Unpublish
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : storeId ? (
        <Skeleton className="h-32 w-full" />
      ) : null}
    </div>
  )
}

function CustomersPage() {
  const query = useQuery({
    queryKey: ['commerce', 'memberships'],
    queryFn: () => commerceApi.memberships.list({ page: 0, size: 50 }),
  })
  if (query.isLoading) return <Skeleton className="h-32 w-full" />
  return (
    <Card>
      <CardContent className="p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-slate-500">
              <th className="p-3">Customer</th>
              <th className="p-3">Status</th>
              <th className="p-3">Joined</th>
            </tr>
          </thead>
          <tbody>
            {(query.data?.content ?? []).map((m) => (
              <tr key={m.id} className="border-b border-slate-100">
                <td className="p-3 font-mono text-xs">{m.customerId}</td>
                <td className="p-3">{m.status}</td>
                <td className="p-3">{m.joinedAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}


export function CommerceAdminRoutes() {
  return (
    <Layout>
      <Routes>
        <Route index element={<OverviewPage />} />
        <Route path="capabilities" element={<CapabilitiesPage />} />
        <Route path="integration" element={<IntegrationPage />} />
        <Route path="stores" element={<StoreCommercePage />} />
        <Route path="customers" element={<CustomersPage />} />
      </Routes>
    </Layout>
  )
}
