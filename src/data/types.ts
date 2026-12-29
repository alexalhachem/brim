import type { Sky } from '../sky/sky'

/** Every record carries an id, updatedAt and a soft-delete flag, so syncing can be added later without a rebuild. */
export type Rec = { id: string; updatedAt: string; deletedAt?: string | null }

export type Course = Rec & { name: string }

/** A weekly class. day: 0 = Monday ... 6 = Sunday. Times are "HH:MM". */
export type ClassSlot = Rec & { courseId: string; day: number; start: string; end: string; room?: string }

export type Area = Rec & { name: string }

export type TaskKind = 'task' | 'homework' | 'exam' | 'revision'

/** All dates are local "YYYY-MM-DD" strings. */
export type Task = Rec & {
  title: string
  areaId: string
  kind: TaskKind
  courseId?: string
  /** When it must be finished. */
  due?: string
  /** The day I intend to work on it. */
  plan?: string
  /** The day it is one of the three priorities for. */
  star?: string
  minutes?: number
  firstStep?: string
  /** Finishing it adds the same task a week later. */
  weekly?: boolean
  /** The exam a revision session belongs to. */
  examId?: string
  doneOn?: string
}

/** Habits run on chosen weekdays. Chores come back a number of days after they were last done. */
export type Routine = Rec & { title: string; type: 'habit' | 'chore'; days: number[]; every: number; startedOn: string }

export type Log = Rec & { routineId: string; date: string }

/** id is the date. */
export type Day = Rec & { closed?: boolean; minimum?: boolean }

export type Session = Rec & { taskId?: string; date: string; minutes: number }

export type Settings = { focus: number; short: number; long: number; rounds: number; sound: boolean; sky: 'auto' | Sky }

export type DB = {
  version: 1
  courses: Course[]
  classes: ClassSlot[]
  areas: Area[]
  tasks: Task[]
  routines: Routine[]
  logs: Log[]
  days: Day[]
  sessions: Session[]
  settings: Settings
}

export type Table = Exclude<keyof DB, 'version' | 'settings'>
