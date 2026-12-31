import { useEffect, useState } from 'react'
import { dayOf } from '../data/dates'
import { createStore } from '../data/store'
import type { Habit, Task } from '../data/types'

export type Tab = 'today' | 'tasks' | 'habits' | 'uni'

export type Sheet =
  /** `still` swaps the open sheet without sliding in a new one. */
  | { type: 'task'; id?: string; preset?: Partial<Task>; still?: boolean }
  | { type: 'habit'; id?: string; preset?: Partial<Habit>; still?: boolean }
  | { type: 'class'; id?: string; day?: number; courseId?: string }
  | { type: 'course'; id: string }
  | { type: 'course-form'; id?: string }
  | { type: 'areas' }
  | { type: 'settings' }
  | { type: 'focus'; taskId?: string }
  | { type: 'revision'; examId: string; topics?: string }
  | { type: 'flow' }
  | { type: 'close-day' }

const tabs: Tab[] = ['today', 'tasks', 'habits', 'uni']
const fromHash = (): Tab => tabs.find((t) => `#${t}` === location.hash) ?? 'today'

export const tab = createStore<Tab>(typeof location === 'undefined' ? 'today' : fromHash())
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => tab.set(fromHash()))
export const go = (t: Tab) => {
  try {
    history.replaceState(null, '', `#${t}`)
  } catch {
    /* Not allowed in some embedded pages. The tab still changes. */
  }
  tab.set(t)
  window.scrollTo(0, 0)
}

export const sheet = createStore<Sheet | null>(null)
export function open(s: Sheet) {
  // A plain message is about the screen before. One with an action can still be needed.
  if (!toasts.get()?.action) toasts.set(null)
  sheet.set(s)
}

/** Slides the open sheet away, then removes it. It ignores taps meanwhile, so nothing is saved twice. */
export function close() {
  const current = sheet.get()
  const el = document.querySelector<HTMLDialogElement>('dialog[open]')
  if (!current || !el || matchMedia('(prefers-reduced-motion: reduce)').matches) return sheet.set(null)
  if (el.inert) return
  el.inert = true
  const timing = { duration: 260, easing: 'cubic-bezier(.4,0,.7,.2)', fill: 'forwards' } as const
  el.animate([{}, { opacity: 0 }], { ...timing, pseudoElement: '::backdrop' })
  const away = el.classList.contains('sheet') ? { transform: `translateY(${el.offsetHeight}px)` } : { opacity: 0 }
  el.animate([{}, away], timing)
  setTimeout(() => {
    if (sheet.get() === current) sheet.set(null)
  }, 250)
}

type Toast = { text: string; action?: { label: string; run: () => void } }
export const toasts = createStore<Toast | null>(null)
let hide: ReturnType<typeof setTimeout>
export function toast(text: string, action?: Toast['action']) {
  toasts.set({ text, action })
  clearTimeout(hide)
  hide = setTimeout(() => toasts.set(null), action ? 6000 : 3500)
}

/** The current time, refreshed on an interval and whenever the app is reopened. */
export function useNow(everyMs = 20_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const update = () => setNow(new Date())
    const id = setInterval(update, everyMs)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', update)
    }
  }, [everyMs])
  return now
}

export const useToday = () => dayOf(useNow())
