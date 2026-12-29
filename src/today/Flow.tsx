import { useEffect, useRef, type CSSProperties } from 'react'
import { flowOn } from '../data/plan'
import { db } from '../data/store'
import { SheetFrame } from '../ui/parts'
import { open, useToday } from '../ui/ui'

const WORDS = [[0.9, 'Deep flow'], [0.7, 'Strong flow'], [0.45, 'Steady flow'], [0.1, 'Finding flow'], [0, 'Still water']] as const
export const flowWord = (level: number) => WORDS.find(([from]) => level >= from)![1]

/** Each wave has its own length and pace, so together they never repeat. `from` is the level at which it appears. */
const WAVES = [
  { length: 132, y: 0, height: 9, seconds: 9, from: -1 },
  { length: 178, y: 5, height: 10, seconds: 14, from: 0.15 },
  { length: 104, y: 10, height: 7, seconds: 6, from: 0.45 },
  { length: 216, y: 15, height: 11, seconds: 19, from: 0.7 },
]
const TOP = 26
const HEIGHT = 66
const WIDTH = 1500

/** Crests are narrower than troughs, as on real water. */
function wave({ length, y, height }: (typeof WAVES)[number], strength: number) {
  let d = ''
  for (let x = 0; x <= WIDTH; x += 5) {
    const a = (x / length) * Math.PI * 2
    d += `${x ? 'L' : 'M'}${x} ${(TOP + strength * (y - height * (Math.sin(a) + Math.cos(a * 2) * -0.28))).toFixed(2)}`
  }
  return d
}

/** The water at the horizon. Flat when flow is gone, rolling when it is deep. Finishing something sends a swell through it. */
function Water({ level }: { level: number }) {
  const waves = useRef<(SVGSVGElement | null)[]>([])
  const at = useRef(level)

  useEffect(() => {
    const draw = (v: number, swell = 0) =>
      WAVES.forEach((w, i) => {
        const svg = waves.current[i]
        if (!svg) return
        svg.children[0].setAttribute('d', wave(w, v + swell))
        svg.style.opacity = String(Math.min(1, Math.max(0, (v + swell - w.from) * 5)) * (1 - i * 0.16))
      })
    const from = at.current
    if (from === level || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      at.current = level
      return draw(level)
    }
    const began = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, now - began) / 2200)
      at.current = from + (level - from) * (1 - (1 - t) ** 3)
      draw(at.current, level > from ? 0.45 * Math.sin(Math.PI * Math.sqrt(t)) * (1 - t) : 0)
      if (t < 1) frame = requestAnimationFrame(step)
      else at.current = level
    })
    return () => cancelAnimationFrame(frame)
  }, [level])

  return (
    <span className="water" aria-hidden="true">
      {WAVES.map((w, i) => (
        <svg key={w.length} ref={(e) => { waves.current[i] = e }} width={WIDTH} height={HEIGHT} style={{ '--length': `${-w.length}px`, animationDuration: `${w.seconds}s` } as CSSProperties}>
          <path />
        </svg>
      ))}
    </span>
  )
}

/** On Today, right where the sky meets the sea. */
export function Flow() {
  const { level } = flowOn(db.use(), useToday())
  const word = flowWord(level)
  return (
    <button type="button" className="flow" onClick={() => open({ type: 'flow' })}>
      <Water level={level} />
      <span className="flow-word" key={word}>{word}</span>
    </button>
  )
}

/** What the level means and what moves it. */
export function FlowSheet() {
  const { level, full } = flowOn(db.use(), useToday())
  return (
    <SheetFrame title="Flow">
      <div className="lead">
        <h3>{flowWord(level)}</h3>
        <p className="hint">{full ? `${full} full ${full === 1 ? 'day' : 'days'} in the last week` : 'No full day in the last week yet'}</p>
      </div>
      <ul className="rows rows-plain">
        <li className="row"><div className="row-main"><p className="row-title">What lifts it</p><p className="row-meta">Everything you finish. Four things make a full day, and a week of full days is deep flow. Habits and chores count for up to two, and 25 minutes of focus counts as one.</p></div></li>
        <li className="row"><div className="row-main"><p className="row-title">What lowers it</p><p className="row-meta">Quiet days. One costs a little, a second in a row costs more. Closing the day halves the cost.</p></div></li>
      </ul>
    </SheetFrame>
  )
}
