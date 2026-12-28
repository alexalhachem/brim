// Puts the script, styles and fonts inside app.html, because the preview runs in a locked-down frame.
import { copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const dir = new URL('../demo-dist/', import.meta.url)
const read = (path) => readFileSync(new URL(path, dir), 'utf8')
let html = read('app.html')
let script = ''
html = html
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, path) => `<style>${read(path)}</style>`)
  .replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, path) => {
    script += read(path).replaceAll('</script', '<\\/script')
    return ''
  })
html = html.replace('</body>', () => `<script type="module">${script}</script></body>`)
if (/(src|href)="\.\//.test(html)) throw new Error('Something was not inlined')
writeFileSync(new URL('app.html', dir), html)
copyFileSync(new URL('./index.html', import.meta.url), new URL('index.html', dir))
rmSync(new URL('assets', dir), { recursive: true, force: true })
