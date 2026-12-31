import { useSyncExternalStore } from 'react'
import type { DB, Rec, Settings, Table } from './types'
import { upgrade } from './upgrade'

export function createStore<T>(initial: T, onChange?: (value: T) => void) {
  let value = initial
  const listeners = new Set<() => void>()
  const subscribe = (fn: () => void) => {
    listeners.add(fn)
    return () => void listeners.delete(fn)
  }
  return {
    get: () => value,
    set(next: T, silent = false) {
      value = next
      if (!silent) onChange?.(next)
      listeners.forEach((fn) => fn())
    },
    use: () => useSyncExternalStore(subscribe, () => value),
  }
}

const KEY = 'brim.db'
const stamp = () => new Date().toISOString()
export const newId = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)

export const defaultSettings: Settings = { focus: 25, short: 5, long: 15, rounds: 4, sound: false, sky: 'auto' }

export function emptyDB(): DB {
  const area = (id: string, name: string) => ({ id, name, updatedAt: stamp() })
  return {
    version: 2,
    courses: [],
    classes: [],
    areas: [area('uni', 'Uni'), area('personal', 'Personal'), area('home', 'Chores'), area('work', 'Work')],
    tasks: [],
    habits: [],
    logs: [],
    days: [],
    sessions: [],
    settings: defaultSettings,
  }
}

const TABLES: Table[] = ['courses', 'classes', 'areas', 'tasks', 'habits', 'logs', 'days', 'sessions']

/** Accepts anything, returns a usable DB or null. Used for loading and for restoring a backup. */
export function readDB(raw: string | null): DB | null {
  if (!raw) return null
  try {
    const data = upgrade(JSON.parse(raw))
    if (data?.version !== 2) return null
    if (!TABLES.every((t) => Array.isArray(data[t]) && data[t].every((r: Rec) => typeof r?.id === 'string'))) return null
    return { ...data, settings: { ...defaultSettings, ...data.settings } }
  } catch {
    return null
  }
}

/** False in tests, and in browsers or embedded pages that block storage. Reading it can throw, not just be missing. */
export const hasStorage = (() => {
  try {
    return !!localStorage
  } catch {
    return false
  }
})()
export const saveFailed = createStore(false)

/** After an update changed how things are stored, the old data stays aside in case something is missing. */
function keepOld(raw: string, next: DB) {
  try {
    localStorage.setItem(`${KEY}.before-update`, raw)
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* Storage is full. The old data is still in place and gets converted again next time. */
  }
}

function load(): DB {
  if (!hasStorage) return emptyDB()
  const raw = localStorage.getItem(KEY)
  const db = readDB(raw)
  // Never overwrite data we could not read: keep a copy aside first.
  if (raw && !db) localStorage.setItem(`${KEY}.unreadable`, raw)
  if (raw && db && JSON.parse(raw).version !== db.version) keepOld(raw, db)
  return db ?? emptyDB()
}

export const db = createStore<DB>(load(), (next) => {
  if (!hasStorage) return
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
    if (saveFailed.get()) saveFailed.set(false)
  } catch {
    saveFailed.set(true)
  }
})

// Two open tabs stay in step instead of overwriting each other.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    const next = e.key === KEY ? readDB(e.newValue) : null
    if (next) db.set(next, true)
  })
}

export const live = <T extends Rec>(rows: T[]) => rows.filter((r) => !r.deletedAt)

type Row<T extends Table> = DB[T][number]

/** Creates or updates one record. */
export function put<T extends Table>(table: T, row: Partial<Row<T>> & { id?: string }) {
  const state = db.get()
  const rows = state[table] as Row<T>[]
  const id = row.id ?? newId()
  const old = rows.find((r) => r.id === id)
  const next = { ...old, ...row, id, updatedAt: stamp() } as Row<T>
  db.set({ ...state, [table]: old ? rows.map((r) => (r.id === id ? next : r)) : [...rows, next] })
  return id
}

export const remove = (table: Table, id: string) => put(table, { id, deletedAt: stamp() })
export const restore = (table: Table, id: string) => put(table, { id, deletedAt: null })
export const saveSettings = (s: Partial<Settings>) => {
  const state = db.get()
  db.set({ ...state, settings: { ...state.settings, ...s } })
}
