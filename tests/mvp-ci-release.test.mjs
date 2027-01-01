// PILOT_DIR is the app/ directory produced by tools/tester-package.mjs for HEAD.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {cpSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {brotliDecompressSync,gunzipSync} from 'node:zlib'
import {contents} from '../tools/tester-package.mjs'

const app=process.env.PILOT_DIR
const sha=data=>createHash('sha256').update(data).digest('hex')

if(app)test('сжатые копии после чистой сборки совпадают с несжатыми файлами',()=>{
  for(const name of readdirSync('web',{recursive:true})){
    if(!/\.(gz|br)$/.test(name))continue
    const path=join('web',name)
    const unpack=name.endsWith('.gz')?gunzipSync:brotliDecompressSync
    assert.ok(unpack(readFileSync(path)).equals(readFileSync(path.slice(0,-3))),path)
  }
})

test('политика гостевого сайта сохраняет Origin формы входа и скрывает адрес от внешних сайтов',()=>{
  const nginx=readFileSync(app?join(app,'../public/deploy/nginx.conf'):'deploy/nginx.conf','utf8')
  const policies=[...nginx.matchAll(/^\s*add_header Referrer-Policy ([\w-]+) always;/gm)]
  assert.deepEqual(policies.map(m=>m[1]),['same-origin'])
})

if(app)test('архивы пилота совпадают с ревизией и суммами, публичный архив содержит только разрешённые файлы',t=>{
  const root=dirname(app),tmp=mkdtempSync(join(tmpdir(),'pilot-archives-'))
  t.after(()=>rmSync(tmp,{recursive:true,force:true}))
  const manifest=JSON.parse(readFileSync(join(root,'manifest.json')))
  const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
  assert.equal(manifest.revision,revision)
  assert.notEqual(manifest.editions.free.edition,manifest.editions.full.edition)
  for(const [name,folder] of [['site','public'],['accounts','app']]){
    const archive=join(root,name+'.tar.gz'),tree=join(tmp,name)
    assert.equal(sha(readFileSync(archive)),manifest.packages[name],name+' archive')
    mkdirSync(tree)
    execFileSync('tar',['-xzf',archive,'-C',tree])
    assert.equal(sha(contents(tree)),sha(contents(join(root,folder))),name+' extracted files')
    assert.equal(readFileSync(join(tree,'.revision'),'utf8'),revision+'\n')
    const index=join(tree,'files.sha256')
    assert.equal(sha(readFileSync(index)),manifest.trees[name],name+' file list')
    unlinkSync(index)
    assert.equal(sha(contents(tree)),manifest.trees[name],name+' file checksums')
  }
  for(const kind of ['free','full']){
    const html=readFileSync(join(tmp,'accounts',kind,'web/index.html'))
    assert.equal(sha(html),manifest.editions[kind].sha256,kind+' index')
    assert.ok(html.includes('<meta name="course-edition" content="'+manifest.editions[kind].edition+'">'),kind+' edition')
  }
  // The packager checks the two app editions for leaks before archiving.
  // Reconstruct the public allowlist independently, including static downloads.
  const expected=join(tmp,'expected')
  cpSync(join(tmp,'accounts/free/web'),join(expected,'web'),{recursive:true})
  cpSync('web/files',join(expected,'web/files'),{recursive:true})
  cpSync('deploy/nginx.conf',join(expected,'deploy/nginx.conf'))
  writeFileSync(join(expected,'.revision'),revision+'\n')
  assert.deepEqual(readdirSync(join(tmp,'site/empty-lab')),[])
  assert.equal(sha(contents(expected)),manifest.trees.site,'unexpected public files')
})
