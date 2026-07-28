import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { History, ImageIcon, QrCode, ScanBarcode } from 'lucide-react'
import { toast } from 'sonner'
import { ImageGallery } from '@/components/media'
import { Badge, Card, CardContent, Table, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui'
import { getApiErrorMessage } from '@/lib/api-error'
import { productBarcodeApi } from '@/services/api'
import { ProductBarcodePanel } from './ProductBarcodePanel'
import { ProductQrPanel } from './ProductQrPanel'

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

  const [removingId, setRemovingId] = useState<string | null>(null)

  const uploadImage = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        await productBarcodeApi.images.upload(productId, file)
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products', productId, 'images'] })
      await queryClient.invalidateQueries({ queryKey: ['products'] })
      toast.success('Image uploaded')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const removeImage = useMutation({
    mutationFn: (imageId: string) => productBarcodeApi.images.remove(productId, imageId),
    onMutate: (imageId) => setRemovingId(imageId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products', productId, 'images'] })
      await queryClient.invalidateQueries({ queryKey: ['products'] })
      toast.success('Image removed')
    },
    onError: (e) => toast.error(getApiErrorMessage(e)),
    onSettled: () => setRemovingId(null),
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

          <TabsContent value="barcodes" className="p-0">
            <ProductBarcodePanel
              barcodes={barcodes.data ?? []}
              loading={barcodes.isLoading}
              canWrite={canWrite}
              generating={generate.isPending}
              regenerating={regenerate.isPending}
              onGenerate={() => generate.mutate()}
              onRegenerate={() => regenerate.mutate()}
            />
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

          <TabsContent value="qr" className="p-0">
            <ProductQrPanel
              qr={qr.data}
              loading={qr.isLoading}
              canWrite={canWrite}
              generating={generateQr.isPending}
              onGenerate={() => generateQr.mutate()}
            />
          </TabsContent>

          <TabsContent value="images" className="p-4">
            <ImageGallery
              images={(images.data ?? []).map((img) => ({
                id: img.id,
                url: img.url,
                alt: img.objectKey,
                primary: img.primary,
                mimeType: img.mimeType,
              }))}
              canWrite={canWrite}
              uploading={uploadImage.isPending}
              removingId={removingId}
              onUpload={(files) => uploadImage.mutateAsync(files)}
              onRemove={(id) => removeImage.mutateAsync(id)}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
