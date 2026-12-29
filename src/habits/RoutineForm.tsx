import { useState } from 'react'
import { removeWithUndo } from '../data/actions'
import { DAY_NAMES } from '../data/dates'
import { db, put } from '../data/store'
import type { Routine } from '../data/types'
import { Choice, Field, SheetFrame, Stepper } from '../ui/parts'
import { close, useToday } from '../ui/ui'

export function RoutineForm({ id, preset }: { id?: string; preset?: Partial<Routine> }) {
  const d = db.use()
  const today = useToday()
  const old = d.routines.find((r) => r.id === id)
  const [r, setR] = useState<Partial<Routine>>(() => old ?? { type: 'habit', days: [0, 1, 2, 3, 4, 5, 6], every: 7, startedOn: today, ...preset })
  const [error, setError] = useState('')
  const set = (p: Partial<Routine>) => { setR((x) => ({ ...x, ...p })); setError('') }
  const days = r.days ?? []
  const save = () => {
    if (!r.title?.trim()) return setError('Give it a name first.')
    if (r.type === 'habit' && !days.length) return setError('Pick at least one day.')
    put('routines', { ...r, title: r.title.trim(), every: Math.max(1, r.every || 7) })
    close()
  }
  return (
    <SheetFrame title={old ? `Edit ${old.type}` : r.type === 'chore' ? 'New chore' : 'New habit'} action="Save" onSubmit={save}>
      <Field label="Name"><input autoFocus={!old} value={r.title ?? ''} onChange={(e) => set({ title: e.target.value })} /></Field>
      {error && <p className="error" role="alert">{error}</p>}
      <Choice label="Type" value={r.type ?? 'habit'} onChange={(type) => set({ type })}
        options={[{ value: 'habit', label: 'Habit' }, { value: 'chore', label: 'Chore' }]} />
      {r.type === 'habit' ? (
        <div className="field">
          <span className="field-label">On these days</span>
          <div className="habit-week">
            {DAY_NAMES.map((n, i) => (
              <button type="button" key={n} aria-label={n} aria-pressed={days.includes(i)}
                onClick={() => set({ days: days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort() })}>{n[0]}</button>
            ))}
          </div>
        </div>
      ) : (
        <div className="field">
          <Stepper label="Comes back after" value={r.every} step={1} max={365} unit={(n) => (n === 1 ? '1 day' : `${n} days`)} onChange={(every) => set({ every })} />
          <span className="hint">Counted from the last time you did it.</span>
        </div>
      )}
      {old && <div className="sheet-foot"><button type="button" className="text-button" onClick={() => { removeWithUndo('routines', old.id, `"${old.title}"`); close() }}>Delete {old.type}</button></div>}
    </SheetFrame>
  )
}
