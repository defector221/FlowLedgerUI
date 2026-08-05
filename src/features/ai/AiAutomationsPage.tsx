import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pause, Play, Trash2, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { aiApi, type AiAutomation } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { EmptyState, PageHeader } from '@/components/layout/PageChrome'
import { Badge, Button, Card, CardContent, CardHeader, Checkbox, Input, Label, Skeleton } from '@/components/ui'

const TRIGGER_TYPES = ['CRON', 'EVENT', 'MANUAL'] as const
const SIGNAL_TYPES = ['INVENTORY_RISK', 'LOW_STOCK', 'FULL_HEURISTICS'] as const
const ACTION_TYPES = ['CREATE_RECOMMENDATION', 'NOTIFY', 'OPEN_WORKFLOW_DRAFT'] as const

const selectClass =
  'h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800 outline-none focus:border-teal-400'

function formatWhen(iso?: string | null) {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return '—'
  }
}

function statusVariant(status?: string): 'success' | 'warning' | 'neutral' | 'danger' {
  const s = (status ?? '').toUpperCase()
  if (s === 'ACTIVE' || s === 'SUCCESS' || s === 'COMPLETED') return 'success'
  if (s === 'PAUSED' || s === 'RUNNING') return 'warning'
  if (s === 'FAILED' || s === 'ERROR') return 'danger'
  return 'neutral'
}

export function AiAutomationsPage() {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [triggerType, setTriggerType] = useState<string>('CRON')
  const [cronExpression, setCronExpression] = useState('0 9 * * *')
  const [signalType, setSignalType] = useState<string>('LOW_STOCK')
  const [actionType, setActionType] = useState<string>('CREATE_RECOMMENDATION')
  const [dryRun, setDryRun] = useState(true)

  const list = useQuery({
    queryKey: ['ai-automations'],
    queryFn: () => aiApi.listAutomations(),
  })

  const runs = useQuery({
    queryKey: ['ai-automation-runs'],
    queryFn: () => aiApi.automationRuns(),
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['ai-automations'] })
    void queryClient.invalidateQueries({ queryKey: ['ai-automation-runs'] })
  }

  const create = useMutation({
    mutationFn: () =>
      aiApi.createAutomation({
        name: name.trim(),
        triggerType,
        cronExpression: triggerType === 'CRON' ? cronExpression.trim() : undefined,
        signalType,
        actionType,
        dryRun,
      }),
    onSuccess: () => {
      toast.success('Automation created (paused)')
      setName('')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const activate = useMutation({
    mutationFn: (id: string) => aiApi.activateAutomation(id),
    onSuccess: () => {
      toast.success('Automation activated')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const pause = useMutation({
    mutationFn: (id: string) => aiApi.pauseAutomation(id),
    onSuccess: () => {
      toast.success('Automation paused')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const runNow = useMutation({
    mutationFn: (id: string) => aiApi.runAutomation(id),
    onSuccess: (res) => {
      toast.success(res.summary || 'Run completed')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const remove = useMutation({
    mutationFn: (id: string) => aiApi.deleteAutomation(id),
    onSuccess: () => {
      toast.success('Automation deleted')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const rows = list.data ?? []
  const recentRuns = (runs.data ?? []).slice(0, 12)

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Automations"
        subtitle="Scheduled and event-driven signal → action loops. Dry-run by default — no ERP posts."
      />

      <Card>
        <CardHeader>
          <p className="text-sm font-semibold text-slate-800">Create automation</p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
            <Label>Name</Label>
            <Input placeholder="Nightly low-stock check" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Trigger</Label>
            <select className={selectClass} value={triggerType} onChange={(e) => setTriggerType(e.target.value)}>
              {TRIGGER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Cron expression</Label>
            <Input
              placeholder="0 9 * * *"
              value={cronExpression}
              disabled={triggerType !== 'CRON'}
              onChange={(e) => setCronExpression(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Signal</Label>
            <select className={selectClass} value={signalType} onChange={(e) => setSignalType(e.target.value)}>
              {SIGNAL_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Action</Label>
            <select className={selectClass} value={actionType} onChange={(e) => setActionType(e.target.value)}>
              {ACTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-3 pb-1">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <Checkbox checked={dryRun} onCheckedChange={(v) => setDryRun(v === true)} />
              Dry run
            </label>
            <Button
              size="sm"
              className="cursor-pointer"
              disabled={create.isPending || !name.trim()}
              onClick={() => create.mutate()}
            >
              Create
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Zap className="size-4 text-teal-700" />
            <p className="text-sm font-semibold text-slate-800">Automations</p>
            <Badge variant="neutral">{list.isLoading ? '…' : rows.length}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {list.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : null}
          {!list.isLoading && !rows.length ? (
            <EmptyState
              title="No automations yet"
              description="Create a CRON, EVENT, or MANUAL automation to run signal checks."
            />
          ) : null}
          {rows.map((a: AiAutomation) => (
            <div
              key={a.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-slate-50/40 px-4 py-3 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-slate-900">{a.name}</p>
                  <Badge variant={statusVariant(a.status)}>{a.status}</Badge>
                  {a.dryRun ? <Badge variant="outline">Dry run</Badge> : null}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {a.triggerType}
                  {a.cronExpression ? ` · ${a.cronExpression}` : ''} · {a.signalType} → {a.actionType}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Last {formatWhen(a.lastRunAt)} · Next {formatWhen(a.nextRunAt)}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {a.status === 'ACTIVE' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="cursor-pointer gap-1"
                    disabled={pause.isPending}
                    onClick={() => pause.mutate(a.id)}
                  >
                    <Pause className="size-3.5" />
                    Pause
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="cursor-pointer gap-1"
                    disabled={activate.isPending}
                    onClick={() => activate.mutate(a.id)}
                  >
                    <Play className="size-3.5" />
                    Activate
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="cursor-pointer gap-1"
                  disabled={runNow.isPending}
                  onClick={() => runNow.mutate(a.id)}
                >
                  <Zap className="size-3.5" />
                  Run
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="cursor-pointer gap-1 text-rose-700 hover:bg-rose-50"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(`Delete “${a.name}”?`)) remove.mutate(a.id)
                  }}
                >
                  <Trash2 className="size-3.5" />
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <p className="text-sm font-semibold text-slate-800">Recent runs</p>
        </CardHeader>
        <CardContent className="space-y-2">
          {runs.isLoading ? <Skeleton className="h-12 w-full" /> : null}
          {!runs.isLoading && !recentRuns.length ? (
            <p className="py-4 text-center text-xs text-slate-400">No runs yet.</p>
          ) : null}
          {recentRuns.map((r) => (
            <div
              key={r.id}
              className="flex flex-col gap-1 rounded-lg border border-slate-100 bg-white px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={statusVariant(r.status)}>{r.status}</Badge>
                  <span className="font-medium text-slate-700">{r.triggerSource}</span>
                  {r.dryRun ? <span className="text-slate-400">dry-run</span> : null}
                </div>
                <p className="mt-0.5 text-slate-500">
                  {r.summary || r.errorMessage || `${r.signalCount} signal(s), ${r.actionCount} action(s)`}
                </p>
              </div>
              <span className="shrink-0 text-slate-400">{formatWhen(r.startedAt)}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
