// GitHub Pages serves /demo as a real page and uses 404.html for saved simulation URLs.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

const screenshot = readdirSync('dist/assets').find(name => /^negotiation-[\w-]+\.jpg$/.test(name))
if (!screenshot) throw new Error('Missing negotiation screenshot')
const html = readFileSync('dist/index.html', 'utf8').replace('/negotiation.jpg"', `/assets/${screenshot}"`)
writeFileSync('dist/index.html', html)
mkdirSync('dist/demo', { recursive: true })
const app = html.replace('<head>', '<head>\n    <meta name="robots" content="noindex, follow" />')
writeFileSync('dist/demo/index.html', app)
writeFileSync('dist/404.html', app)
