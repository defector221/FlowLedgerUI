import type { BarcodeProvider } from './BarcodeProvider'

/** Stub for Sprint 5 ZXing camera integration. */
export class CameraProvider implements BarcodeProvider {
  readonly source = 'CAMERA' as const

  start(): void {
    // TODO: @zxing/browser integration
  }

  stop(): void {
    // no-op
  }
}

export const cameraProvider = new CameraProvider()
