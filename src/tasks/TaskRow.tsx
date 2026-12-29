import { Star } from 'lucide-react'
import { toggleStar, toggleTask } from '../data/actions'
import { addDays, dueLabel, duration, relativeDay } from '../data/dates'
import { focusedMinutes, sessionsOf } from '../data/plan'
import { db } from '../data/store'
import type { DB, Task } from '../data/types'
import { Check } from '../ui/parts'
import { open } from '../ui/ui'

/** "2 of 6 sessions done", or nothing when no revision is planned. */
export function revisionProgress(d: DB, exam: Task) {
  const all = sessionsOf(d, exam.id)
  return all.length ? `${all.filter((t) => t.doneOn).length} of ${all.length} ${all.length === 1 ? 'session' : 'sessions'} done` : undefined
}

export function taskMeta(d: DB, t: Task, today: string, showArea = true) {
  const course = d.courses.find((c) => c.id === t.courseId && !c.deletedAt)?.name
  const area = d.areas.find((a) => a.id === t.areaId && !a.deletedAt)?.name
  const spent = focusedMinutes(d, t.id)
  const isExam = t.kind === 'exam'
  // Without a deadline to show, say which day it is waiting for.
  const waiting = !t.doneOn && t.plan && t.plan > today && t.plan !== t.due
  return [
    course ?? (showArea ? area : undefined),
    t.kind === 'revision' && !waiting && 'revision',
    isExam && (t.doneOn || !t.due) && 'exam',
    t.due && !t.doneOn && (isExam ? dueLabel(t.due, today).replace(/^due/, 'exam') : dueLabel(t.due, today)),
    isExam && !t.doneOn && t.due && t.due > addDays(today, 1) && (revisionProgress(d, t) ?? 'no revision yet'),
    waiting && `planned ${relativeDay(t.plan!, today)}`,
    t.weekly && !t.doneOn && 'weekly',
    spent ? `${duration(spent)} focused` : t.minutes && !t.doneOn && duration(t.minutes),
  ].filter(Boolean).join(', ')
}

export function TaskRow({ task, today, showArea }: { task: Task; today: string; showArea?: boolean }) {
  const d = db.use()
  const late = !!task.due && !task.doneOn && task.due < today
  const starred = task.star === today
  const meta = taskMeta(d, task, today, showArea)
  return (
    <li className={task.doneOn ? 'row row-done' : 'row'}>
      <Check done={!!task.doneOn} label={task.title} onClick={() => toggleTask(task, today)} />
      <button type="button" className="row-main" onClick={() => open({ type: 'task', id: task.id })}>
        <span className="row-title">{task.title}</span>
        {meta && <span className={late ? 'row-meta late' : 'row-meta'}>{meta}</span>}
      </button>
      {!task.doneOn && (
        <button type="button" className="icon-button star" aria-pressed={starred}
          aria-label={starred ? `Remove ${task.title} from priorities` : `Make ${task.title} a priority today`}
          onClick={() => toggleStar(task, today)}>
          <Star size={20} fill={starred ? 'currentColor' : 'none'} />
        </button>
      )}
    </li>
  )
}
