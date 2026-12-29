import { useState } from 'react'
import { removeWithUndo } from '../data/actions'
import { DAY_NAMES, weekday } from '../data/dates'
import { db, live, put } from '../data/store'
import type { ClassSlot } from '../data/types'
import { Field, SheetFrame } from '../ui/parts'
import { close, open, toast, useToday } from '../ui/ui'

export function CourseForm({ id }: { id?: string }) {
  const d = db.use()
  const old = d.courses.find((c) => c.id === id)
  const [name, setName] = useState(old?.name ?? '')
  const [error, setError] = useState('')
  const save = () => {
    if (!name.trim()) return setError('Give the course a name first.')
    put('courses', { id, name: name.trim() })
    // The first course is almost always followed by its first class.
    if (!old && !live(d.classes).length) open({ type: 'class' })
    else close()
  }
  return (
    <SheetFrame title={old ? 'Edit course' : 'New course'} action="Save" onSubmit={save}>
      <Field label="Course name" hint={error}><input autoFocus={!old} aria-invalid={!!error} value={name} onChange={(e) => { setName(e.target.value); setError('') }} /></Field>
      {old && (
        <div className="sheet-foot">
          <button type="button" className="text-button" onClick={() => {
            const slots = live(d.classes).filter((c) => c.courseId === old.id)
            if (slots.length) return toast(`Delete its ${slots.length === 1 ? 'class' : `${slots.length} classes`} from the timetable first.`)
            removeWithUndo('courses', old.id, old.name)
            close()
          }}>Delete course</button>
        </div>
      )}
    </SheetFrame>
  )
}

export function ClassForm({ id, day, courseId }: { id?: string; day?: number; courseId?: string }) {
  const d = db.use()
  const today = useToday()
  const courses = live(d.courses)
  const old = d.classes.find((c) => c.id === id)
  const [c, setC] = useState<Partial<ClassSlot>>(() => old ?? { courseId: courseId ?? courses.at(-1)?.id, day: day ?? weekday(today), start: '09:00', end: '10:30' })
  const [error, setError] = useState('')
  const set = (p: Partial<ClassSlot>) => { setC((x) => ({ ...x, ...p })); setError('') }
  const save = (another: boolean) => {
    if (!c.courseId) return setError('Add a course first.')
    if (!c.start || !c.end || c.end <= c.start) return setError('The class has to end after it starts.')
    put('classes', { ...c, room: c.room?.trim() || undefined })
    if (another) toast('Class added. Enter the next one.')
    else close()
  }
  return (
    <SheetFrame title={old ? 'Edit class' : 'New class'} action="Save" onSubmit={() => save(false)}>
      <Field label="Course">
        <select value={c.courseId ?? ''} onChange={(e) => set({ courseId: e.target.value })}>
          {!courses.length && <option value="">No courses yet</option>}
          {courses.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </Field>
      <Field label="Day">
        <select value={c.day} onChange={(e) => set({ day: Number(e.target.value) })}>{DAY_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}</select>
      </Field>
      <div className="pair">
        <Field label="Starts"><input type="time" value={c.start} onChange={(e) => set({ start: e.target.value })} /></Field>
        <Field label="Ends"><input type="time" value={c.end} onChange={(e) => set({ end: e.target.value })} /></Field>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <Field label="Room"><input value={c.room ?? ''} onChange={(e) => set({ room: e.target.value })} /></Field>
      <div className="sheet-foot">
        {old
          ? <button type="button" className="text-button" onClick={() => { removeWithUndo('classes', old.id, 'class'); close() }}>Delete class</button>
          : <>
              <button type="button" className="button button-quiet" onClick={() => save(true)}>Save and add another</button>
              <button type="button" className="text-button" onClick={() => open({ type: 'course-form' })}>New course</button>
            </>}
      </div>
    </SheetFrame>
  )
}
