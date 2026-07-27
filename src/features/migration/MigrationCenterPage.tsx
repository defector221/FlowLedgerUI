import { useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Circle, ListChecks } from 'lucide-react'
import { PageHeader, PageShell } from '@/components/layout/PageChrome'
import { Card, CardContent, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui'
import { cn } from '@/lib/utils'
import { canManageMigration, canViewMigration } from '@/lib/permissions'
import { migrationApi } from '@/services/api'
import type { ImportJobResponse, ImportModuleCode } from '@/types/api'
import { useAuth } from '@/features/auth/auth'
import { ExportPanel } from './ExportPanel'
import { ImportHistoryTable } from './ImportHistoryTable'
import { ImportWizard } from './ImportWizard'
import { MIGRATION_PLAYBOOK, MODULE_LABELS } from './constants'

export function MigrationGuard({ children }: { children: ReactNode }) {
  const { activeOrganization } = useAuth()
  if (!canViewMigration(activeOrganization?.roles)) return <Navigate to="/" replace />
  return children
}

export function MigrationCenterPage() {
  const { activeOrganization } = useAuth()
  const canWrite = canManageMigration(activeOrganization?.roles)
  const [tab, setTab] = useState('import')
  const [resumeJob, setResumeJob] = useState<ImportJobResponse | null>(null)
  const [completedModules, setCompletedModules] = useState<Set<ImportModuleCode>>(new Set())

  const historyQuery = useQuery({
    queryKey: ['migration', 'history', 'playbook'],
    queryFn: () => migrationApi.history({ page: 0, size: 100 }),
  })

  const playbookDone = new Set<ImportModuleCode>(
    historyQuery.data?.content.filter((j) => j.status === 'COMPLETED').map((j) => j.module) ?? [],
  )
  for (const m of completedModules) playbookDone.add(m)

  return (
    <PageShell>
      <PageHeader
        title="Data Migration Center"
        subtitle="Import legacy data, export masters, and manage column mapping profiles."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Tabs value={tab} onValueChange={setTab} className="min-w-0">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 bg-slate-100/90 p-1.5">
            <TabsTrigger value="import" className="cursor-pointer px-3.5 py-2">
              Import
            </TabsTrigger>
            <TabsTrigger value="export" className="cursor-pointer px-3.5 py-2">
              Export
            </TabsTrigger>
            <TabsTrigger value="history" className="cursor-pointer px-3.5 py-2">
              History
            </TabsTrigger>
            <TabsTrigger value="profiles" className="cursor-pointer px-3.5 py-2">
              Mapping Profiles
            </TabsTrigger>
          </TabsList>

          <TabsContent value="import" className="mt-5">
            <ImportWizard
              readOnly={!canWrite}
              initialJob={resumeJob}
              onFinished={() => {
                if (resumeJob) setCompletedModules((prev) => new Set(prev).add(resumeJob.module))
                setResumeJob(null)
              }}
            />
          </TabsContent>

          <TabsContent value="export" className="mt-5">
            <ExportPanel />
          </TabsContent>

          <TabsContent value="history" className="mt-5">
            <ImportHistoryTable
              onOpenJob={(job) => {
                setResumeJob(job)
                setTab('import')
              }}
            />
          </TabsContent>

          <TabsContent value="profiles" className="mt-5">
            <MappingProfilesPanel />
          </TabsContent>
        </Tabs>

        <MigrationPlaybook completed={playbookDone} activeModule={resumeJob?.module} />
      </div>
    </PageShell>
  )
}

function MigrationPlaybook({
  completed,
  activeModule,
}: {
  completed: Set<ImportModuleCode>
  activeModule?: ImportModuleCode
}) {
  return (
    <Card className="h-fit lg:sticky lg:top-4">
      <CardContent className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <ListChecks className="size-4 text-teal-600" />
          <h3 className="text-sm font-semibold text-slate-900">Migration playbook</h3>
        </div>
        <p className="text-xs text-slate-500">Recommended order when moving from another system.</p>
        <ol className="space-y-4">
          {MIGRATION_PLAYBOOK.map((phase, index) => {
            const phaseDone = phase.modules.every((m) => completed.has(m))
            const phaseActive = phase.modules.some((m) => m === activeModule)
            return (
              <li key={phase.label} className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {phaseDone ? (
                    <CheckCircle2 className="size-3.5 text-emerald-600" />
                  ) : (
                    <span className="flex size-4 items-center justify-center rounded-full bg-slate-100 text-[10px] text-slate-600">
                      {index + 1}
                    </span>
                  )}
                  <span className={cn(phaseActive && 'text-teal-700')}>{phase.label}</span>
                </div>
                <ul className="space-y-1 pl-6">
                  {phase.modules.map((mod) => {
                    const done = completed.has(mod)
                    return (
                      <li key={mod} className="flex items-center gap-2 text-xs text-slate-600">
                        {done ? <CheckCircle2 className="size-3 text-emerald-600" /> : <Circle className="size-3 text-slate-300" />}
                        <span className={cn(done && 'text-emerald-700', mod === activeModule && 'font-medium text-teal-700')}>
                          {MODULE_LABELS[mod]}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </li>
            )
          })}
        </ol>
      </CardContent>
    </Card>
  )
}

function MappingProfilesPanel() {
  const profilesQuery = useQuery({
    queryKey: ['migration', 'profiles', 'all'],
    queryFn: () => migrationApi.listMappingProfiles(),
  })

  return (
    <Card>
      <CardContent className="p-0">
        <div className="border-b border-slate-100 px-6 py-4">
          <h3 className="text-sm font-semibold text-slate-900">Mapping profiles</h3>
          <p className="text-xs text-slate-500">Reusable column maps saved from the import wizard.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Mappings</th>
                <th className="px-4 py-3">Auto-create</th>
              </tr>
            </thead>
            <tbody>
              {(profilesQuery.data ?? []).map((profile) => (
                <tr key={profile.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium text-slate-800">{profile.name}</td>
                  <td className="px-4 py-3 text-slate-600">{MODULE_LABELS[profile.module]}</td>
                  <td className="px-4 py-3 text-slate-500">{profile.sourceLabel ?? '—'}</td>
                  <td className="px-4 py-3 tabular-nums text-slate-600">{profile.mappings.length}</td>
                  <td className="px-4 py-3 text-slate-600">{profile.autoCreateMissing ? 'Yes' : 'No'}</td>
                </tr>
              ))}
              {!profilesQuery.data?.length && !profilesQuery.isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-500">
                    No mapping profiles yet. Save one from the import mapping step.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
