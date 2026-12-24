import type { Progress } from './model'
import { initialProgress } from './model'

const DB_NAME = 'cozyroom-local'
const STORE = 'state'
let memoryFallback: Progress | undefined

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('IndexedDB unavailable'))
    const request = indexedDB.open(DB_NAME, 2)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
      if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
export async function loadProgress(): Promise<Progress> {
  if (memoryFallback) return structuredClone(memoryFallback)
  try {
    const db = await openDb()
    const value = await new Promise<Progress | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly'); const req = tx.objectStore(STORE).get('progress')
      req.onsuccess = () => resolve(req.result as Progress | undefined); req.onerror = () => reject(req.error)
    })
    db.close(); memoryFallback = value ?? initialProgress(); return structuredClone(memoryFallback)
  } catch { memoryFallback ??= initialProgress(); return structuredClone(memoryFallback) }
}
export async function saveProgress(progress: Progress): Promise<void> {
  memoryFallback = structuredClone(progress)
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(progress, 'progress')
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error)
    }); db.close()
  } catch { /* memory fallback keeps the current session usable */ }
}
export async function saveAudio(key: string, file: Blob) {
  const db = await openDb(); await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('audio', 'readwrite'); tx.objectStore('audio').put(file, key)
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error)
  }); db.close()
}
export async function loadAudio(key: string): Promise<Blob | undefined> {
  const db = await openDb(); const result = await new Promise<Blob | undefined>((resolve, reject) => {
    const req = db.transaction('audio', 'readonly').objectStore('audio').get(key)
    req.onsuccess = () => resolve(req.result as Blob | undefined); req.onerror = () => reject(req.error)
  }); db.close(); return result
}
export async function deleteAudio(key: string) {
  const db = await openDb(); await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('audio', 'readwrite'); tx.objectStore('audio').delete(key)
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error)
  }); db.close()
}
