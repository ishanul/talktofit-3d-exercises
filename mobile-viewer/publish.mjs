import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const origin = new URL(process.env.SUPABASE_URL)
if (origin.protocol !== 'https:' || !origin.hostname.endsWith('.supabase.co'))
  throw Error('Expected a Supabase project URL')
const base = origin.origin + '/storage/v1'
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
const bucket = 'exercise-3d'
const moves = readFileSync(
  fileURLToPath(new URL('../.build/mobile/moves.json', import.meta.url)),
)
const entries = Object.entries(JSON.parse(moves))
const hashes = new Set(entries.flatMap(([, m]) => Object.values(m.files)))
const objects = new Map()
for (const hash of hashes) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid hash')
  const data = readFileSync(
    fileURLToPath(new URL('../.build/mobile/objects/' + hash, import.meta.url)),
  )
  if (createHash('sha256').update(data).digest('hex') !== hash)
    throw Error('Local mismatch')
  objects.set(hash, data)
}
const publish = process.argv.includes('--publish')
async function api(path, body, headers = {}) {
  if (!key || !publish)
    throw Error('Missing publisher credentials or --publish')
  const response = await fetch(base + path, {
    redirect: 'error',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      ...headers,
    },
    method: body ? 'POST' : 'GET',
    body,
  })
  if (!response.ok)
    throw Error(
      path +
        ' returned ' +
        response.status +
        ' ' +
        (await response.text()).slice(0, 130),
    )
  return response
}
if (publish) {
  const existing = (await (await api('/bucket')).json()).find(
    (b) => b.id === bucket,
  )
  if (existing && !existing.public) throw Error('Private bucket already exists')
  if (!existing)
    await api(
      '/bucket',
      JSON.stringify({
        name: bucket,
        id: bucket,
        public: true,
        file_size_limit: 5000000,
        allowed_mime_types: ['application/octet-stream', 'application/json'],
      }),
    )
}
async function verify(name, data) {
  const path = '/' + bucket + '/v1/' + name
  const url = base + '/object/public' + path
  if (publish) {
    const check = await fetch(url + '?check=' + Date.now())
    if (!check.ok) {
      if (![400, 404].includes(check.status))
        throw Error('Preflight ' + check.status)
      await api('/object' + path, data, {
        'Content-Type':
          name === 'moves.json'
            ? 'application/json'
            : 'application/octet-stream',
        'Cache-Control':
          name === 'moves.json' ? 'max-age=300' : 'max-age=31536000',
        'x-upsert': 'false',
      })
    }
  }
  const response = await fetch(url)
  if (!response.ok || !data.equals(Buffer.from(await response.arrayBuffer())))
    throw Error(
      'Public verification failed for ' + name + ' ' + response.status,
    )
}
for (const [name, data] of objects) await verify(name, data)
await verify('moves.json', moves)
console.log(
  'Verified',
  objects.size,
  'public objects and',
  entries.length,
  'movement mappings',
)
