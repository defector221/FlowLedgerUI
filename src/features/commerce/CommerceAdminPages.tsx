import React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/PageChrome'
import { Button, Card, CardContent, Checkbox, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { commerceApi, retailApi } from '@/services/api'
import type { CommerceJob, StoreCommerceProfile } from '@/types/api'
import { CommerceModuleGate } from './CommerceModuleGate'

const tabs = [
  {
    to: '/commerce/admin',
    end: true,
    label: 'Overview',
    description: 'Merchant onboarding status and quick links to configure commerce.',
  },
  {
    to: '/commerce/admin/capabilities',
    label: 'Capabilities',
    description: 'Turn on org-wide commerce features such as marketplace listing and fulfillment channels.',
  },
  {
    to: '/commerce/admin/integration',
    label: 'Integration',
    description: 'Connector settings for syncing catalog, inventory, and prices from your ERP.',
  },
  {
    to: '/commerce/admin/stores',
    label: 'Store Commerce',
    description: 'Enable commerce per retail store and publish catalog to the marketplace.',
  },
  {
    to: '/commerce/admin/customers',
    label: 'Customers',
    description: 'Commerce memberships linked to your organization.',
  },
] as const

function TabIntro() {
  const location = useLocation()
  const tab = tabs.find((t) =>
    t.end ? location.pathname === t.to : location.pathname.startsWith(t.to),
  )
  if (!tab?.description) return null
  return (
    <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">{tab.description}</p>
  )
}

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <CommerceModuleGate title="Commerce">
      <div className="space-y-6">
        <PageHeader
          title="Commerce"
          subtitle="Configure how your organization sells online and appears on the marketplace"
        />
        <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              title={tab.description}
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-primary-50 text-primary-700 font-medium' : 'text-slate-600 hover:bg-slate-50'}`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
        <TabIntro />
        {children}
      </div>
    </CommerceModuleGate>
  )
}

function jobLabel(job: CommerceJob) {
  switch (job.jobType) {
    case 'STORE_PUBLISH':
      return 'Publishing store to marketplace'
    case 'STORE_UNPUBLISH':
      return 'Removing store from marketplace'
    case 'CAPABILITIES_SYNC':
      return 'Applying capability changes to published stores'
    default:
      return job.jobType.replaceAll('_', ' ').toLowerCase()
  }
}

function CommerceJobStatus({
  jobId,
  onDone,
}: {
  jobId: string | null
  onDone?: (job: CommerceJob) => void
}) {
  const query = useQuery({
    queryKey: ['commerce', 'job', jobId],
    queryFn: () => commerceApi.jobs.get(jobId!),
    enabled: Boolean(jobId),
    refetchInterval: (q) => {
      const status = q.state.data?.status
      if (status === 'COMPLETED' || status === 'FAILED') return false
      return 2000
    },
  })

  React.useEffect(() => {
    const job = query.data
    if (!job) return
    if (job.status === 'COMPLETED') {
      if (job.jobType === 'STORE_PUBLISH' && job.resultDetail) {
        toast.success(`Published ${job.resultDetail} products to marketplace`)
      } else if (job.jobType === 'STORE_UNPUBLISH') {
        toast.success('Store removed from marketplace')
      } else if (job.jobType === 'CAPABILITIES_SYNC') {
        toast.success('Capabilities applied to published stores')
      } else {
        toast.success('Background job completed')
      }
      onDone?.(job)
    } else if (job.status === 'FAILED') {
      toast.error(job.lastError ?? 'Background job failed')
      onDone?.(job)
    }
  }, [query.data, onDone])

  if (!jobId) return null
  const job = query.data
  if (!job) {
    return (
      <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
        Starting background job…
      </div>
    )
  }

  const inProgress = job.status === 'PENDING' || job.status === 'FAILED'
  return (
    <div
      className={`rounded-lg border px-4 py-3 text-sm ${
        job.status === 'FAILED'
          ? 'border-red-200 bg-red-50 text-red-800'
          : job.status === 'COMPLETED'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : 'border-blue-200 bg-blue-50 text-blue-800'
      }`}
    >
      <p className="font-medium">{jobLabel(job)}</p>
      <p className="mt-1 text-xs opacity-80">
        Status: {job.status}
        {inProgress ? ' — you can continue using the app while this runs' : ''}
        {job.status === 'COMPLETED' && job.resultDetail ? ` · ${job.resultDetail}` : ''}
        {job.lastError ? ` · ${job.lastError}` : ''}
      </p>
    </div>
  )
}

type CapabilityField = {
  key: string
  label: string
  description: string
  group: 'Channels' | 'Fulfillment'
}

const capabilityFields: CapabilityField[] = [
  {
    key: 'supportsMarketplace',
    label: 'Marketplace',
    description: 'List stores and products on the public Sankhya One marketplace.',
    group: 'Channels',
  },
  {
    key: 'supportsDelivery',
    label: 'Delivery',
    description: 'Offer home delivery for online orders.',
    group: 'Fulfillment',
  },
  {
    key: 'supportsPickup',
    label: 'Pickup',
    description: 'Let customers collect orders at the store.',
    group: 'Fulfillment',
  },
  {
    key: 'supportsClickCollect',
    label: 'Click & Collect',
    description: 'Buy online and pick up in store with reserved inventory.',
    group: 'Fulfillment',
  },
  {
    key: 'supportsScanAndGo',
    label: 'Scan & Go',
    description: 'In-store mobile checkout without queuing at the register.',
    group: 'Fulfillment',
  },
]

function OptionRow({
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
}: {
  label: string
  description: string
  checked: boolean
  onCheckedChange: (value: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-lg border border-transparent p-3 hover:border-slate-200 hover:bg-slate-50">
      <Checkbox checked={checked} disabled={disabled} onCheckedChange={(v) => onCheckedChange(Boolean(v))} className="mt-0.5" />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-900">{label}</span>
        <span className="mt-0.5 block text-xs text-slate-500">{description}</span>
      </span>
    </label>
  )
}

function OverviewPage() {
  const query = useQuery({ queryKey: ['commerce', 'profile'], queryFn: () => commerceApi.merchant.profile() })
  if (query.isLoading) return <Skeleton className="h-32 w-full" />
  const p = query.data
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardContent className="space-y-3 p-6 text-sm">
          <h3 className="font-semibold text-slate-900">Merchant status</h3>
          <p>
            Onboarding: <strong>{p?.onboardingState ?? '—'}</strong>
          </p>
          <p>Integration: {p?.integration?.merchantType ?? '—'} · Health {p?.integration?.healthStatus ?? '—'}</p>
          <p>Marketplace enabled: {p?.capabilities?.supportsMarketplace ? 'Yes' : 'No'}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3 p-6 text-sm">
          <h3 className="font-semibold text-slate-900">Getting started</h3>
          <ol className="list-decimal space-y-2 pl-4 text-slate-600">
            <li>
              Enable capabilities your business needs under <strong>Capabilities</strong>.
            </li>
            <li>
              Confirm ERP integration under <strong>Integration</strong>.
            </li>
            <li>
              Enable commerce per store and publish under <strong>Store Commerce</strong>.
            </li>
          </ol>
        </CardContent>
      </Card>
    </div>
  )
}

function CapabilitiesPage() {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['commerce', 'profile'], queryFn: () => commerceApi.merchant.profile() })
  const [draft, setDraft] = React.useState<Record<string, boolean>>({})
  const [syncJobId, setSyncJobId] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (query.data?.capabilities) {
      setDraft(query.data.capabilities as Record<string, boolean>)
    }
  }, [query.data?.capabilities])

  const mutation = useMutation({
    mutationFn: (payload: Record<string, boolean>) => commerceApi.merchant.updateCapabilities(payload),
    onSuccess: (result) => {
      toast.success('Capabilities saved — applying changes in the background')
      if (result.syncJobId) setSyncJobId(result.syncJobId)
      void queryClient.invalidateQueries({ queryKey: ['commerce'] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Save failed')),
  })

  if (query.isLoading) return <Skeleton className="h-32 w-full" />

  const groups = ['Channels', 'Fulfillment'] as const
  const dirty = capabilityFields.some((f) => {
    const server = (query.data?.capabilities as Record<string, boolean> | undefined)?.[f.key]
    return draft[f.key] !== server
  })

  return (
    <div className="space-y-4">
      <CommerceJobStatus jobId={syncJobId} onDone={() => setSyncJobId(null)} />
      <Card>
        <CardContent className="space-y-6 p-6">
          {groups.map((group) => (
            <section key={group}>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">{group}</h3>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {capabilityFields
                  .filter((f) => f.group === group)
                  .map((field) => (
                    <OptionRow
                      key={field.key}
                      label={field.label}
                      description={field.description}
                      checked={Boolean(draft[field.key])}
                      disabled={mutation.isPending}
                      onCheckedChange={(value) => setDraft((prev) => ({ ...prev, [field.key]: value }))}
                    />
                  ))}
              </div>
            </section>
          ))}
          <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
            <Button onClick={() => mutation.mutate(draft)} disabled={!dirty || mutation.isPending}>
              {mutation.isPending ? 'Saving…' : 'Save capabilities'}
            </Button>
            <p className="text-xs text-slate-500">Changes are saved immediately; marketplace sync runs in the background.</p>
          </div>
        </CardContent>
      </Card>
    </div>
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
      <CardContent className="space-y-4 p-6">
        <p className="text-sm text-slate-600">
          Sankhya One reads catalog, stock, and prices from your ERP connector. Use JSON configuration for partner-specific
          endpoints or credentials.
        </p>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
          <p>
            <strong>Type:</strong> {integration?.merchantType ?? '—'}
          </p>
          <p>
            <strong>Connector:</strong> {integration?.connectorType ?? '—'}
          </p>
          <p>
            <strong>Health:</strong> {integration?.healthStatus ?? '—'}
          </p>
        </div>
        <div className="space-y-2">
          <Label>Configuration JSON</Label>
          <Input
            defaultValue={integration?.configurationJson ?? '{}'}
            onBlur={(e) => mutation.mutate(e.target.value)}
          />
          <p className="text-xs text-slate-500">Saved when you leave the field.</p>
        </div>
      </CardContent>
    </Card>
  )
}

type StoreField = {
  key: keyof StoreCommerceProfile
  label: string
  description: string
  group: 'Basics' | 'Marketplace data' | 'Fulfillment channels'
}

const storeFields: StoreField[] = [
  {
    key: 'commerceEnabled',
    label: 'Enable Commerce',
    description: 'Turn on online ordering and marketplace features for this store.',
    group: 'Basics',
  },
  {
    key: 'publishedToMarketplace',
    label: 'Publish Store',
    description: 'Make the store visible on the marketplace (run Publish to push catalog).',
    group: 'Basics',
  },
  {
    key: 'publishProducts',
    label: 'Publish Products',
    description: 'Include product catalog in marketplace publication.',
    group: 'Marketplace data',
  },
  {
    key: 'publishInventory',
    label: 'Publish Inventory',
    description: 'Sync available stock levels to the marketplace.',
    group: 'Marketplace data',
  },
  {
    key: 'publishPrices',
    label: 'Publish Prices',
    description: 'Sync price lists so customers see current pricing.',
    group: 'Marketplace data',
  },
  {
    key: 'supportsDelivery',
    label: 'Delivery',
    description: 'Offer delivery from this store.',
    group: 'Fulfillment channels',
  },
  {
    key: 'supportsPickup',
    label: 'Pickup',
    description: 'Offer in-store pickup for this store.',
    group: 'Fulfillment channels',
  },
  {
    key: 'supportsClickCollect',
    label: 'Click & Collect',
    description: 'Reserve items online for in-store collection.',
    group: 'Fulfillment channels',
  },
  {
    key: 'supportsScanAndGo',
    label: 'Scan & Go',
    description: 'Enable mobile checkout in this store.',
    group: 'Fulfillment channels',
  },
]

function StoreCommercePage() {
  const queryClient = useQueryClient()
  const storesQuery = useQuery({ queryKey: ['retail', 'stores'], queryFn: () => retailApi.stores.list() })
  const [storeId, setStoreId] = React.useState('')
  const [draft, setDraft] = React.useState<Partial<StoreCommerceProfile>>({})
  const [activeJobId, setActiveJobId] = React.useState<string | null>(null)

  const profileQuery = useQuery({
    queryKey: ['commerce', 'store', storeId],
    queryFn: () => commerceApi.stores.get(storeId),
    enabled: Boolean(storeId),
  })

  React.useEffect(() => {
    if (profileQuery.data) setDraft(profileQuery.data)
  }, [profileQuery.data])

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => commerceApi.stores.update(storeId, payload),
    onSuccess: (result) => {
      toast.success('Store settings saved')
      if (result.syncJobId) {
        setActiveJobId(result.syncJobId)
        toast.message('Catalog sync queued in the background')
      }
      void queryClient.invalidateQueries({ queryKey: ['commerce', 'store', storeId] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Save failed')),
  })

  const publishMutation = useMutation({
    mutationFn: () => commerceApi.stores.publish(storeId),
    onSuccess: (r) => {
      if (r.jobId) {
        setActiveJobId(r.jobId)
        toast.message('Publish queued — running in the background')
      } else {
        toast.success(`Published ${r.productsPublished ?? 0} products`)
      }
      void queryClient.invalidateQueries({ queryKey: ['commerce', 'store', storeId] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Publish failed')),
  })

  const unpublishMutation = useMutation({
    mutationFn: () => commerceApi.stores.unpublish(storeId),
    onSuccess: (r) => {
      if (r.jobId) {
        setActiveJobId(r.jobId)
        toast.message('Unpublish queued — running in the background')
      } else {
        toast.success('Store unpublished')
      }
      void queryClient.invalidateQueries({ queryKey: ['commerce', 'store', storeId] })
    },
    onError: (e) => toast.error(getApiErrorMessage(e, 'Unpublish failed')),
  })

  const profile = profileQuery.data
  const storeGroups = ['Basics', 'Marketplace data', 'Fulfillment channels'] as const
  const dirty = profile
    ? storeFields.some((field) => draft[field.key] !== profile[field.key])
    : false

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
        <p className="mt-1 text-xs text-slate-500">Each retail location can have its own commerce and marketplace settings.</p>
      </div>

      {activeJobId ? (
        <CommerceJobStatus
          jobId={activeJobId}
          onDone={() => {
            setActiveJobId(null)
            void queryClient.invalidateQueries({ queryKey: ['commerce', 'store', storeId] })
          }}
        />
      ) : null}

      {profile ? (
        <Card>
          <CardContent className="space-y-6 p-6">
            {storeGroups.map((group) => (
              <section key={group}>
                <h3 className="mb-2 text-sm font-semibold text-slate-900">{group}</h3>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {storeFields
                    .filter((f) => f.group === group)
                    .map((field) => (
                      <OptionRow
                        key={field.key}
                        label={field.label}
                        description={field.description}
                        checked={Boolean(draft[field.key])}
                        disabled={updateMutation.isPending}
                        onCheckedChange={(value) => setDraft((prev) => ({ ...prev, [field.key]: value }))}
                      />
                    ))}
                </div>
              </section>
            ))}

            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
              <Button
                onClick={() =>
                  updateMutation.mutate(
                    Object.fromEntries(storeFields.map((f) => [f.key, draft[f.key]])),
                  )
                }
                disabled={!dirty || updateMutation.isPending}
              >
                {updateMutation.isPending ? 'Saving…' : 'Save settings'}
              </Button>
              <Button
                onClick={() => publishMutation.mutate()}
                disabled={publishMutation.isPending || !draft.commerceEnabled}
              >
                {publishMutation.isPending ? 'Queueing…' : 'Publish to Marketplace'}
              </Button>
              <Button
                variant="outline"
                onClick={() => unpublishMutation.mutate()}
                disabled={unpublishMutation.isPending}
              >
                Unpublish
              </Button>
            </div>
            <p className="text-xs text-slate-500">
              Save settings first, then use Publish to push catalog to the marketplace. Publication runs in the background so
              the page stays responsive.
            </p>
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
        <p className="border-b border-slate-100 px-6 py-3 text-sm text-slate-600">
          Customers who joined your organization on the commerce storefront.
        </p>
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
