import { useEffect } from 'react'
import type { Sky as SkyName } from './sky'

const COLOR: Record<SkyName, string> = { dawn: '#7fa1ba', day: '#6a9ab4', dusk: '#33435d', night: '#142a40' }

/** Sets the scene for the whole app. The colours that go with each sky are in styles/tokens.css. */
export function Sky({ name, calm }: { name: SkyName; calm: boolean }) {
  useEffect(() => {
    document.documentElement.dataset.sky = name
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR[name])
  }, [name])
  return <div className={calm ? 'sky sky-calm' : 'sky'} aria-hidden="true"><div key={name} className="sky-image" /></div>
}
