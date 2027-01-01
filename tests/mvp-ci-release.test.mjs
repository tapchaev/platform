// PILOT_DIR is the app/ directory produced by tools/tester-package.mjs for HEAD.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {cpSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {brotliDecompressSync,gunzipSync} from 'node:zlib'
import {contents,packageTesters} from '../tools/tester-package.mjs'

const project=fileURLToPath(new URL('../',import.meta.url))
const web=join(project,'web'),config=join(project,'deploy/nginx.conf')
const app=process.env.PILOT_DIR
const sha=data=>createHash('sha256').update(data).digest('hex')

if(app)test('сжатые копии после чистой сборки совпадают с несжатыми файлами',()=>{
  for(const name of readdirSync(web,{recursive:true})){
    if(!/\.(gz|br)$/.test(name))continue
    const path=join(web,name)
    const unpack=name.endsWith('.gz')?gunzipSync:brotliDecompressSync
    assert.ok(unpack(readFileSync(path)).equals(readFileSync(path.slice(0,-3))),path)
  }
})

test('политика гостевого сайта сохраняет Origin формы входа и скрывает адрес от внешних сайтов',()=>{
  const nginx=readFileSync(app?join(app,'../public/deploy/nginx.conf'):config,'utf8')
  const policies=[...nginx.matchAll(/^\s*add_header Referrer-Policy ([\w-]+) always;/gm)]
  assert.deepEqual(policies.map(m=>m[1]),['same-origin'])
  assert.match(nginx,/^\s*add_header X-Robots-Tag noindex always;/m)
})

if(app)test('описание ссылки на пилот есть только в открытой версии и совпадает с программой',()=>{
  const head=file=>readFileSync(file,'utf8').split('</head>')[0]
  const guest=head(join(app,'../public/web/index.html'))
  assert.equal(guest,head(join(app,'free/web/index.html')))
  assert.match(guest,/<title>CyberObarg — школа инженеров<\/title>/)
  const descriptions=[...guest.matchAll(/<meta name="description" content="([^"]*)">/g)]
  assert.equal(descriptions.length,1)
  const text=descriptions[0][1]
  assert.match(text,/четыре урока Linux и три по сетям/i)
  assert.match(text,/без регистрации/i)
  assert.match(text,/магазин Амины/)
  assert.doesNotMatch(text,/промокод|тестер|@|https?:|₽|пароль/i)
  assert.ok(!head(join(app,'full/web/index.html')).includes(text))
})

if(app)test('состав архивов пилота соответствует ревизии и совпадает при повторной сборке',t=>{
  const root=dirname(app),tmp=mkdtempSync(join(tmpdir(),'pilot-archives-'))
  t.after(()=>rmSync(tmp,{recursive:true,force:true}))
  const manifest=JSON.parse(readFileSync(join(root,'manifest.json')))
  const revision=execFileSync('git',['rev-parse','--verify','HEAD'],{cwd:project,encoding:'utf8'}).trim()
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
  cpSync(join(web,'files'),join(expected,'web/files'),{recursive:true})
  cpSync(config,join(expected,'deploy/nginx.conf'))
  writeFileSync(join(expected,'.revision'),revision+'\n')
  assert.deepEqual(readdirSync(join(tmp,'site/empty-lab')),[])
  assert.equal(sha(contents(expected)),manifest.trees.site,'unexpected public files')

  // A fresh git archive pins both editions to the same commit. Tar timestamps
  // can differ, so compare the inventories of file names and SHA-256 digests.
  const rebuilt=packageTesters(join(tmp,'rebuilt'),revision)
  assert.equal(rebuilt.revision,revision)
  assert.deepEqual(rebuilt.editions,manifest.editions,'pilot editions differ on rebuild')
  assert.deepEqual(rebuilt.trees,manifest.trees,'pilot files differ on rebuild')
})
