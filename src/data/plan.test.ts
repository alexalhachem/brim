import { describe, expect, it } from 'vitest'
import { nextPhase } from '../focus/timer'
import { addDays, dayOf, dueLabel, weekday } from './dates'
import { choreDueIn, closedRun, dayPlan, habitRun, nextClass } from './plan'
import { skyAt } from '../sky/sky'
import { defaultSettings, emptyDB, readDB } from './store'
import type { DB, Routine, Task } from './types'

const TODAY = '2026-12-28' // a Monday
const at = (h: number, m = 0) => new Date(2026, 11, 28, h, m)
const base = { updatedAt: '' }
const task = (id: string, t: Partial<Task> = {}): Task => ({ ...base, id, title: id, areaId: 'uni', kind: 'task', ...t })
const habit = (r: Partial<Routine> = {}): Routine => ({
  ...base, id: 'h', title: 'h', type: 'habit', days: [0, 1, 2, 3, 4, 5, 6], every: 7, startedOn: '2026-01-01', ...r,
})
const make = (p: Partial<DB>): DB => ({ ...emptyDB(), ...p })
const logs = (id: string, ...ago: number[]) =>
  ago.map((n) => ({ ...base, id: `${id}:${n}`, routineId: id, date: addDays(TODAY, -n) }))

describe('dates', () => {
  it('starts the week on Monday', () => expect(weekday(TODAY)).toBe(0))
  it('keeps 1 am in the evening before', () => {
    expect(dayOf(new Date(2026, 11, 29, 1))).toBe(TODAY)
    expect(dayOf(new Date(2026, 11, 29, 4))).toBe('2026-12-29')
  })
  it('crosses the year', () => expect(addDays('2026-12-31', 1)).toBe('2027-01-01'))
  it('labels late work', () => {
    expect(dueLabel(addDays(TODAY, -2), TODAY)).toBe('2 days late')
    expect(dueLabel(addDays(TODAY, 1), TODAY)).toBe('due tomorrow')
  })
})

describe('what is on today', () => {
  const ids = (d: DB) => dayPlan(d, TODAY, at(10)).tasks.map((t) => t.id)
  it('takes overdue, due and planned tasks, priorities first', () => {
    const d = make({
      tasks: [
        task('due', { due: TODAY }), task('late', { due: addDays(TODAY, -3) }), task('someday'),
        task('future', { due: addDays(TODAY, 2) }), task('star', { star: TODAY }), task('done', { due: TODAY, doneOn: TODAY }),
      ],
    })
    expect(ids(d)).toEqual(['star', 'late', 'due'])
    expect(dayPlan(d, TODAY, at(10)).comingUp.map((t) => t.id)).toEqual(['future'])
    expect(dayPlan(d, TODAY, at(10)).level).toBe(0.25)
  })
  it('leaves today when moved to tomorrow, even if due today, but still shows it is coming', () => {
    const d = make({ tasks: [task('a', { due: TODAY, plan: addDays(TODAY, 1) })] })
    expect(ids(d)).toEqual([])
    expect(dayPlan(d, TODAY, at(10)).comingUp).toHaveLength(1)
  })
  it('cuts a minimum day to the priorities', () => {
    const d = make({
      days: [{ ...base, id: TODAY, minimum: true }],
      tasks: [task('a', { due: TODAY }), task('star', { star: TODAY })],
      routines: [habit()],
    })
    const p = dayPlan(d, TODAY, at(10))
    expect(p.tasks.map((t) => t.id)).toEqual(['star'])
    expect(p.routines).toEqual([])
  })
  it('ignores deleted records', () => expect(ids(make({ tasks: [task('x', { due: TODAY, deletedAt: 'x' })] }))).toEqual([]))
  it('warns when estimates do not fit around classes', () => {
    const d = make({
      tasks: [task('a', { due: TODAY, minutes: 120 })],
      classes: [{ ...base, id: 'c', courseId: 'x', day: 0, start: '19:00', end: '21:00' }],
    })
    expect(dayPlan(d, TODAY, at(12)).overloaded).toBe(false)
    expect(dayPlan(d, TODAY, at(18, 30)).overloaded).toBe(true)
  })
})

describe('what comes next', () => {
  const d = make({
    tasks: [task('a', { due: TODAY })],
    classes: [{ ...base, id: 'c', courseId: 'x', day: 0, start: '10:00', end: '11:00' }],
  })
  it('is the task, until a class is close or running', () => {
    expect(dayPlan(d, TODAY, at(9, 30)).next?.type).toBe('task')
    expect(dayPlan(d, TODAY, at(9, 45)).next).toMatchObject({ type: 'class', running: false, minutes: 15 })
    expect(dayPlan(d, TODAY, at(10, 30)).next).toMatchObject({ type: 'class', running: true, minutes: 30 })
    expect(dayPlan(d, TODAY, at(11)).next?.type).toBe('task')
  })
  it('does not bring classes back after midnight', () =>
    expect(dayPlan(d, TODAY, new Date(2026, 11, 29, 1)).next?.type).toBe('task'))
})

describe('next class', () => {
  const slot = (id: string, day: number, start: string) => ({ ...base, id, courseId: 'x', day, start, end: '23:00' })
  const d = make({ classes: [slot('mon', 0, '10:00'), slot('thu', 3, '13:00')] })
  it('looks past classes that have started, and around the week', () => {
    expect(nextClass(d, 'x', TODAY, 9 * 60)?.slot.id).toBe('mon')
    expect(nextClass(d, 'x', TODAY, 10 * 60)?.slot.id).toBe('thu')
    expect(nextClass(make({ classes: [slot('mon', 0, '10:00')] }), 'x', TODAY, 11 * 60)?.date).toBe(addDays(TODAY, 7))
    expect(nextClass(d, 'other', TODAY, 0)).toBeUndefined()
  })
})

describe('runs', () => {
  const run = (...ago: number[]) => habitRun(make({ logs: logs('h', ...ago) }), habit(), TODAY)
  it('does not punish today before it is over', () => expect(run(1, 2, 3)).toBe(3))
  it('forgives one missed day', () => expect(run(0, 1, 3, 4)).toBe(4))
  it('ends after two in a row', () => expect(run(0, 1, 4, 5)).toBe(2))
  it('skips days a habit is not scheduled', () =>
    expect(habitRun(make({ logs: logs('h', 0, 7, 14) }), habit({ days: [0] }), TODAY)).toBe(3))
  it('counts closed days the same way', () =>
    expect(closedRun(make({ days: [1, 2, 4].map((n) => ({ ...base, id: addDays(TODAY, -n), closed: true })) }), TODAY)).toBe(3))
})

describe('chores', () => {
  const chore = habit({ id: 'c', type: 'chore', every: 7 })
  it('returns a set number of days after it was done', () => {
    expect(choreDueIn(make({ logs: logs('c', 5) }), chore, TODAY)).toBe(2)
    expect(choreDueIn(make({ logs: logs('c', 9) }), chore, TODAY)).toBe(-2)
    expect(choreDueIn(make({}), chore, TODAY)).toBe(0)
  })
})

describe('pomodoro', () => {
  it('gives the long break after the last round, then starts over', () => {
    expect(nextPhase({ phase: 'focus', round: 1 }, defaultSettings)).toMatchObject({ phase: 'short', minutes: 5 })
    expect(nextPhase({ phase: 'short', round: 1 }, defaultSettings)).toMatchObject({ phase: 'focus', round: 2 })
    expect(nextPhase({ phase: 'focus', round: 4 }, defaultSettings)).toMatchObject({ phase: 'long', minutes: 15 })
    expect(nextPhase({ phase: 'long', round: 4 }, defaultSettings)).toMatchObject({ phase: 'focus', round: 1 })
  })
})

describe('sky', () => {
  it('follows the clock', () =>
    expect([4, 5, 10, 17, 21].map((h) => skyAt(at(h)))).toEqual(['night', 'dawn', 'day', 'dusk', 'night']))
})

describe('backups', () => {
  it('round-trips', () => expect(readDB(JSON.stringify(emptyDB()))?.areas).toHaveLength(4))
  it('refuses anything else', () => {
    for (const bad of [null, '', 'nope', '{}', '{"version":1}', '{"version":1,"tasks":[null]}']) expect(readDB(bad)).toBeNull()
  })
})
