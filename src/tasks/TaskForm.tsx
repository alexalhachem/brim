import { Play } from 'lucide-react'
import { useState } from 'react'
import { removeWithUndo } from '../data/actions'
import { addDays, duration } from '../data/dates'
import { db, live, put } from '../data/store'
import type { Task, TaskKind } from '../data/types'
import { Choice, Field, SheetFrame, Stepper } from '../ui/parts'
import { close, open, toast, useToday } from '../ui/ui'

const KINDS: { value: TaskKind; label: string }[] = [
  { value: 'homework', label: 'Homework' }, { value: 'exam', label: 'Exam' },
  { value: 'revision', label: 'Revision' }, { value: 'task', label: 'Other' },
]

export function TaskForm({ id, preset }: { id?: string; preset?: Partial<Task> }) {
  const d = db.use()
  const today = useToday()
  const old = d.tasks.find((t) => t.id === id)
  const areas = live(d.areas)
  const courses = live(d.courses)
  const [t, setT] = useState<Partial<Task>>(() => {
    if (old) return old
    const areaId = areas.some((a) => a.id === preset?.areaId) ? preset!.areaId : areas.find((a) => a.id !== 'uni')?.id ?? areas[0]?.id
    return { kind: 'task', ...preset, areaId }
  })
  const [error, setError] = useState('')
  const [more, setMore] = useState(!!(old?.minutes || old?.firstStep))
  const set = (p: Partial<Task>) => setT((x) => ({ ...x, ...p }))
  const isUni = t.areaId === 'uni'

  const save = () => {
    const title = t.title?.trim()
    if (!title) return setError('Give it a name first.')
    put('tasks', { ...t, title, kind: isUni ? t.kind : 'task', courseId: isUni ? t.courseId || undefined : undefined })
    if (!old) toast(t.plan === today || (t.due && t.due <= today) ? 'Added to today' : 'Added')
    close()
  }

  return (
    <SheetFrame title={old ? 'Edit task' : 'New task'} action="Save" onSubmit={save}>
      <Field label="What needs doing?" hint={error}>
        <input autoFocus={!old} value={t.title ?? ''} aria-invalid={!!error} enterKeyHint="done"
          onChange={(e) => { set({ title: e.target.value }); setError('') }} />
      </Field>
      {areas.length > 0 && (
        <Choice label="Area" value={t.areaId ?? ''} onChange={(areaId) => set({ areaId, kind: areaId === 'uni' && t.kind === 'task' && !old ? 'homework' : t.kind })}
          options={areas.map((a) => ({ value: a.id, label: a.name }))} />
      )}
      {isUni && (
        <>
          <Choice label="Kind" value={t.kind ?? 'task'} options={KINDS} onChange={(kind) => set({ kind })} />
          {courses.length > 0 && (
            <Field label="Course">
              <select value={t.courseId ?? ''} onChange={(e) => set({ courseId: e.target.value })}>
                <option value="">None</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
          )}
        </>
      )}
      <div className="field">
        <span className="field-label">Do it on</span>
        <Choice label="Do it on" value={t.plan === today ? 'today' : t.plan === addDays(today, 1) ? 'tomorrow' : t.plan ? 'other' : 'none'}
          onChange={(v) => set({ plan: v === 'today' ? today : v === 'tomorrow' ? addDays(today, 1) : v === 'other' ? t.plan ?? addDays(today, 2) : undefined })}
          options={[{ value: 'none', label: 'Not set' }, { value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }, { value: 'other', label: 'Pick' }]} />
        {t.plan && t.plan !== today && t.plan !== addDays(today, 1) && (
          <input type="date" aria-label="Date to do it" value={t.plan} onChange={(e) => set({ plan: e.target.value || undefined })} />
        )}
      </div>
      <Field label="Deadline">
        <input type="date" value={t.due ?? ''} onChange={(e) => set({ due: e.target.value || undefined })} />
      </Field>
      {more ? (
        <>
          <Stepper label="Time needed" value={t.minutes} step={15} empty="Not set" unit={duration} onChange={(minutes) => set({ minutes })} />
          <Field label="Smallest first step" hint="Something you could do in two minutes, like opening the book on the right page.">
            <input value={t.firstStep ?? ''} onChange={(e) => set({ firstStep: e.target.value || undefined })} />
          </Field>
        </>
      ) : (
        <button type="button" className="button button-quiet" onClick={() => setMore(true)}>Add time needed and a first step</button>
      )}
      {old && (
        <div className="sheet-foot">
          <button type="button" className="button button-quiet" onClick={() => open({ type: 'focus', taskId: old.id })}><Play size={18} />Focus on this</button>
          <button type="button" className="text-button" onClick={() => { removeWithUndo('tasks', old.id, `"${old.title}"`); close() }}>Delete task</button>
        </div>
      )}
    </SheetFrame>
  )
}
