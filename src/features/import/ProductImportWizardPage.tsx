import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button, Card, CardContent, Input, Label, Table } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { productBarcodeApi } from '@/services/api'

export function ProductImportWizardPage() {
  const [preview, setPreview] = useState<unknown[]>([])
  const [jobId, setJobId] = useState<string | null>(null)

  const previewImport = useMutation({
    mutationFn: (file: File) => productBarcodeApi.importPreview(file),
    onSuccess: (data) => {
      setJobId(data.jobId)
      setPreview(Array.isArray(data.preview) ? data.preview : [])
      toast.success('Import preview ready')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  return (
    <Card className="max-w-4xl">
      <CardContent className="space-y-4 p-6">
        <h2 className="text-lg font-semibold">Bulk product / barcode import</h2>
        <div className="space-y-2">
          <Label>CSV or Excel file</Label>
          <Input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) previewImport.mutate(file)
            }}
          />
        </div>
        {jobId ? <p className="text-xs text-slate-500">Preview job: {jobId}</p> : null}
        {preview.length ? (
          <Table>
            <thead>
              <tr className="text-left text-xs uppercase text-slate-500">
                <th className="pb-2">Row</th>
                <th className="pb-2">Preview</th>
              </tr>
            </thead>
            <tbody>
              {preview.slice(0, 20).map((row, idx) => (
                <tr key={idx} className="border-t border-slate-100 text-sm">
                  <td className="py-2">{idx + 1}</td>
                  <td className="py-2 font-mono text-xs">{JSON.stringify(row)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}
        <Button variant="outline" disabled={!jobId}>
          Commit import (stub)
        </Button>
      </CardContent>
    </Card>
  )
}
