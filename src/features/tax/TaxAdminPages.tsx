import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, NavLink, Outlet, Route, Routes } from 'react-router-dom'
import { ArrowRight, Calculator, Info, MapPin } from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  Label,
  NumberInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  Table,
} from '@/components/ui'
import { PageHeader } from '@/components/layout/PageChrome'
import { getApiErrorMessage } from '@/lib/api-error'
import { currency } from '@/lib/utils'
import { taxApi, type TaxCalculationResult, type TaxCategory, type TaxJurisdiction, type TaxRule } from '@/services/api'

const tabs = [
  { to: '/settings/tax', end: true, label: 'Dashboard' },
  { to: '/settings/tax/categories', label: 'Categories' },
  { to: '/settings/tax/rules', label: 'Rules' },
  { to: '/settings/tax/jurisdictions', label: 'Jurisdictions' },
  { to: '/settings/tax/hsn-sac', label: 'HSN/SAC' },
  { to: '/settings/tax/country', label: 'Settings' },
  { to: '/settings/tax/simulator', label: 'Simulator' },
  { to: '/settings/tax/audit', label: 'Audit' },
]

function TaxInfoPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-xl border border-teal-100 bg-teal-50/70 px-4 py-3 text-sm text-teal-950">
      <Info className="mt-0.5 size-4 shrink-0 text-teal-700" aria-hidden />
      <div>
        <p className="font-semibold">{title}</p>
        <div className="mt-1 space-y-1 text-teal-900/85">{children}</div>
      </div>
    </div>
  )
}

function FieldGroup({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium text-slate-800">{label}</Label>
      {children}
      {hint ? <p className="text-xs leading-relaxed text-slate-500">{hint}</p> : null}
    </div>
  )
}

function jurisdictionLabel(row: TaxJurisdiction) {
  const state = row.state?.trim()
  if (state) return `${row.code} — ${state}`
  return row.code
}

function JurisdictionSelect({
  value,
  onChange,
  jurisdictions,
  placeholder,
}: {
  value: string
  onChange: (code: string) => void
  jurisdictions: TaxJurisdiction[]
  placeholder: string
}) {
  const active = jurisdictions.filter((row) => row.active)
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger>
        {active.find((row) => row.code === value)
          ? jurisdictionLabel(active.find((row) => row.code === value)!)
          : placeholder}
      </SelectTrigger>
      <SelectContent>
        {active.length ? (
          active.map((row) => (
            <SelectItem key={row.id} value={row.code}>
              {jurisdictionLabel(row)} ({row.type})
            </SelectItem>
          ))
        ) : (
          <SelectItem value={value}>{value || 'No jurisdictions configured'}</SelectItem>
        )}
      </SelectContent>
    </Select>
  )
}

export function TaxAdminLayout() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Tax Engine"
        subtitle="Configure categories, versioned rules, jurisdictions, and simulate tax outcomes."
      />
      <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `rounded-md px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}

export function TaxAdminRoutes() {
  return (
    <Routes>
      <Route element={<TaxAdminLayout />}>
        <Route index element={<TaxDashboardPage />} />
        <Route path="categories" element={<TaxCategoriesPage />} />
        <Route path="rules" element={<TaxRulesPage />} />
        <Route path="jurisdictions" element={<TaxJurisdictionsPage />} />
        <Route path="hsn-sac" element={<TaxHsnSacPage />} />
        <Route path="country" element={<TaxCountrySettingsPage />} />
        <Route path="simulator" element={<TaxSimulatorPage />} />
        <Route path="audit" element={<TaxAuditPage />} />
      </Route>
    </Routes>
  )
}

function TaxDashboardPage() {
  const { data: categories = [] } = useQuery({ queryKey: ['tax-categories'], queryFn: taxApi.listCategories })
  const { data: settings } = useQuery({ queryKey: ['tax-settings'], queryFn: taxApi.getSettings })
  const activeCategories = categories.filter((c) => c.active).length
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Card>
        <CardContent className="p-5">
          <p className="text-sm text-slate-500">Active categories</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{activeCategories}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-5">
          <p className="text-sm text-slate-500">Provider</p>
          <p className="mt-1 text-xl font-semibold">{settings?.providerCode ?? 'IndiaGST'}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-5">
          <p className="text-sm text-slate-500">Rounding</p>
          <p className="mt-1 text-xl font-semibold">
            {settings?.roundingScale ?? 2} dp · {settings?.roundingMode ?? 'HALF_UP'}
          </p>
        </CardContent>
      </Card>
      <Card className="sm:col-span-3">
        <CardContent className="space-y-2 p-5 text-sm text-slate-600">
          <p>
            Legacy{' '}
            <Link to="/settings/tax-rates" className="font-medium text-slate-900 underline">
              tax rates
            </Link>{' '}
            remain available during transition. New documents use the tax engine when rules are configured.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

function TaxCategoriesPage() {
  const queryClient = useQueryClient()
  const { data = [] } = useQuery({ queryKey: ['tax-categories'], queryFn: taxApi.listCategories })
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [countryCode, setCountryCode] = useState('IN')
  const create = useMutation({
    mutationFn: () => taxApi.createCategory({ code, name, countryCode, active: true }),
    onSuccess: async () => {
      setCode('')
      setName('')
      await queryClient.invalidateQueries({ queryKey: ['tax-categories'] })
      toast.success('Category created')
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  })
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="grid gap-3 p-5 sm:grid-cols-4">
          <Input placeholder="Code e.g. GST_18" value={code} onChange={(e) => setCode(e.target.value)} />
          <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input placeholder="Country" value={countryCode} onChange={(e) => setCountryCode(e.target.value)} />
          <Button disabled={!code || !name || create.isPending} onClick={() => create.mutate()}>
            Add category
          </Button>
        </CardContent>
      </Card>
      <CategoryTable rows={data} />
    </div>
  )
}

function CategoryTable({ rows }: { rows: TaxCategory[] }) {
  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <thead>
            <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
              <th className="p-3">Code</th>
              <th className="p-3">Name</th>
              <th className="p-3">Country</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="p-3 font-medium">{row.code}</td>
                <td className="p-3">{row.name}</td>
                <td className="p-3">{row.countryCode}</td>
                <td className="p-3">
                  <Badge variant={row.active ? 'success' : 'neutral'}>{row.active ? 'Active' : 'Inactive'}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </CardContent>
    </Card>
  )
}

function TaxRulesPage() {
  const queryClient = useQueryClient()
  const { data: categories = [] } = useQuery({ queryKey: ['tax-categories'], queryFn: taxApi.listCategories })
  const [categoryId, setCategoryId] = useState('')
  const { data: rules = [] } = useQuery({
    queryKey: ['tax-rules', categoryId],
    queryFn: () => taxApi.listRules(categoryId),
    enabled: !!categoryId,
  })
  const [igstRate, setIgstRate] = useState(18)
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10))
  const create = useMutation({
    mutationFn: () =>
      taxApi.createRule({
        taxCategoryId: categoryId,
        taxType: 'GST',
        countryCode: 'IN',
        cgstRate: igstRate / 2,
        sgstRate: igstRate / 2,
        igstRate,
        cessRate: 0,
        effectiveFrom,
        inclusive: false,
        priority: 0,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tax-rules', categoryId] })
      toast.success('Rule version created')
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  })
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="grid gap-3 p-5 sm:grid-cols-4">
          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger>{categories.find((c) => c.id === categoryId)?.code ?? 'Category'}</SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <NumberInput value={igstRate} onValueChange={setIgstRate} />
          <Input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
          <Button disabled={!categoryId || create.isPending} onClick={() => create.mutate()}>
            Publish version
          </Button>
        </CardContent>
      </Card>
      <RulesTable rows={rules} />
    </div>
  )
}

function RulesTable({ rows }: { rows: TaxRule[] }) {
  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <thead>
            <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
              <th className="p-3">Version</th>
              <th className="p-3">IGST %</th>
              <th className="p-3">CGST %</th>
              <th className="p-3">SGST %</th>
              <th className="p-3">Effective</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="p-3">{row.versionLabel ?? row.id.slice(0, 8)}</td>
                <td className="p-3">{row.igstRate}</td>
                <td className="p-3">{row.cgstRate}</td>
                <td className="p-3">{row.sgstRate}</td>
                <td className="p-3">
                  {row.effectiveFrom}
                  {row.effectiveTo ? ` → ${row.effectiveTo}` : ''}
                </td>
                <td className="p-3">
                  <Badge variant={row.active ? 'success' : 'neutral'}>{row.active ? 'Active' : 'Closed'}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </CardContent>
    </Card>
  )
}

function TaxJurisdictionsPage() {
  const queryClient = useQueryClient()
  const { data = [] } = useQuery({ queryKey: ['tax-jurisdictions'], queryFn: taxApi.listJurisdictions })
  const [country, setCountry] = useState('IN')
  const [state, setState] = useState('Karnataka')
  const [code, setCode] = useState('29')
  const [type, setType] = useState<'GST' | 'VAT' | 'SalesTax'>('GST')
  const create = useMutation({
    mutationFn: () => taxApi.createJurisdiction({ country, state, code, type, active: true }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tax-jurisdictions'] })
      toast.success('Jurisdiction added')
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  })
  return (
    <div className="space-y-4">
      <TaxInfoPanel title="What are tax jurisdictions?">
        <p>
          Jurisdictions map your business locations to official tax codes. For India GST, each state has a
          two-digit code (for example <strong>29 = Karnataka</strong>, <strong>27 = Maharashtra</strong>).
        </p>
        <p>
          These codes drive <strong>intra-state</strong> (CGST + SGST) vs <strong>inter-state</strong> (IGST)
          splits on invoices and in the tax simulator.
        </p>
      </TaxInfoPanel>

      <Card>
        <CardHeader>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">Add jurisdiction</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Register a country/state pair with its official tax authority code.
            </p>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <FieldGroup
            label="Country"
            hint="ISO country code, typically IN for India."
          >
            <Input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase())} placeholder="IN" />
          </FieldGroup>
          <FieldGroup
            label="State / region"
            hint="Human-readable name shown on reports and selectors."
          >
            <Input value={state} onChange={(e) => setState(e.target.value)} placeholder="Karnataka" />
          </FieldGroup>
          <FieldGroup
            label="Tax state code"
            hint="GST state code used on invoices (e.g. 29, 27, 07)."
          >
            <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="29" />
          </FieldGroup>
          <FieldGroup label="Tax type" hint="GST for India; VAT or Sales tax for other providers.">
            <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
              <SelectTrigger>{type}</SelectTrigger>
              <SelectContent>
                <SelectItem value="GST">GST</SelectItem>
                <SelectItem value="VAT">VAT</SelectItem>
                <SelectItem value="SalesTax">Sales tax</SelectItem>
              </SelectContent>
            </Select>
          </FieldGroup>
          <div className="flex items-end">
            <Button
              className="w-full"
              onClick={() => create.mutate()}
              disabled={!country || !code || create.isPending}
            >
              Add jurisdiction
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">Configured jurisdictions</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {data.length} jurisdiction{data.length === 1 ? '' : 's'} available for tax calculation.
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-0 pt-0">
          {data.length ? (
            <Table>
              <thead>
                <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <th className="p-3">Country</th>
                  <th className="p-3">State / region</th>
                  <th className="p-3">Code</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr key={row.id} className="border-b">
                    <td className="p-3 font-medium">{row.country}</td>
                    <td className="p-3">{row.state?.trim() || '—'}</td>
                    <td className="p-3 font-mono text-sm">{row.code}</td>
                    <td className="p-3">{row.type}</td>
                    <td className="p-3">
                      <Badge variant={row.active ? 'success' : 'neutral'}>{row.active ? 'Active' : 'Inactive'}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              No jurisdictions yet. Add your registration state above to use the simulator and invoice tax splits.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function TaxHsnSacPage() {
  const queryClient = useQueryClient()
  const { data = [] } = useQuery({ queryKey: ['tax-hsn-sac'], queryFn: taxApi.listHsnSac })
  const [code, setCode] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<'HSN' | 'SAC'>('HSN')
  const create = useMutation({
    mutationFn: () => taxApi.createHsnSac({ code, description, type, active: true }),
    onSuccess: async () => {
      setCode('')
      setDescription('')
      await queryClient.invalidateQueries({ queryKey: ['tax-hsn-sac'] })
      toast.success('Code added')
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  })
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="grid gap-3 p-5 sm:grid-cols-4">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code" />
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" />
          <Select value={type} onValueChange={(v) => setType(v as 'HSN' | 'SAC')}>
            <SelectTrigger>{type}</SelectTrigger>
            <SelectContent>
              <SelectItem value="HSN">HSN</SelectItem>
              <SelectItem value="SAC">SAC</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={() => create.mutate()} disabled={!code || create.isPending}>
            Add
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-0">
          <Table>
            <thead>
              <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                <th className="p-3">Code</th>
                <th className="p-3">Description</th>
                <th className="p-3">Type</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.id} className="border-b">
                  <td className="p-3">{row.code}</td>
                  <td className="p-3">{row.description}</td>
                  <td className="p-3">{row.type}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

function TaxCountrySettingsPage() {
  const queryClient = useQueryClient()
  const { data: settings } = useQuery({ queryKey: ['tax-settings'], queryFn: taxApi.getSettings })
  const { data: categories = [] } = useQuery({ queryKey: ['tax-categories'], queryFn: taxApi.listCategories })
  const [providerCode, setProviderCode] = useState<'IndiaGST' | 'EuropeVAT' | 'USSalesTax'>('IndiaGST')
  const [defaultCategoryId, setDefaultCategoryId] = useState('')
  const save = useMutation({
    mutationFn: () =>
      taxApi.updateSettings({
        providerCode,
        defaultTaxCategoryId: defaultCategoryId || null,
        roundingScale: settings?.roundingScale ?? 2,
        roundingMode: settings?.roundingMode ?? 'HALF_UP',
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tax-settings'] })
      toast.success('Settings saved')
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  })
  useEffect(() => {
    if (settings?.providerCode) setProviderCode(settings.providerCode)
    if (settings?.defaultTaxCategoryId) setDefaultCategoryId(settings.defaultTaxCategoryId)
  }, [settings])
  return (
    <Card>
      <CardContent className="grid max-w-xl gap-4 p-5">
        <div className="space-y-1">
          <Label>Provider</Label>
          <Select value={providerCode} onValueChange={(v) => setProviderCode(v as typeof providerCode)}>
            <SelectTrigger>{providerCode}</SelectTrigger>
            <SelectContent>
              <SelectItem value="IndiaGST">India GST</SelectItem>
              <SelectItem value="EuropeVAT">Europe VAT</SelectItem>
              <SelectItem value="USSalesTax">US Sales Tax</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>Default category</Label>
          <Select value={defaultCategoryId} onValueChange={setDefaultCategoryId}>
            <SelectTrigger>{categories.find((c) => c.id === defaultCategoryId)?.code ?? 'None'}</SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          Save settings
        </Button>
      </CardContent>
    </Card>
  )
}

function TaxSimulatorPage() {
  const { data: jurisdictions = [] } = useQuery({ queryKey: ['tax-jurisdictions'], queryFn: taxApi.listJurisdictions })
  const { data: categories = [] } = useQuery({ queryKey: ['tax-categories'], queryFn: taxApi.listCategories })
  const [orgState, setOrgState] = useState('29')
  const [pos, setPos] = useState('27')
  const [quantity, setQuantity] = useState(1)
  const [rate, setRate] = useState(1000)
  const [discount, setDiscount] = useState(0)
  const [taxCategoryId, setTaxCategoryId] = useState('__default__')
  const [effectiveDate, setEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [taxRate, setTaxRate] = useState(18)
  const [result, setResult] = useState<(TaxCalculationResult & { usedLegacyFallback?: boolean }) | null>(null)
  const [running, setRunning] = useState(false)

  const interState = orgState.trim() !== pos.trim()
  const orgLabel = jurisdictions.find((row) => row.code === orgState)
  const posLabel = jurisdictions.find((row) => row.code === pos)

  const selectedCategory = useMemo(
    () => categories.find((category) => category.id === taxCategoryId),
    [categories, taxCategoryId],
  )
  const resolvedTaxCategoryId = taxCategoryId === '__default__' ? undefined : taxCategoryId

  useEffect(() => {
    const first = jurisdictions.find((row) => row.active)
    if (!first) return
    if (!jurisdictions.some((row) => row.code === orgState)) setOrgState(first.code)
    if (!jurisdictions.some((row) => row.code === pos) && jurisdictions[1]) setPos(jurisdictions[1].code)
  }, [jurisdictions, orgState, pos])

  const run = async () => {
    setRunning(true)
    try {
      const response = await taxApi.simulate({
        organizationStateCode: orgState,
        placeOfSupplyStateCode: pos,
        countryCode: 'IN',
        effectiveDate,
        line: {
          quantity,
          rate,
          discount,
          taxCategoryId: resolvedTaxCategoryId,
          taxType: 'GST',
          splitStrategy: 'PLACE_OF_SUPPLY',
        },
      })
      setResult(response)
    } catch {
      try {
        const legacy = await taxApi.calculate({
          organizationStateCode: orgState,
          placeOfSupplyStateCode: pos,
          taxRate,
          taxInclusive: false,
          quantity,
          rate,
          discount,
        })
        setResult({
          taxableAmount: legacy.taxable,
          cgstAmount: legacy.cgst,
          sgstAmount: legacy.sgst,
          igstAmount: legacy.igst,
          cessAmount: 0,
          otherTaxAmount: legacy.otherTax,
          lineTotal: legacy.lineTotal,
          interState: orgState.trim() !== pos.trim(),
          intraState: orgState.trim() === pos.trim(),
          usedLegacyFallback: true,
        })
      } catch (error) {
        setResult(null)
        toast.error(getApiErrorMessage(error))
      }
    } finally {
      setRunning(false)
    }
  }

  const applyScenario = (fromCode: string, toCode: string) => {
    setOrgState(fromCode)
    setPos(toCode)
    setResult(null)
  }

  return (
    <div className="space-y-4">
      <TaxInfoPanel title="How the tax simulator works">
        <p>
          Enter a sample invoice line to preview GST before posting. Compare your{' '}
          <strong>organization registration state</strong> with the <strong>place of supply</strong> (where goods or
          services are delivered).
        </p>
        <p>
          Same state → CGST + SGST split. Different states → IGST applies. Results use your configured tax rules when
          available.
        </p>
      </TaxInfoPanel>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-start gap-3">
                <span className="grid size-9 place-items-center rounded-xl bg-slate-100 text-slate-700">
                  <MapPin className="size-4" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">Jurisdiction context</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    Determines whether tax is split within a state or charged as IGST.
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <FieldGroup
                label="Organization state"
                hint="GST state code where your business is registered."
              >
                <JurisdictionSelect
                  value={orgState}
                  onChange={setOrgState}
                  jurisdictions={jurisdictions}
                  placeholder="Select registration state"
                />
              </FieldGroup>
              <FieldGroup
                label="Place of supply"
                hint="GST state code where the customer receives goods or services."
              >
                <JurisdictionSelect
                  value={pos}
                  onChange={setPos}
                  jurisdictions={jurisdictions}
                  placeholder="Select place of supply"
                />
              </FieldGroup>
            </CardContent>
            <CardContent className="border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                  {orgLabel ? jurisdictionLabel(orgLabel) : orgState || 'Org state'}
                </span>
                <ArrowRight className="size-4 text-slate-400" aria-hidden />
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                  {posLabel ? jurisdictionLabel(posLabel) : pos || 'Place of supply'}
                </span>
                <Badge variant={interState ? 'warning' : 'success'}>
                  {interState ? 'Inter-state · IGST' : 'Intra-state · CGST + SGST'}
                </Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => applyScenario('29', '29')}>
                  Intra-state example
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => applyScenario('29', '27')}>
                  Inter-state example
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-start gap-3">
                <span className="grid size-9 place-items-center rounded-xl bg-slate-100 text-slate-700">
                  <Calculator className="size-4" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">Line details</h2>
                  <p className="mt-0.5 text-sm text-slate-500">Sample quantity, price, and tax category for the preview.</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <FieldGroup label="Quantity" hint="Number of units on the line.">
                <NumberInput value={quantity} onValueChange={setQuantity} min={0} />
              </FieldGroup>
              <FieldGroup label="Unit price" hint="Price per unit before tax.">
                <NumberInput value={rate} onValueChange={setRate} min={0} />
              </FieldGroup>
              <FieldGroup label="Line discount" hint="Flat discount applied before tax.">
                <NumberInput value={discount} onValueChange={setDiscount} min={0} />
              </FieldGroup>
              <FieldGroup label="Effective date" hint="Tax rule version active on this date.">
                <Input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
              </FieldGroup>
              <FieldGroup
                label="Tax category"
                hint="Optional. Uses configured rule versions when selected."
              >
                <Select
                  value={taxCategoryId}
                  onValueChange={setTaxCategoryId}
                >
                  <SelectTrigger>
                    {selectedCategory ? `${selectedCategory.code} — ${selectedCategory.name}` : 'Default from settings'}
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__default__">Default from settings</SelectItem>
                    {categories
                      .filter((category) => category.active)
                      .map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.code} — {category.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </FieldGroup>
              <FieldGroup
                label="Fallback tax rate (%)"
                hint="Used only if rule-based simulation is unavailable."
              >
                <NumberInput value={taxRate} onValueChange={setTaxRate} min={0} max={100} />
              </FieldGroup>
            </CardContent>
            <CardContent className="border-t border-slate-100 pt-4">
              <Button className="w-full sm:w-auto" onClick={run} disabled={running || !orgState || !pos}>
                {running ? 'Calculating…' : 'Run simulation'}
              </Button>
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">Simulation result</h2>
              <p className="mt-0.5 text-sm text-slate-500">Tax breakdown for the sample line.</p>
            </div>
          </CardHeader>
          <CardContent>
            {!result ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-4 py-10 text-center text-sm text-slate-500">
                Configure jurisdictions and line details, then click <strong>Run simulation</strong> to see CGST, SGST,
                or IGST amounts.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={result.interState ? 'warning' : 'success'}>
                    {result.interState ? 'Inter-state supply' : 'Intra-state supply'}
                  </Badge>
                  {result.usedLegacyFallback ? (
                    <Badge variant="neutral">Legacy rate fallback</Badge>
                  ) : result.taxCategoryCode ? (
                    <Badge variant="outline">{result.taxCategoryCode}</Badge>
                  ) : null}
                </div>

                <dl className="space-y-2 text-sm">
                  {[
                    ['Taxable amount', result.taxableAmount],
                    ['CGST', result.cgstAmount],
                    ['SGST', result.sgstAmount],
                    ['IGST', result.igstAmount],
                    ['Cess', result.cessAmount],
                    ['Other tax', result.otherTaxAmount],
                  ].map(([label, amount]) => (
                    <div key={String(label)} className="flex items-center justify-between gap-4 border-b border-slate-100 pb-2">
                      <dt className="text-slate-600">{label}</dt>
                      <dd className="font-medium tabular-nums text-slate-900">{currency(amount)}</dd>
                    </div>
                  ))}
                </dl>

                <div className="rounded-xl bg-teal-50 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">Line total</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums text-teal-950">{currency(result.lineTotal)}</p>
                </div>

                {result.taxRuleVersion ? (
                  <p className="text-xs text-slate-500">
                    Applied rule version: <span className="font-medium text-slate-700">{result.taxRuleVersion}</span>
                  </p>
                ) : null}

                {result.usedLegacyFallback ? (
                  <p className="text-xs text-amber-800">
                    Rule-based simulation was unavailable. Showing calculation using the fallback rate above.
                  </p>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function TaxAuditPage() {
  const { data = [] } = useQuery({ queryKey: ['tax-audit'], queryFn: () => taxApi.listAudit() })
  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <thead>
            <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
              <th className="p-3">When</th>
              <th className="p-3">Operation</th>
              <th className="p-3">Category</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row, index) => (
              <tr key={String(row.id ?? index)} className="border-b">
                <td className="p-3">{String(row.createdAt ?? '—')}</td>
                <td className="p-3">{String(row.operation ?? '—')}</td>
                <td className="p-3">{String(row.taxCategoryId ?? '—')}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </CardContent>
    </Card>
  )
}
