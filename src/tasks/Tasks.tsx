import { useState } from 'react'
import { addDays } from '../data/dates'
import { byUrgency, openTasks, waitsWithExam } from '../data/plan'
import { db, live } from '../data/store'
import type { Task } from '../data/types'
import { Choice, Empty } from '../ui/parts'
import { useGlide } from '../ui/useGlide'
import { open, useToday } from '../ui/ui'
import { TaskRow } from './TaskRow'

/** Every task there is, by when it is on. */
export function Tasks() {
  const d = db.use()
  const today = useToday()
  const page = useGlide()
  const [areaId, setArea] = useState('all')
  const areas = live(d.areas)
  const area = areas.find((a) => a.id === areaId)
  const inArea = (t: Task) => !area || t.areaId === area.id
  const tasks = openTasks(d, today).filter((t) => inArea(t) && !waitsWithExam(d, t, today)).sort(byUrgency(today))
  const done = live(d.tasks).filter((t) => t.doneOn && inArea(t)).sort((a, b) => b.doneOn!.localeCompare(a.doneOn!)).slice(0, 20)
  const day = (t: Task) => (t.star === today ? today : t.plan ?? t.due)
  const between = (from: string, to: string) => tasks.filter((t) => { const on = day(t); return !!on && on >= from && on <= to })
  const groups: [string, Task[]][] = [
    ['Today', between('', today)],
    ['Next 7 days', between(addDays(today, 1), addDays(today, 7))],
    ['Later', between(addDays(today, 8), '9999')],
    ['No date yet', tasks.filter((t) => !day(t))],
    ['Done', done],
  ]

  return (
    <main className="page" ref={page}>
      <header className="page-head">
        <h1>Tasks</h1>
        <button type="button" className="text-button" onClick={() => open({ type: 'areas' })}>Edit types</button>
      </header>
      <Choice label="Filter by type" value={area?.id ?? 'all'} onChange={setArea}
        options={[{ value: 'all', label: 'All' }, ...areas.map((a) => ({ value: a.id, label: a.name }))]} />
      {!tasks.length && (
        <Empty action="Add a task" onAction={() => open({ type: 'task', preset: area && { areaId: area.id } })}>
          {area ? `Nothing open in ${area.name}.` : 'Nothing open. Put everything on your mind in here, then forget it until its day comes.'}
        </Empty>
      )}
      {groups.map(([name, list]) => !!list.length && (
        <section key={name}><h2>{name}</h2><ul className="rows">{list.map((t) => <TaskRow key={t.id} task={t} today={today} showArea={!area} />)}</ul></section>
      ))}
    </main>
  )
}
