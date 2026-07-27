import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader } from '@zxing/library'
import { Button, Card, CardContent } from '@/components/ui'
import { barcodeScannerService } from '@/lib/barcode/BarcodeScannerService'
import { scanApi } from '@/services/api'
import type { ScanHistoryEntry } from '@/types/api'
import { useQuery } from '@tanstack/react-query'

export function MobileScannerPage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const readerRef = useRef<BrowserMultiFormatReader | null>(null)
  const [active, setActive] = useState(false)
  const [lastScan, setLastScan] = useState<string | null>(null)
  const history = useQuery({
    queryKey: ['scan', 'history'],
    queryFn: () => scanApi.history({ page: 0, size: 20 }),
  })

  useEffect(() => {
    if (!active) {
      readerRef.current?.reset()
      return
    }
    const reader = new BrowserMultiFormatReader()
    readerRef.current = reader
    reader.decodeFromVideoDevice(null, videoRef.current!, (result) => {
      if (!result) return
      const text = result.getText()
      setLastScan(text)
      barcodeScannerService.submitManual(text)
      void scanApi.resolve({ barcode: text, source: 'CAMERA', module: 'MOBILE' })
    })
    return () => reader.reset()
  }, [active])

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardContent className="space-y-3 p-4">
          <video ref={videoRef} className="aspect-video w-full rounded-lg bg-black" muted playsInline />
          <Button onClick={() => setActive((v) => !v)}>{active ? 'Stop camera' : 'Start camera'}</Button>
          {lastScan ? <p className="font-mono text-sm">Last: {lastScan}</p> : null}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Recent scans</h3>
          <ul className="space-y-2 text-sm">
            {(history.data ?? []).map((row: ScanHistoryEntry) => (
              <li key={row.id} className="rounded border border-slate-200 px-3 py-2">
                <div className="font-mono">{row.barcode}</div>
                <div className="text-xs text-slate-500">
                  {row.source} · {row.success ? 'OK' : row.failureReason}
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
