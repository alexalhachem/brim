import { toast } from '../ui/ui'
import { addDays, relativeDay } from './dates'
import { habitDone, LAST_SESSION, MAX_PRIORITIES, nextTime, sessionsOf, spreadDays } from './plan'
import { db, live, put, remove, restore } from './store'
import type { Table, Task } from './types'

export function toggleTask(t: Task, today: string) {
  const finishing = !t.doneOn
  put('tasks', { id: t.id, plan: t.plan, doneOn: finishing ? today : undefined })
  // Its id depends on the date, so ticking twice never makes two copies.
  const next = nextTime(t, finishing ? today : t.doneOn!)
  if (next) {
    const old = db.get().tasks.find((x) => x.id === next.id)
    if (finishing && !old?.doneOn) put('tasks', next)
    else if (old && !old.doneOn) remove('tasks', next.id)
  }
  const left = t.kind === 'exam' && finishing ? openSessions(t.id) : []
  if (left.length) {
    left.forEach((x) => remove('tasks', x.id))
    toast(`Cleared ${left.length} revision ${left.length === 1 ? 'session' : 'sessions'}`, { label: 'Keep', run: () => left.forEach((x) => restore('tasks', x.id)) })
  }
}

const openSessions = (examId: string) => sessionsOf(db.get(), examId).filter((t) => !t.doneOn)

/** Gives the sessions that are left new days, after some were missed or the exam moved. */
export function spreadAgain(exam: Task, today: string) {
  const left = openSessions(exam.id)
  if (!left.length || !exam.due) return
  const others = { ...db.get(), tasks: db.get().tasks.filter((t) => !left.includes(t)) }
  const dates = spreadDays(others, left.length, today, exam.due, left.at(-1)!.title === LAST_SESSION)
  left.forEach((t, i) => put('tasks', { id: t.id, plan: dates[i], star: undefined }))
  toast(`Next session ${relativeDay(dates[0], today)}`, { label: 'Undo', run: () => left.forEach((t) => put('tasks', { id: t.id, plan: t.plan, star: t.star })) })
}

/** Leaves out one time of a repeating task and waits for the next, or ends it if there is none. */
export function skip(t: Task, today: string) {
  const next = nextTime(t, today)
  if (next) put('tasks', { id: t.id, title: next.title, plan: next.plan, due: next.due, star: undefined })
  else remove('tasks', t.id)
  toast(next ? `Skipped. Next ${relativeDay((next.due ?? next.plan)!, today)}` : 'Skipped. That was the last one', {
    label: 'Undo', run: () => put('tasks', { id: t.id, title: t.title, plan: t.plan, due: t.due, star: t.star, deletedAt: null }),
  })
}

export function toggleHabit(habitId: string, date: string) {
  const done = habitDone(db.get(), habitId, date)
  put('logs', { id: `${habitId}:${date}`, habitId, date, deletedAt: done ? new Date().toISOString() : null })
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

/** Moves tasks to tomorrow, and can take it back. */
export function putOff(tasks: Task[], today: string) {
  tasks.forEach((t) => moveToTomorrow(t, today))
  toast(tasks.length === 1 ? 'Moved to tomorrow' : `Moved ${tasks.length} tasks to tomorrow`, {
    label: 'Undo', run: () => tasks.forEach((t) => put('tasks', { id: t.id, plan: t.plan, star: t.star })),
  })
}

/** Deleting an exam takes its open revision sessions with it. */
export function removeWithUndo(table: Table, id: string, name: string) {
  const ids = [id, ...(table === 'tasks' ? openSessions(id).map((t) => t.id) : [])]
  ids.forEach((x) => remove(table, x))
  toast(`Deleted ${name}`, { label: 'Undo', run: () => ids.forEach((x) => restore(table, x)) })
}
