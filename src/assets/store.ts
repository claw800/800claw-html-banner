import type { AssetRole, BrandAsset } from '../poster/types'

const DB_NAME = 'banner.brandkit'
const STORE = 'assets'
const VERSION = 1

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'))
  })
}

async function withStore<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const store = tx.objectStore(STORE)
    const req = fn(store)
    let result: unknown
    if (req) req.onsuccess = () => (result = req.result)
    tx.oncomplete = () => {
      db.close()
      resolve(result as T)
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error ?? new Error('IndexedDB transaction failed'))
    }
  })
}

export async function loadAssets(): Promise<BrandAsset[]> {
  const rows = (await withStore<BrandAsset[]>('readonly', (s) => s.getAll())) ?? []
  // Newest first keeps the tray stable between reloads.
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

export async function putAsset(asset: BrandAsset): Promise<void> {
  await withStore('readwrite', (s) => s.put(asset))
}

export async function deleteAsset(id: string): Promise<void> {
  await withStore('readwrite', (s) => s.delete(id))
}

export interface PickedFile {
  asset: BrandAsset
}

/** Read an image file into a data URL plus intrinsic size and alpha probe. */
export async function ingestFile(file: File, role: AssetRole): Promise<PickedFile> {
  const dataUrl = await readAsDataUrl(file)
  const img = await loadImage(dataUrl)
  return {
    asset: {
      id: `a_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      role,
      name: file.name.replace(/\.[^.]+$/, ''),
      dataUrl,
      w: img.naturalWidth,
      h: img.naturalHeight,
      hasAlpha: await detectAlpha(img),
    },
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsDataURL(file)
  })
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image decode failed'))
    img.src = src
  })
}

/** Cheap alpha probe: sample a 24x24 grid and look for transparent corners. */
async function detectAlpha(img: HTMLImageElement): Promise<boolean> {
  const size = 24
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return false
  ctx.drawImage(img, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 240) return true
  }
  return false
}

/**
 * Which slot a dropped asset should fill. Role-first, then a shape hint: a
 * wide mark is more likely a logo than a product shot.
 */
export function suggestRole(asset: BrandAsset): AssetRole {
  const ratio = asset.w / asset.h
  if (asset.hasAlpha && ratio > 1.2 && asset.w < 900) return 'logo'
  if (ratio > 2.2) return 'background'
  return 'product'
}
