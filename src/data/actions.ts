import { toast } from '../ui/ui'
import { addDays } from './dates'
import { MAX_PRIORITIES, routineDone } from './plan'
import { db, live, put, remove, restore } from './store'
import { tick } from '../ui/sound'
import type { Table, Task } from './types'

export function toggleTask(t: Task, today: string) {
  if (!t.doneOn) tick()
  put('tasks', { id: t.id, doneOn: t.doneOn ? undefined : today })
}

export function toggleRoutine(routineId: string, date: string) {
  const done = routineDone(db.get(), routineId, date)
  if (!done) tick()
  put('logs', { id: `${routineId}:${date}`, routineId, date, deletedAt: done ? new Date().toISOString() : null })
}

/** Three priorities a day, no more. */
export function toggleStar(t: Task, date: string) {
  if (t.star === date) return void put('tasks', { id: t.id, star: undefined })
  if (live(db.get().tasks).filter((x) => x.star === date).length >= MAX_PRIORITIES)
    return toast('Three priorities is the limit. Remove one first.')
  put('tasks', { id: t.id, star: date, plan: date })
}

export const moveToTomorrow = (t: Task, today: string) =>
  put('tasks', { id: t.id, plan: addDays(today, 1), star: undefined })

export function removeWithUndo(table: Table, id: string, name: string) {
  remove(table, id)
  toast(`Deleted ${name}`, { label: 'Undo', run: () => restore(table, id) })
}
