import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const guides = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const local = path => new URL(path, import.meta.url)
const mappings = JSON.parse(readFileSync(local('./mappings.json'), 'utf8'))
const dir = local('./previews/')
assert.deepEqual(readdirSync(dir).sort(), guides.map(g => g.id + '.webp').sort())
const queue = guides.map(({id, image}) => {
  assert.match(id, /^[a-z0-9-]+$/)
  assert.equal(mappings[id], id)
  const data = readFileSync(new URL(id + '.webp', dir))
  assert.equal(data.toString('ascii', 8, 12), 'WEBP')
  assert.equal(image, id + '/' + createHash('md5').update(data).digest('hex') + '.webp')
  return { image, data }
})
const publish = process.argv.includes('--publish')
const base = process.env.SUPABASE_URL
assert.match(base, /^https:\/\/[a-z0-9]+\.supabase\.co$/)
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (publish) assert.ok(key)
let uploaded = 0
async function worker() {
  while (queue.length) {
    const {image, data} = queue.pop()
    const url = base + '/storage/v1/object/'
    const path = 'exercise-images/' + image
    for (let i = 0; ; i++) {
      const opts = { redirect: 'error', signal: AbortSignal.timeout(30000) }
      const res = await fetch(url + 'public/' + path + '?verify=' + Date.now(), opts).catch(() => null)
      if (res?.ok) {
        assert.ok(data.equals(Buffer.from(await res.arrayBuffer())), image)
        break
      }
      if (i >= 4) throw Error('Cannot verify ' + image)
      if (publish && [400, 404].includes(res?.status)) {
        const put = await fetch(url + path, { ...opts, method: 'POST', body: data,
          headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'image/webp',
            'Cache-Control': 'max-age=31536000', 'x-upsert': 'false' } })
        if (put.ok) uploaded++
        else if (put.status !== 409) throw Error('Upload failed ' + put.status + ' ' + image)
      }
      await new Promise(resolve => setTimeout(resolve, 250 * (i+1)))
    }
  }
}
await Promise.all(Array.from({length: 5}, worker))
console.log({uploaded, verified: guides.length})
