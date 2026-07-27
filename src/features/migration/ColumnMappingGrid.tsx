import { useState } from 'react'
import { cn } from '@/lib/utils'
import type { ImportJobResponse, ImportRowStatus, MigrationFieldMapping } from '@/types/api'
import {
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  Switch,
} from '@/components/ui'
import { MODULE_LABELS } from './constants'

type ColumnMappingGridProps = {
  job: ImportJobResponse
  targetFields: string[]
  mappings: MigrationFieldMapping[]
  autoCreateMissing: boolean
  readOnly?: boolean
  onMappingsChange: (mappings: MigrationFieldMapping[]) => void
  onAutoCreateMissingChange: (value: boolean) => void
  onSaveProfile?: (name: string) => void
  savingProfile?: boolean
}

export function rowStatusClass(status: ImportRowStatus) {
  return cn(
    status === 'ERROR' && 'bg-rose-50 text-rose-800',
    status === 'WARNING' && 'bg-amber-50 text-amber-800',
    status === 'OK' && 'bg-emerald-50/60 text-emerald-800',
    status === 'IMPORTED' && 'bg-teal-50 text-teal-800',
    status === 'SKIPPED' && 'bg-slate-50 text-slate-600',
    status === 'PENDING' && 'bg-white text-slate-700',
  )
}

export function ColumnMappingGrid({
  job,
  targetFields,
  mappings,
  autoCreateMissing,
  readOnly,
  onMappingsChange,
  onAutoCreateMissingChange,
  onSaveProfile,
  savingProfile,
}: ColumnMappingGridProps) {
  const sourceColumns = job.columns.length ? job.columns : mappings.map((m) => m.sourceColumn).filter(Boolean)
  const [profileName, setProfileName] = useState('')

  function updateMapping(sourceColumn: string, targetField: string) {
    const next = [...mappings]
    const index = next.findIndex((m) => m.sourceColumn === sourceColumn)
    if (index >= 0) {
      next[index] = { ...next[index], targetField }
    } else {
      next.push({ sourceColumn, targetField })
    }
    onMappingsChange(next.filter((m) => m.sourceColumn))
  }

  function mappingFor(sourceColumn: string) {
    return mappings.find((m) => m.sourceColumn === sourceColumn)?.targetField ?? ''
  }

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Column mapping</h3>
            <p className="text-xs text-slate-500">
              Map source columns from <span className="font-medium">{job.fileName ?? 'uploaded file'}</span> to{' '}
              {MODULE_LABELS[job.module]} fields.
            </p>
          </div>
          {!readOnly ? (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <Switch checked={autoCreateMissing} onCheckedChange={onAutoCreateMissingChange} />
              Auto-create missing references
            </label>
          ) : null}
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Source column</th>
                <th className="px-4 py-3">Target field</th>
              </tr>
            </thead>
            <tbody>
              {sourceColumns.map((column) => (
                <tr key={column} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{column}</td>
                  <td className="px-4 py-3">
                    {readOnly ? (
                      <span className="text-slate-700">{mappingFor(column) || '—'}</span>
                    ) : (
                      <Select
                        value={mappingFor(column) || '__none__'}
                        onValueChange={(v) => updateMapping(column, v === '__none__' ? '' : v)}
                      >
                        <SelectTrigger className="h-9 w-full max-w-xs">
                          <span>{mappingFor(column) || 'Select field'}</span>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">— Unmapped —</SelectItem>
                          {targetFields.map((field) => (
                            <SelectItem key={field} value={field}>
                              {field}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </td>
                </tr>
              ))}
              {!sourceColumns.length ? (
                <tr>
                  <td colSpan={2} className="px-4 py-8 text-center text-sm text-slate-500">
                    No source columns detected yet. Upload a file and run auto-detect.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {!readOnly && onSaveProfile ? (
          <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1">
              <Label htmlFor="profile-name">Save as mapping profile</Label>
              <Input
                id="profile-name"
                placeholder="e.g. Tally customers export"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              loading={savingProfile}
              disabled={!profileName.trim() || !mappings.some((m) => m.targetField)}
              onClick={() => onSaveProfile(profileName.trim())}
            >
              Save profile
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
