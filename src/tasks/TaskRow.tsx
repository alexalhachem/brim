import { Star } from 'lucide-react'
import { toggleStar, toggleTask } from '../data/actions'
import { dueLabel, duration } from '../data/dates'
import { focusedMinutes } from '../data/plan'
import { db } from '../data/store'
import type { DB, Task } from '../data/types'
import { Check } from '../ui/parts'
import { open } from '../ui/ui'

const KIND = { task: '', homework: '', exam: 'Exam', revision: 'Revision' }

export function taskMeta(d: DB, t: Task, today: string, showArea = true) {
  const course = d.courses.find((c) => c.id === t.courseId && !c.deletedAt)?.name
  const area = d.areas.find((a) => a.id === t.areaId && !a.deletedAt)?.name
  const spent = focusedMinutes(d, t.id)
  return [
    course ?? (showArea ? area : undefined),
    KIND[t.kind],
    t.due && !t.doneOn && dueLabel(t.due, today),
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
