import type { AppStateV2 } from '../domain/types'

const DB_NAME = 'ldc-v2'
const DB_VERSION = 1
const STORE_NAME = 'state'
const ROOT_KEY = 'root'

export interface StorageDiagnostics {
  persisted: boolean | null
  usageBytes: number | null
  quotaBytes: number | null
  backend: 'indexeddb' | 'memory'
}

let memoryFallback: AppStateV2 | null = null

function hasIndexedDb(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined'
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'))
  })
}

export function isValidAppStateV2(value: unknown): value is AppStateV2 {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const v = value as Record<string, unknown>
  return (
    v.schemaVersion === 2 &&
    typeof v.settings === 'object' &&
    v.settings !== null &&
    Array.isArray(v.stores) &&
    Array.isArray(v.recipients) &&
    Array.isArray(v.productGroups) &&
    Array.isArray(v.products) &&
    Array.isArray(v.trips) &&
    Array.isArray(v.lists) &&
    Array.isArray(v.inventoryEvents)
  )
}

export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist()
    }
  } catch {
    return null
  }
  return null
}

export async function loadAppState(): Promise<{ state: AppStateV2 | null; error: string | null }> {
  if (!hasIndexedDb()) {
    return { state: memoryFallback, error: null }
  }

  try {
    const db = await openDatabase()
    try {
      const value = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const store = tx.objectStore(STORE_NAME)
        const req = store.get(ROOT_KEY)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'))
      })

      if (value === undefined || value === null) {
        return { state: null, error: null }
      }
      if (!isValidAppStateV2(value)) {
        return { state: null, error: 'Corrupt or incompatible stored schema' }
      }
      return { state: value, error: null }
    } finally {
      db.close()
    }
  } catch (err) {
    return {
      state: null,
      error: err instanceof Error ? err.message : 'Storage load failed',
    }
  }
}

export async function saveAppState(state: AppStateV2): Promise<{ ok: boolean; error: string | null }> {
  if (!hasIndexedDb()) {
    memoryFallback = state
    return { ok: true, error: null }
  }

  try {
    const db = await openDatabase()
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        const store = tx.objectStore(STORE_NAME)
        const req = store.put(state, ROOT_KEY)
        req.onsuccess = () => resolve()
        req.onerror = () => reject(req.error ?? new Error('IndexedDB write failed'))
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      })
      return { ok: true, error: null }
    } finally {
      db.close()
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Storage save failed',
    }
  }
}

export async function clearAppState(): Promise<void> {
  memoryFallback = null
  if (!hasIndexedDb()) return
  try {
    const db = await openDatabase()
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        tx.objectStore(STORE_NAME).delete(ROOT_KEY)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB clear failed'))
      })
    } finally {
      db.close()
    }
  } catch {
    // Ignore clear error during recovery
  }
}

export async function getStorageDiagnostics(): Promise<StorageDiagnostics> {
  if (!hasIndexedDb()) {
    return { persisted: null, usageBytes: null, quotaBytes: null, backend: 'memory' }
  }
  let persisted: boolean | null = null
  let usageBytes: number | null = null
  let quotaBytes: number | null = null
  try {
    if (typeof navigator !== 'undefined' && navigator.storage) {
      if (navigator.storage.persisted) {
        persisted = await navigator.storage.persisted()
      }
      if (navigator.storage.estimate) {
        const est = await navigator.storage.estimate()
        usageBytes = est.usage ?? null
        quotaBytes = est.quota ?? null
      }
    }
  } catch {
    // Optional diagnostics API
  }
  return { persisted, usageBytes, quotaBytes, backend: 'indexeddb' }
}
