import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { removeWithUndo } from '../data/actions'
import { db, live, put } from '../data/store'
import { SheetFrame } from '../ui/parts'

export function AreasForm() {
  const d = db.use()
  const [name, setName] = useState('')
  const add = () => {
    if (name.trim()) put('areas', { name: name.trim() })
    setName('')
  }
  return (
    <SheetFrame title="Types" onSubmit={add}>
      <ul className="edit-list">
        {live(d.areas).map((a) => (
          <li key={a.id}>
            <input aria-label={`Rename ${a.name}`} defaultValue={a.name}
              onBlur={(e) => { const v = e.target.value.trim(); if (v) put('areas', { id: a.id, name: v }); else e.target.value = a.name }} />
            {a.id !== 'uni' && (
              <button type="button" className="icon-button" aria-label={`Delete ${a.name}`} onClick={() => removeWithUndo('areas', a.id, a.name)}><Trash2 size={20} /></button>
            )}
          </li>
        ))}
        <li>
          <input aria-label="New type" placeholder="New type" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="icon-button" aria-label="Add type"><Plus size={22} /></button>
        </li>
      </ul>
      <p className="hint">Uni can be renamed but not deleted, because courses and homework belong to it. Tasks of a deleted type stay under All.</p>
    </SheetFrame>
  )
}
