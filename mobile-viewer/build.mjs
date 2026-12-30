import { buildSync } from 'esbuild'
import {
  readFileSync as read,
  mkdirSync,
  writeFileSync as write,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const ids = JSON.parse(read('mobile-viewer/mappings.json', 'utf8'))
const variations = JSON.parse(read('mobile-viewer/variations.json', 'utf8'))
for (const [guide, text] of Object.entries(variations)) {
  if (!Object.hasOwn(ids, guide) || typeof text !== 'string' || !text.trim() || text.length >= 120)
    throw Error('Invalid variation note for ' + guide)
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
  const item = catalogue.find((item) => item.id === id)
  if (!item || !/^[a-z0-9-]+$/.test(guide))
    throw Error('Invalid mapping for ' + guide)
  const { muscles, mistakes } = item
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
  moves[guide] = { id, muscles, mistakes, files, variation: variations[guide] }
}
write(output + '/moves.json', JSON.stringify(moves))
