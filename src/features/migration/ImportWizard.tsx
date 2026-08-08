import { useCallback, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, CardContent, Input, Label, Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui'
import { cn } from '@/lib/utils'
import { getApiErrorMessage } from '@/lib/api-error'
import { migrationApi } from '@/services/api'
import type {
  ImportJobResponse,
  ImportMappingProfileResponse,
  ImportModuleCode,
  ImportSourceType,
  MigrationFieldMapping,
} from '@/types/api'
import { ColumnMappingGrid } from './ColumnMappingGrid'
import { ImportProgressPanel } from './ImportProgressPanel'
import { PreviewGrid } from './PreviewGrid'
import { IMPORT_WIZARD_STEPS, MODULE_LABELS, MIGRATION_MODULES } from './constants'

type ImportWizardProps = {
  readOnly?: boolean
  initialJob?: ImportJobResponse | null
  onFinished?: () => void
}

export function ImportWizard({ readOnly, initialJob, onFinished }: ImportWizardProps) {
  const queryClient = useQueryClient()
  const [step, setStep] = useState(initialJob ? 6 : 1)
  const [sourceType, setSourceType] = useState<ImportSourceType>('CSV')
  const [module, setModule] = useState<ImportModuleCode>('PRODUCT')
  const [file, setFile] = useState<File | null>(null)
  const [job, setJob] = useState<ImportJobResponse | null>(initialJob ?? null)
  const [mappings, setMappings] = useState<MigrationFieldMapping[]>(initialJob?.mapping ?? [])
  const [autoCreateMissing, setAutoCreateMissing] = useState(false)
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null)
  const [report, setReport] = useState<Awaited<ReturnType<typeof migrationApi.getReport>> | null>(null)

  const modulesQuery = useQuery({ queryKey: ['migration', 'modules'], queryFn: migrationApi.modules })
  const sourcesQuery = useQuery({ queryKey: ['migration', 'sources'], queryFn: migrationApi.sources })
  const profilesQuery = useQuery({
    queryKey: ['migration', 'profiles', module],
    queryFn: () => migrationApi.listMappingProfiles({ module }),
    enabled: step >= 4,
  })

  const moduleInfo = useMemo(
    () => modulesQuery.data?.find((m) => m.code === module),
    [modulesQuery.data, module],
  )
  const targetFields = moduleInfo?.fields ?? []

  const uploadMutation = useMutation({
    mutationFn: () => {
      if (!file) throw new Error('Choose a file first')
      return migrationApi.uploadImport(file, module)
    },
    onSuccess: async (data) => {
      setJob(data)
      try {
        const detected = await migrationApi.detectMapping(data.id)
        setJob(detected)
        setMappings(detected.mapping ?? [])
        toast.success('File uploaded and columns detected')
        setStep(4)
      } catch (e) {
        toast.success('File uploaded')
        toast.error(getApiErrorMessage(e))
        setStep(4)
      }
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const detectMutation = useMutation({
    mutationFn: () => migrationApi.detectMapping(job!.id),
    onSuccess: (data) => {
      setJob(data)
      setMappings(data.mapping ?? [])
      toast.success('Columns detected')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const mappingMutation = useMutation({
    mutationFn: () =>
      migrationApi.updateMapping(job!.id, {
        mappings,
        mappingProfileId: selectedProfileId ?? undefined,
        autoCreateMissing,
      }),
    onSuccess: (data) => {
      setJob(data)
      toast.success('Mapping saved')
      setStep(5)
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const validateMutation = useMutation({
    mutationFn: () => migrationApi.validate(job!.id),
    onSuccess: (data) => {
      setJob(data)
      toast.success('Validation complete')
      setStep(6)
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const commitMutation = useMutation({
    mutationFn: () => migrationApi.commit(job!.id),
    onSuccess: (data) => {
      setJob(data)
      toast.success('Import started')
      setStep(7)
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const saveProfileMutation = useMutation({
    mutationFn: (name: string) =>
      migrationApi.createMappingProfile({
        name,
        module,
        sourceLabel: sourceType,
        autoCreateMissing,
        mappings: mappings.filter((m) => m.targetField),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['migration', 'profiles'] })
      toast.success('Mapping profile saved')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const handleImportComplete = useCallback(
    async (completed: ImportJobResponse) => {
      setJob(completed)
      try {
        const r = await migrationApi.getReport(completed.id)
        setReport(r)
      } catch {
        // report optional
      }
      setStep(8)
      void queryClient.invalidateQueries({ queryKey: ['migration', 'history'] })
      onFinished?.()
    },
    [onFinished, queryClient],
  )

  function applyProfile(profile: ImportMappingProfileResponse) {
    setSelectedProfileId(profile.id)
    setMappings(profile.mappings)
    setAutoCreateMissing(profile.autoCreateMissing)
    toast.message(`Applied profile "${profile.name}"`)
  }

  const currentStep = IMPORT_WIZARD_STEPS.find((s) => s.id === step)

  return (
    <div className="space-y-6">
      <nav aria-label="Import wizard progress" className="overflow-x-auto">
        <ol className="flex min-w-max gap-1">
          {IMPORT_WIZARD_STEPS.map((s) => {
            const active = s.id === step
            const done = s.id < step
            return (
              <li
                key={s.key}
                className={cn(
                  'flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium',
                  active && 'bg-teal-50 text-teal-800',
                  done && !active && 'text-emerald-700',
                  !active && !done && 'text-slate-400',
                )}
              >
                <span
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full text-[10px]',
                    active && 'bg-teal-600 text-white',
                    done && !active && 'bg-emerald-100 text-emerald-700',
                    !active && !done && 'bg-slate-100 text-slate-500',
                  )}
                >
                  {done ? <CheckCircle2 className="size-3.5" /> : s.id}
                </span>
                {s.label}
              </li>
            )
          })}
        </ol>
      </nav>

      {step === 1 ? (
        <Card>
          <CardContent className="space-y-4 p-6">
            <SectionTitle title="Source type" detail="Choose the format of your export file." />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(sourcesQuery.data ?? [{ code: 'CSV', label: 'CSV', extensions: ['.csv'] }]).map((source) => (
                <button
                  key={source.code}
                  type="button"
                  disabled={readOnly}
                  onClick={() => setSourceType(source.code)}
                  className={cn(
                    'rounded-xl border px-4 py-3 text-left transition',
                    sourceType === source.code
                      ? 'border-teal-300 bg-teal-50 ring-2 ring-teal-500/20'
                      : 'border-slate-200 hover:border-slate-300',
                  )}
                >
                  <p className="text-sm font-semibold text-slate-900">{source.label}</p>
                  <p className="text-xs text-slate-500">{source.extensions.join(', ')}</p>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card>
          <CardContent className="space-y-4 p-6">
            <SectionTitle title="Target module" detail="What kind of records are you importing?" />
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(modulesQuery.data?.length ? modulesQuery.data.map((m) => m.code) : MIGRATION_MODULES).map((code) => (
                <button
                  key={code}
                  type="button"
                  disabled={readOnly}
                  onClick={() => setModule(code as ImportModuleCode)}
                  className={cn(
                    'rounded-xl border px-4 py-3 text-left text-sm font-medium transition',
                    module === code
                      ? 'border-teal-300 bg-teal-50 text-teal-900 ring-2 ring-teal-500/20'
                      : 'border-slate-200 text-slate-700 hover:border-slate-300',
                  )}
                >
                  {MODULE_LABELS[code as ImportModuleCode] ?? code}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {step === 3 ? (
        <Card>
          <CardContent className="space-y-4 p-6">
            <SectionTitle
              title="Upload file"
              detail={`Upload a ${sourceType} file for ${MODULE_LABELS[module]}.`}
            />
            <div className="space-y-2">
              <Label htmlFor="import-file">File</Label>
              <Input
                id="import-file"
                type="file"
                accept=".csv,.xlsx,.xls,.json,.xml"
                disabled={readOnly}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              {file ? <p className="text-xs text-slate-500">{file.name} · {(file.size / 1024).toFixed(1)} KB</p> : null}
            </div>
            <Button type="button" disabled={!file || readOnly} loading={uploadMutation.isPending} onClick={() => uploadMutation.mutate()}>
              Upload & continue
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {step === 4 && job ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" loading={detectMutation.isPending} disabled={readOnly} onClick={() => detectMutation.mutate()}>
              <Sparkles className="size-3.5" />
              Auto-detect mapping
            </Button>
            {profilesQuery.data?.length ? (
              <Select
                value={selectedProfileId ?? '__none__'}
                onValueChange={(v) => {
                  const profile = profilesQuery.data?.find((p) => p.id === v)
                  if (profile) applyProfile(profile)
                }}
              >
                <SelectTrigger className="h-8 w-56">
                  <span>Apply saved profile</span>
                </SelectTrigger>
                <SelectContent>
                  {profilesQuery.data.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>
          <ColumnMappingGrid
            job={job}
            targetFields={targetFields}
            mappings={mappings}
            autoCreateMissing={autoCreateMissing}
            readOnly={readOnly}
            onMappingsChange={setMappings}
            onAutoCreateMissingChange={setAutoCreateMissing}
            onSaveProfile={readOnly ? undefined : (name) => saveProfileMutation.mutate(name)}
            savingProfile={saveProfileMutation.isPending}
          />
        </div>
      ) : null}

      {step === 5 && job ? (
        <Card>
          <CardContent className="space-y-4 p-6">
            <SectionTitle title="Validate" detail="Run validation rules before previewing rows." />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MiniStat label="Total rows" value={job.totalRows} />
              <MiniStat label="Mapped columns" value={mappings.filter((m) => m.targetField).length} />
              <MiniStat label="Source" value={job.sourceType} />
              <MiniStat label="Status" value={job.status} />
            </div>
            <Button type="button" loading={validateMutation.isPending} disabled={readOnly} onClick={() => validateMutation.mutate()}>
              Run validation
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {step === 6 && job ? <PreviewGrid jobId={job.id} editable={!readOnly} /> : null}

      {step === 7 && job ? (
        <div className="space-y-4">
          {!commitMutation.isSuccess && job.status !== 'RUNNING' && job.status !== 'QUEUED' ? (
            <Card>
              <CardContent className="space-y-4 p-6">
                <SectionTitle title="Commit import" detail="This will write validated rows into Sankhya One." />
                <p className="text-sm text-slate-600">
                  {job.totalRows.toLocaleString()} rows · {job.errorRows} errors · {job.successRows} ready
                </p>
                <Button type="button" loading={commitMutation.isPending} disabled={readOnly} onClick={() => commitMutation.mutate()}>
                  Start import
                </Button>
              </CardContent>
            </Card>
          ) : (
            <ImportProgressPanel jobId={job.id} onComplete={handleImportComplete} />
          )}
        </div>
      ) : null}

      {step === 8 && job ? (
        <Card>
          <CardContent className="space-y-4 p-6">
            <SectionTitle title="Import results" detail="Summary of the completed migration job." />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MiniStat label="Imported" value={job.successRows} />
              <MiniStat label="Errors" value={job.errorRows} />
              <MiniStat label="Skipped" value={job.skippedRows} />
              <MiniStat label="Status" value={job.status} />
            </div>
            {report?.summary ? (
              <pre className="max-h-48 overflow-auto rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                {JSON.stringify(report.summary, null, 2)}
              </pre>
            ) : null}
            {job.errorSummary ? <p className="text-sm text-rose-700">{job.errorSummary}</p> : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="flex justify-between gap-2 border-t border-slate-100 pt-4">
        <Button type="button" variant="outline" disabled={step <= 1} onClick={() => setStep((s) => Math.max(1, s - 1))}>
          <ArrowLeft className="size-4" />
          Back
        </Button>
        <div className="flex gap-2">
          {step === 4 && job ? (
            <Button type="button" loading={mappingMutation.isPending} disabled={readOnly} onClick={() => mappingMutation.mutate()}>
              Save mapping
              <ArrowRight className="size-4" />
            </Button>
          ) : null}
          {step === 5 && job?.status === 'VALIDATED' ? (
            <Button type="button" onClick={() => setStep(6)}>
              Preview
              <ArrowRight className="size-4" />
            </Button>
          ) : null}
          {step === 6 ? (
            <Button type="button" onClick={() => setStep(7)}>
              Continue to import
              <ArrowRight className="size-4" />
            </Button>
          ) : null}
          {step >= 1 && step <= 2 ? (
            <Button type="button" onClick={() => setStep((s) => s + 1)}>
              Next
              <ArrowRight className="size-4" />
            </Button>
          ) : null}
        </div>
      </div>

      {currentStep ? (
        <p className="text-center text-xs text-slate-400">
          Step {step} of {IMPORT_WIZARD_STEPS.length} — {currentStep.label}
        </p>
      ) : null}
    </div>
  )
}

function SectionTitle({ title, detail }: { title: string; detail?: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {detail ? <p className="text-xs text-slate-500">{detail}</p> : null}
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-sm font-semibold text-slate-900">{value}</p>
    </div>
  )
}
