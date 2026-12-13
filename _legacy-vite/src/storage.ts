import { initialState, type TripState } from './model'

const databaseName = 'roam-travel-budget'
const stateStore = 'app-state'
const outboxStore = 'outbox'
const ratesStore = 'exchange-rates'
const stateKey = 'trip'

let databasePromise: Promise<IDBDatabase> | undefined

function openDatabase() {
  if (!('indexedDB' in window)) return Promise.resolve(null)
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 2)
      request.onupgradeneeded = () => {
        const database = request.result
        if (!database.objectStoreNames.contains(stateStore)) database.createObjectStore(stateStore)
        if (!database.objectStoreNames.contains(outboxStore)) database.createObjectStore(outboxStore, { keyPath: 'id' })
        if (!database.objectStoreNames.contains(ratesStore)) database.createObjectStore(ratesStore)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('Could not open offline storage.'))
    })
  }
  return databasePromise
}

export async function loadState(): Promise<TripState> {
  const database = await openDatabase()
  if (!database) {
    const saved = localStorage.getItem('roam-trip-state')
    return saved ? JSON.parse(saved) as TripState : initialState
  }
  return new Promise((resolve, reject) => {
    const request = database.transaction(stateStore, 'readonly').objectStore(stateStore).get(stateKey)
    request.onsuccess = () => resolve((request.result as TripState | undefined) ?? initialState)
    request.onerror = () => reject(request.error ?? new Error('Could not read saved trip data.'))
  })
}

export async function saveState(state: TripState) {
  const database = await openDatabase()
  if (!database) {
    localStorage.setItem('roam-trip-state', JSON.stringify(state))
    return
  }
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction([stateStore, outboxStore], 'readwrite')
    transaction.objectStore(stateStore).put(state, stateKey)
    transaction.objectStore(outboxStore).put({
      id: 'latest-state',
      kind: 'state-update',
      updatedAt: state.updatedAt,
      synced: false,
    })
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('Could not save trip data offline.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('Trip data save was cancelled.'))
  })
}

export async function getCachedRate(key: string): Promise<number | undefined> {
  const database = await openDatabase()
  if (!database) {
    const saved = localStorage.getItem(`roam-rate:${key}`)
    return saved ? Number(saved) : undefined
  }
  return new Promise((resolve, reject) => {
    const request = database.transaction(ratesStore, 'readonly').objectStore(ratesStore).get(key)
    request.onsuccess = () => resolve(request.result as number | undefined)
    request.onerror = () => reject(request.error ?? new Error('Could not read the cached exchange rate.'))
  })
}

export async function cacheRate(key: string, rate: number) {
  const database = await openDatabase()
  if (!database) {
    localStorage.setItem(`roam-rate:${key}`, String(rate))
    return
  }
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(ratesStore, 'readwrite')
    transaction.objectStore(ratesStore).put(rate, key)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('Could not cache the exchange rate.'))
  })
}

export async function getQueuedChangeCount() {
  const database = await openDatabase()
  if (!database) return 0
  return new Promise<number>((resolve, reject) => {
    const request = database.transaction(outboxStore, 'readonly').objectStore(outboxStore).count()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not read pending sync status.'))
  })
}
