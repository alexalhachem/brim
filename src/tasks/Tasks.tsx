import { useState } from 'react'
import { byUrgency, waitsWithExam } from '../data/plan'
import { db, live } from '../data/store'
import { Empty } from '../ui/parts'
import { useGlide } from '../ui/useGlide'
import { open, useToday } from '../ui/ui'
import { TaskRow } from './TaskRow'

export function Tasks() {
  const d = db.use()
  const today = useToday()
  const page = useGlide()
  const [areaId, setArea] = useState('all')
  const areas = live(d.areas)
  const area = areas.find((a) => a.id === areaId)
  const tasks = live(d.tasks).filter((t) => !area || t.areaId === area.id)
  const openTasks = tasks.filter((t) => !t.doneOn && !waitsWithExam(d, t, today)).sort(byUrgency(today))
  const dated = openTasks.filter((t) => t.due || (t.plan && t.plan >= today) || t.star === today)
  const someday = openTasks.filter((t) => !dated.includes(t))
  const done = tasks.filter((t) => t.doneOn).sort((a, b) => b.doneOn!.localeCompare(a.doneOn!)).slice(0, 20)
  const row = (t: (typeof tasks)[number]) => <TaskRow key={t.id} task={t} today={today} showArea={!area} />

  return (
    <main className="page" ref={page}>
      <header className="page-head">
        <h1>Tasks</h1>
        <button type="button" className="text-button" onClick={() => open({ type: 'areas' })}>Edit areas</button>
      </header>
      <div className="filter" role="group" aria-label="Filter by area">
        {[{ id: 'all', name: 'All' }, ...areas].map((a) => (
          <button type="button" key={a.id} aria-pressed={a.id === (area?.id ?? 'all')} onClick={() => setArea(a.id)}>{a.name}</button>
        ))}
      </div>
      {!openTasks.length && (
        <Empty action="Add a task" onAction={() => open({ type: 'task', preset: area && { areaId: area.id } })}>
          {area ? `Nothing open in ${area.name}.` : 'Nothing open. Put everything on your mind in here, then forget it until its day comes.'}
        </Empty>
      )}
      {!!dated.length && <section><h2>Scheduled</h2><ul className="rows">{dated.map(row)}</ul></section>}
      {!!someday.length && <section><h2>No date yet</h2><ul className="rows">{someday.map(row)}</ul></section>}
      {!!done.length && <section><h2>Done</h2><ul className="rows">{done.map(row)}</ul></section>}
    </main>
  )
}
