import type { CachedProduct } from '../types'

export interface BarcodeCache {
  get(barcode: string): Promise<CachedProduct | null>
  put(barcode: string, product: CachedProduct): Promise<void>
  syncPending?(): Promise<void>
}

export class NoOpBarcodeCache implements BarcodeCache {
  async get(): Promise<CachedProduct | null> {
    return null
  }

  async put(): Promise<void> {
    // IndexedDB offline cache — future phase
  }
}

export class IndexedDBBarcodeCache implements BarcodeCache {
  async get(): Promise<CachedProduct | null> {
    return null
  }

  async put(): Promise<void> {
    // TODO: IndexedDB implementation (Sprint 5)
  }

  async syncPending(): Promise<void> {
    // TODO: flush pending scans when online
  }
}
