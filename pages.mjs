// GitHub Pages serves /demo as a real page and uses 404.html for saved simulation URLs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const app = readFileSync('dist/index.html', 'utf8')
  .replace('<head>', '<head>\n    <meta name="robots" content="noindex, follow" />')
mkdirSync('dist/demo', { recursive: true })
writeFileSync('dist/demo/index.html', app)
writeFileSync('dist/404.html', app)
