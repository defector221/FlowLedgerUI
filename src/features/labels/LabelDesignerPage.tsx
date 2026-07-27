import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button, Card, CardContent, Input, Label, Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { labelApi } from '@/services/api'

export function LabelDesignerPage() {
  const [templateId, setTemplateId] = useState('')
  const [productName, setProductName] = useState('Sample Product')
  const [barcode, setBarcode] = useState('8901234567890')
  const templates = useQuery({ queryKey: ['labels', 'templates'], queryFn: labelApi.templates.list })

  const render = useMutation({
    mutationFn: () =>
      labelApi.render({
        templateId,
        values: { name: productName, barcode, price: '99.00' },
      }),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  return (
    <Card className="max-w-2xl">
      <CardContent className="space-y-4 p-6">
        <h2 className="text-lg font-semibold text-slate-900">Label designer preview</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label>Template</Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger>{templateId || 'Select template'}</SelectTrigger>
              <SelectContent>
                {(templates.data ?? []).map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Product name</Label>
            <Input value={productName} onChange={(e) => setProductName(e.target.value)} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label>Barcode</Label>
            <Input value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          </div>
        </div>
        <Button disabled={!templateId || render.isPending} onClick={() => render.mutate()}>
          Render preview PDF
        </Button>
      </CardContent>
    </Card>
  )
}
