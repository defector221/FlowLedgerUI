import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { History, ImageIcon, QrCode, ScanBarcode } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Button, Card, CardContent, Input, Table, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { productBarcodeApi } from '@/services/api'

export function ProductIdentificationSection({ productId, canWrite }: { productId: string; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const barcodes = useQuery({
    queryKey: ['products', productId, 'barcodes'],
    queryFn: () => productBarcodeApi.list(productId),
  })
  const history = useQuery({
    queryKey: ['products', productId, 'barcode-history'],
    queryFn: () => productBarcodeApi.history(productId),
  })
  const supplierCodes = useQuery({
    queryKey: ['products', productId, 'supplier-codes'],
    queryFn: () => productBarcodeApi.supplierCodes(productId),
  })
  const qr = useQuery({
    queryKey: ['products', productId, 'qr'],
    queryFn: () => productBarcodeApi.qr.get(productId),
    retry: false,
  })
  const images = useQuery({
    queryKey: ['products', productId, 'images'],
    queryFn: () => productBarcodeApi.images.list(productId),
  })

  const generate = useMutation({
    mutationFn: () => productBarcodeApi.generate(productId, { primary: true }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products', productId, 'barcodes'] })
      await queryClient.invalidateQueries({ queryKey: ['products', productId, 'barcode-history'] })
      toast.success('Barcode generated')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const regenerate = useMutation({
    mutationFn: () => productBarcodeApi.regenerate(productId, { reason: 'Manual regenerate' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products', productId, 'barcodes'] })
      await queryClient.invalidateQueries({ queryKey: ['products', productId, 'barcode-history'] })
      toast.success('Barcode regenerated')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const generateQr = useMutation({
    mutationFn: () => productBarcodeApi.qr.generate(productId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products', productId, 'qr'] })
      toast.success('QR code generated')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const uploadImage = useMutation({
    mutationFn: (file: File) => productBarcodeApi.images.upload(productId, file),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products', productId, 'images'] })
      toast.success('Image uploaded')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  return (
    <Card>
      <CardContent className="p-0">
        <Tabs defaultValue="barcodes">
          <TabsList className="w-full justify-start rounded-none border-b border-slate-200 bg-slate-50 px-4">
            <TabsTrigger value="barcodes" className="gap-1.5">
              <ScanBarcode className="h-4 w-4" /> Barcodes
            </TabsTrigger>
            <TabsTrigger value="supplier" className="gap-1.5">
              Supplier codes
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-1.5">
              <History className="h-4 w-4" /> History
            </TabsTrigger>
            <TabsTrigger value="qr" className="gap-1.5">
              <QrCode className="h-4 w-4" /> QR
            </TabsTrigger>
            <TabsTrigger value="images" className="gap-1.5">
              <ImageIcon className="h-4 w-4" /> Images
            </TabsTrigger>
          </TabsList>

          <TabsContent value="barcodes" className="space-y-4 p-4">
            {canWrite ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => generate.mutate()} disabled={generate.isPending}>
                  Generate primary
                </Button>
                <Button size="sm" variant="outline" onClick={() => regenerate.mutate()} disabled={regenerate.isPending}>
                  Regenerate
                </Button>
              </div>
            ) : null}
            <Table>
              <thead>
                <tr className="text-left text-xs uppercase text-slate-500">
                  <th className="pb-2">Barcode</th>
                  <th className="pb-2">Type</th>
                  <th className="pb-2">Primary</th>
                  <th className="pb-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {(barcodes.data ?? []).map((row) => (
                  <tr key={row.id} className="border-t border-slate-100 text-sm">
                    <td className="py-2 font-mono">{row.barcode}</td>
                    <td className="py-2">{row.barcodeType}</td>
                    <td className="py-2">{row.primary ? 'Yes' : 'No'}</td>
                    <td className="py-2">
                      <Badge variant={row.status === 'INACTIVE' ? 'neutral' : 'default'}>{row.status ?? 'ACTIVE'}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TabsContent>

          <TabsContent value="supplier" className="p-4">
            <Table>
              <thead>
                <tr className="text-left text-xs uppercase text-slate-500">
                  <th className="pb-2">Supplier SKU</th>
                  <th className="pb-2">Supplier barcode</th>
                  <th className="pb-2">Name</th>
                  <th className="pb-2">Preferred</th>
                </tr>
              </thead>
              <tbody>
                {(supplierCodes.data ?? []).map((row) => (
                  <tr key={row.id} className="border-t border-slate-100 text-sm">
                    <td className="py-2">{row.supplierSku ?? '—'}</td>
                    <td className="py-2 font-mono">{row.supplierBarcode ?? '—'}</td>
                    <td className="py-2">{row.supplierProductName ?? '—'}</td>
                    <td className="py-2">{row.preferred ? 'Yes' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TabsContent>

          <TabsContent value="history" className="p-4">
            <div className="space-y-3">
              {(history.data ?? []).map((entry) => (
                <div key={entry.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline">{entry.operation}</Badge>
                    <span className="text-xs text-slate-500">{new Date(entry.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="mt-2 font-mono text-slate-700">
                    {entry.oldBarcode ?? '—'} → {entry.newBarcode ?? '—'}
                  </p>
                  {entry.reason ? <p className="mt-1 text-slate-500">{entry.reason}</p> : null}
                </div>
              ))}
              {!history.data?.length ? <p className="text-sm text-slate-500">No barcode history yet.</p> : null}
            </div>
          </TabsContent>

          <TabsContent value="qr" className="space-y-4 p-4">
            {canWrite ? (
              <Button size="sm" onClick={() => generateQr.mutate()} disabled={generateQr.isPending}>
                Generate QR
              </Button>
            ) : null}
            {qr.data ? (
              <div className="space-y-2 text-sm">
                <p>
                  <span className="text-slate-500">Template:</span> {qr.data.payloadTemplate}
                </p>
                <p className="break-all font-mono text-xs">{qr.data.payloadResolved ?? '—'}</p>
                {qr.data.pngUrl ? (
                  <img src={qr.data.pngUrl} alt="Product QR" className="h-40 w-40 rounded border border-slate-200" />
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No QR code generated yet.</p>
            )}
          </TabsContent>

          <TabsContent value="images" className="space-y-4 p-4">
            {canWrite ? (
              <Input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) uploadImage.mutate(file)
                  e.target.value = ''
                }}
              />
            ) : null}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(images.data ?? []).map((img) => (
                <div key={img.id} className="overflow-hidden rounded-lg border border-slate-200">
                  {img.url ? (
                    <img src={img.url} alt="" className="aspect-square w-full object-cover" />
                  ) : (
                    <div className="flex aspect-square items-center justify-center bg-slate-100 text-xs text-slate-500">
                      {img.objectKey}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
