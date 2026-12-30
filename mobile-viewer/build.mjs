import { buildSync } from 'esbuild'
import {
  readFileSync as read,
  mkdirSync,
  writeFileSync as write,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const ids = {
  'forward-lunge': 'forward-lunge',
  'goblet-squat': 'dumbbell-goblet-squat',
  'dumbbell-bench-press': 'dumbbell-bench-press',
  'barbell-romanian-deadlift': 'barbell-romanian-deadlift',
  'push-up': 'push-up',
}
const catalogue = JSON.parse(read('data/catalog.json', 'utf8'))
const output = '.build/mobile'
mkdirSync(output + '/objects', { recursive: true })
const licences = [
  'LICENSE',
  'data/equipment/gym3d-LICENSE.txt',
  'node_modules/three/LICENSE',
]
  .map((file) => read(file, 'utf8'))
  .join('\n\n')
const code = buildSync({
  entryPoints: ['mobile-viewer/viewer.js'],
  bundle: true,
  write: false,
  minify: true,
  target: 'es2020',
  define: { LICENSE_TEXT: JSON.stringify(licences) },
}).outputFiles[0].text
const html = read('mobile-viewer/index.html', 'utf8').replace(
  '__PLAYER__',
  () => code.replaceAll('</script', '<\\/script'),
)
write(output + '/viewer.json', JSON.stringify({ html }))
const moves = {}
for (const [guide, id] of Object.entries(ids)) {
  const { muscles, mistakes } = catalogue.find((item) => item.id === id)
  const files = {}
  function include(path) {
    const bytes = read('data/' + path)
    const hash = createHash('sha256').update(bytes).digest('hex')
    write(output + '/objects/' + hash, bytes)
    files['data/' + path] = hash
    return bytes
  }
  function pair(dir, name) {
    if (name)
      for (const ext of ['json', 'bin']) include(dir + '/' + name + '.' + ext)
  }
  const clip = include('clips/' + id + '-male.bin')
  const h = JSON.parse(clip.toString('utf8', 8, clip.readUInt32LE(4)))
  include('skins/male.jpg')
  pair('rigs', h.rig)
  for (const name of [
    h.prop,
    h.stationary,
    ...(h.pieces ?? []).map((p) => p[0]),
    ...(h.rigid ?? []),
  ])
    pair('equipment', name)
  moves[guide] = { id, muscles, mistakes, files }
}
write(output + '/moves.json', JSON.stringify(moves))
