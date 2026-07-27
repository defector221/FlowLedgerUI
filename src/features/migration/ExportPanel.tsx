import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Download, FileSpreadsheet, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardContent,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { migrationApi } from '@/services/api'
import type { ExportFormat, ImportModuleCode } from '@/types/api'
import { EXPORT_FORMATS, MODULE_LABELS, MIGRATION_MODULES } from './constants'

export function ExportPanel() {
  const [module, setModule] = useState<ImportModuleCode>('PRODUCT')
  const [format, setFormat] = useState<ExportFormat>('CSV')
  const [busy, setBusy] = useState(false)

  const exportMutation = useMutation({
    mutationFn: () => migrationApi.exportData({ module, format }),
    onSuccess: (job) => {
      toast.success('Export started')
      void pollAndDownload(job.id, module, format)
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const templateMutation = useMutation({
    mutationFn: () => migrationApi.downloadTemplate(module),
    onSuccess: (response) => {
      downloadBlob(response.data as Blob, `${module.toLowerCase()}-template.xlsx`)
      toast.success('Template downloaded')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  async function pollAndDownload(jobId: string, mod: ImportModuleCode, fmt: ExportFormat) {
    setBusy(true)
    let attempts = 0
    const poll = async () => {
      attempts += 1
      try {
        const response = await migrationApi.downloadExport(jobId)
        const blob = response.data as Blob
        if (blob instanceof Blob && blob.size > 0 && !blob.type.includes('application/json')) {
          downloadBlob(blob, `${mod.toLowerCase()}-export.${fmt.toLowerCase()}`)
          toast.success('Export downloaded')
          setBusy(false)
          return
        }
      } catch {
        // still processing
      }
      if (attempts < 30) window.setTimeout(poll, 2000)
      else {
        toast.error('Export timed out — retry download later')
        setBusy(false)
      }
    }
    void poll()
  }

  return (
    <Card>
      <CardContent className="space-y-5 p-6">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Export data</h3>
          <p className="text-xs text-slate-500">Download masters or transactions for backup or editing offline.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Module</Label>
            <Select value={module} onValueChange={(v) => setModule(v as ImportModuleCode)}>
              <SelectTrigger>
                <span>{MODULE_LABELS[module]}</span>
              </SelectTrigger>
              <SelectContent>
                {MIGRATION_MODULES.map((code) => (
                  <SelectItem key={code} value={code}>
                    {MODULE_LABELS[code]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Format</Label>
            <Select value={format} onValueChange={(v) => setFormat(v as ExportFormat)}>
              <SelectTrigger>
                <span>{format}</span>
              </SelectTrigger>
              <SelectContent>
                {EXPORT_FORMATS.map((f) => (
                  <SelectItem key={f} value={f}>
                    {f}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => exportMutation.mutate()}
            loading={exportMutation.isPending || busy}
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Preparing export…
              </>
            ) : (
              <>
                <FileSpreadsheet className="size-4" />
                Start export
              </>
            )}
          </Button>
          <Button type="button" variant="outline" loading={templateMutation.isPending} onClick={() => templateMutation.mutate()}>
            <Download className="size-4" />
            Download template
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
