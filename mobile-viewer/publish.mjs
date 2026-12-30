import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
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

const extend = process.argv.includes('--extend')
const prefix = '/' + bucket + '/v1/'
const publicRoot = base + '/object/public' + prefix
async function readIndex() {
  const res = await api('/object/authenticated' + prefix + 'moves.json')
  const old = await res.json()
  const next = new Map(entries)
  if (!Object.keys(old).length) throw Error('Missing previous mappings')
  for (const [guide, move] of Object.entries(old)) {
    if (!isDeepStrictEqual(move, next.get(guide)))
      throw Error('Refusing to change an existing movement: ' + guide)
  }
  return old
}
if (extend && !publish) throw Error('--extend requires --publish')
if (extend) await readIndex()

async function verifyObject(hash, bytes) {
  const url = publicRoot + hash
  const check = await fetch(url)
  if (check.ok) {
    if (!bytes.equals(Buffer.from(await check.arrayBuffer())))
      throw Error('Hash mismatch ' + hash)
    return
  }
  if (!publish || ![400, 404].includes(check.status))
    throw Error('Preflight ' + check.status)
  await api('/object' + prefix + hash, bytes, {
    'Content-Type': 'application/octet-stream',
    'Cache-Control': 'max-age=31536000',
    'x-upsert': 'false',
  })
  const response = await fetch(url + '?verify=' + Date.now())
  if (!response.ok || !bytes.equals(Buffer.from(await response.arrayBuffer())))
    throw Error('Public verification failed for ' + hash)
}
const jobs = [...objects]
let done = 0
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (jobs.length) {
      const [hash, bytes] = jobs.pop()
      for (let attempt = 1; ; attempt++) {
        try {
          await verifyObject(hash, bytes)
          break
        } catch (error) {
          if (attempt >= 3) throw error
          await new Promise((resolve) => setTimeout(resolve, attempt * 1000))
        }
      }
      if (++done % 50 === 0) console.log('Verified', done, 'of', objects.size)
    }
  }),
)

const url = publicRoot + 'moves.json'
if (publish) {
  const previous = extend ? await readIndex() : null
  const check = await fetch(url + '?before=' + Date.now())
  if (!check.ok && ![400, 404].includes(check.status))
    throw Error('Cannot check existing index')
  if (
    check.ok &&
    !isDeepStrictEqual(
      await check.json(),
      previous ?? Object.fromEntries(entries),
    )
  )
    throw Error('Unexpected live index')
  if (
    !check.ok ||
    (previous && Object.keys(previous).length < entries.length)
  ) {
    await api('/object' + prefix + 'moves.json', moves, {
      'Content-Type': 'application/json',
      'Cache-Control': 'max-age=300',
      'x-upsert': extend ? 'true' : 'false',
    })
  }
}
const verified = await fetch(url + '?verify=' + Date.now())
if (!verified.ok || !moves.equals(Buffer.from(await verified.arrayBuffer())))
  throw Error('Published index mismatch')
console.log(
  'Verified',
  objects.size,
  'public objects and',
  entries.length,
  'movement mappings',
)
