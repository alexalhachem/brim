/** Turns data from earlier versions of the app into what it uses now. Nothing that was entered may get lost. */
import { addDays, dayOf, firstOn, weekday } from './dates'
import type { Area, Habit, Log, Repeat, Task } from './types'

type OldRoutine = Habit & { type: 'habit' | 'chore'; every: number }
type OldLog = Omit<Log, 'habitId'> & { routineId: string }
type OldTask = Task & { weekly?: boolean }

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]

/** Version 1 had chores next to habits, and tasks could only repeat weekly. Now a chore is a task that repeats. */
function fromVersion1(old: any) {
  const now = new Date().toISOString()
  const today = dayOf(new Date())
  const { routines, logs, ...rest } = old as { routines: OldRoutine[]; logs: OldLog[]; tasks: OldTask[]; areas: Area[] }
  const areas = rest.areas.map((a) => (a.id === 'home' && a.name === 'Home' ? { ...a, name: 'Chores', updatedAt: now } : a))
  const usable = areas.filter((a) => !a.deletedAt)
  const areaId = (usable.find((a) => a.id === 'home') ?? usable.find((a) => a.id !== 'uni') ?? areas[0])?.id ?? 'home'
  const chores = new Map(routines.filter((r) => r.type === 'chore').map((r) => [r.id, r]))

  const tasks: Task[] = rest.tasks.map(({ weekly, ...t }) => {
    if (!weekly) return t
    const on = t.due ?? t.plan ?? t.doneOn ?? today
    return { ...t, repeat: { days: [weekday(on)] }, plan: t.due ? t.plan : t.plan ?? on }
  })
  const times = new Map<string, string>()
  for (const l of logs) {
    const chore = chores.get(l.routineId)
    if (!chore || l.deletedAt) continue
    if (l.date > (times.get(chore.id) ?? '')) times.set(chore.id, l.date)
    tasks.push({ id: `${chore.id}~${l.date}`, title: chore.title, areaId, kind: 'task', plan: l.date, doneOn: l.date, updatedAt: now })
  }
  for (const c of chores.values()) {
    const last = times.get(c.id)
    const repeat: Repeat = c.every === 1 ? { days: EVERY_DAY } : c.every === 7 ? { days: [weekday(last ?? c.startedOn)] } : { every: c.every }
    const next = last ? addDays(last, c.every) : c.startedOn
    const plan = repeat.days && next < today ? firstOn(repeat.days, today) : next
    tasks.push({ id: c.id, title: c.title, areaId, kind: 'task', plan, repeat, updatedAt: now, deletedAt: c.deletedAt })
  }

  return {
    ...rest, version: 2, areas, tasks,
    habits: routines.filter((r) => r.type !== 'chore').map(({ type, every, ...h }) => h),
    logs: logs.filter((l) => !chores.has(l.routineId)).map(({ routineId, ...l }) => ({ ...l, habitId: routineId })),
  }
}

export const upgrade = (data: any) => (data?.version === 1 ? fromVersion1(data) : data)
