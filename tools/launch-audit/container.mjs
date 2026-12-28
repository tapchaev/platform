import {beginAudit,auditCheckpoint} from './audit-guard.mjs'
await beginAudit()
// Read-only smoke test of the public bundle on a local Docker Engine.
// Run from the course root. No registry pushes, no inventory, no privileged ports.
import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { get } from 'node:http'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

function docker(...args) {
  return execFileSync('docker', args, { encoding: 'utf8', timeout: 60000 }).trim()
}
const endpoint = docker('context', 'inspect', '--format', '{{(index .Endpoints "docker").Host}}')
assert(!process.env.DOCKER_HOST && /^unix:\/\/\//.test(endpoint), 'Select a local Unix Docker context')
const image = readFileSync('deploy/site.yml','utf8').match(/^\s*web_image:\s+(nginx@sha256:[a-f0-9]{64})\s*$/m)?.[1]
assert(image, 'Expected a pinned nginx digest in deploy/site.yml')
const read = path => readFileSync('web/' + path)
const assets = JSON.parse(read('.generated.json'))
for (const name of assets) assert.match(name, /^[a-z0-9-]+-[a-f0-9]{20}\.(js|json|woff2|webp|png)$/)
assert(assets.length > 0 && assets.length === new Set(assets).size)
const args = [
  'run', '--pull=never', '-d', '--rm', '--user=nginx', '--cap-drop=ALL', '--read-only',
  '--security-opt=no-new-privileges:true', '--pids-limit=64', '--memory=128m',
  '--tmpfs', '/tmp:rw,noexec,nosuid,nodev,size=16m,mode=1777',
  '--mount', 'type=bind,src=' + realpathSync('web') + ',dst=/srv/course,readonly',
  '--mount', 'type=bind,src=' + realpathSync('deploy/nginx.conf') + ',dst=/etc/nginx/nginx.conf,readonly',
  '-p', '127.0.0.1::8080', '--entrypoint', 'nginx', image, '-g', 'daemon off;'
]
const id = docker(...args)
assert.match(id, /^[\da-f]{64}$/)
try {
  const local = docker('port', id, '8080/tcp')
  assert.match(local, /^127\.0\.0\.1:\d+$/)
  const totals = { requests: 0, assets: assets.length, compressed: 0, bytes: 0, image,
    sha256: createHash('sha256').update(read('index.html')).digest('hex') }
  function fetchRaw(path, encoding='identity', method='GET') {
    return new Promise((resolve, reject) => {
      const req = get('http://' + local + path, { method, headers: { 'Accept-Encoding': encoding } }, res => {
        const chunks = []
        res.on('data', data => chunks.push(data))
        res.on('error', reject)
        res.on('end', () => resolve({ code:res.statusCode, headers:res.headers, body:Buffer.concat(chunks) }))
      })
      req.setTimeout(5000, () => req.destroy(new Error('Timeout ' + path)))
      req.on('error', reject)
    })
  }
  async function check(path, status, encoding='identity', method='GET') {
    const {code, headers:h, body} = await fetchRaw(path, encoding, method)
    assert.equal(code, status, path)
    assert.equal(h['x-content-type-options'], 'nosniff')
    assert.equal(h['x-frame-options'], 'DENY')
    assert.equal(h['referrer-policy'], 'no-referrer')
    assert.equal(h['cross-origin-resource-policy'], 'same-origin')
    assert.equal(h['x-robots-tag'], 'noindex')
    assert.equal(h['cache-control'], path.startsWith('/assets/') && code===200 ?
      'public, max-age=31536000, immutable' : 'no-store')
    if (method === 'HEAD') assert.equal(body.length,0)
    else if (status===200 && path==='/healthz') assert.equal(body.toString(), 'ok\n')
    else if (status===200) {
      const gzip = encoding==='gzip'
      const file = (path==='/' ? 'index.html' : path.slice(1)) + (gzip?'.gz':'')
      assert(body.equals(read(file)), 'Bytes differ for ' + file)
      assert.equal(h['content-encoding'], gzip ? 'gzip' : undefined)
      if (gzip) {
        assert.match(h.vary, /Accept-Encoding/i)
        totals.compressed++
      }
    }
    totals.requests++
    totals.bytes += body.length
  }
  for (let n=0; ;n++) {
    try { await check('/healthz',200); break }
    catch (error) {
      if (n>=25 || error.code === 'ERR_ASSERTION') throw error
      await wait(100)
    }
  }
  for (const path of ['/', '/index.html', ...assets.map(x=>'/assets/'+x)]) {
  await auditCheckpoint()
    await check(path, 200)
    if (path==='/' || /\.(html|js|json)$/.test(path)) await check(path,200,'gzip')
  }
  await check('/',200,'identity','HEAD')
  await check('/absent-course-page',404)
  await check('/',405,'identity','POST')
  console.log(JSON.stringify(totals))
} finally {
  docker('stop','-t','5',id)
}
