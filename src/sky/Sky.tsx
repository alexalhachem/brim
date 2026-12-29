import { useEffect } from 'react'
import type { Sky as SkyName } from './sky'

const COLOR: Record<SkyName, string> = { dawn: '#7fa1ba', day: '#6a9ab4', dusk: '#33435d', night: '#142a40' }

/** Sets the scene for the whole app. The colours that go with each sky are in styles/tokens.css. */
export function Sky({ name, calm }: { name: SkyName; calm: boolean }) {
  useEffect(() => {
    document.documentElement.dataset.sky = name
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR[name])
  }, [name])
  // Once the page scrolls, it has to dissolve before it reaches the clock. See body::before in app.css.
  useEffect(() => {
    const check = () => document.documentElement.toggleAttribute('data-scrolled', scrollY > 20)
    addEventListener('scroll', check, { passive: true })
    return () => removeEventListener('scroll', check)
  }, [])
  return <div className={calm ? 'sky sky-calm' : 'sky'} aria-hidden="true"><div key={name} className="sky-image" /></div>
}
