// Read the committed manifests only. No package install or registry access.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {ascentBundle} from '../school/ascent/build.mjs'

const text=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')

test('У пакетов для проверки курса указаны источник, версия, лицензия и целостность',()=>{
  const direct=JSON.parse(text('tools/launch-audit/package.json')).dependencies
  const lock=JSON.parse(text('tools/launch-audit/package-lock.json'))
  assert.equal(lock.lockfileVersion,3)
  assert.deepEqual(lock.packages[''].dependencies,direct)
  for(const [name,version] of Object.entries(direct)){
    assert.equal(lock.packages['node_modules/'+name].version,version,name)
  }
  const install=[]
  for(const [id,pkg] of Object.entries(lock.packages)){
    if(!id)continue
    assert.match(pkg.version,/^\d+\.\d+\.\d+/,id)
    assert.equal(new URL(pkg.resolved).origin,'https://registry.npmjs.org',id)
    assert.match(pkg.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/,id)
    assert.ok(pkg.license?.trim(),id)
    if(pkg.hasInstallScript)install.push(id)
  }
  // An additional installation script needs review before refreshing the list.
  assert.deepEqual(install.sort(),['node_modules/fsevents','node_modules/puppeteer'])
})

test('У помощника Lab, сборки и образов есть закреплённые версии',()=>{
  const mod=text('lab/pilot/disk/go.mod'),sum=text('lab/pilot/disk/go.sum').split('\n')
  assert.match(mod,/^go \d+\.\d+\.\d+$/m)
  const modules=Array.from(mod.matchAll(/^\s*(?:require\s+)?([^\s]+\/\S+)\s+(v\d+\.\d+\.\d+)/gm))
  assert.ok(modules.length)
  for(const [,name,version] of modules){
    for(const suffix of ['','/go.mod']){
      assert.ok(sum.some(row=>row.startsWith(name+' '+version+suffix+' h1:')),name+suffix)
    }
  }
  assert.match(text('lab/package-local.py'),/^VERSION = 'v\d+\.\d+\.\d+'$/m)
  assert.match(text('deploy/site.yml'),/web_image:\s*nginx@sha256:[0-9a-f]{64}\b/)
  assert.match(text('deploy/accounts/settings.yml'),/accounts_image:\s*node@sha256:[0-9a-f]{64}\b/)
  assert.match(text('deploy/requirements.yml'),/name: community\.docker\s+version: \d+\.\d+\.\d+/)
})

test('Шрифт девиза остаётся полным, если меняется надпись',()=>{
  const base64=name=>readFileSync(new URL('../assets/ascent/'+name+'.woff2',import.meta.url)).toString('base64')
  const compact=base64('motto'),full=base64('serif')
  assert.ok(compact.length<full.length/4)
  const style=word=>ascentBundle(name=>name==='school/landing.html'?
    '<div class="ridge-motto"><h2>Инженерия <em>'+word+'</em></h2></div>':text(name)).styles
  const motto=style('вечна.'),other=style('жива.')
  assert.ok(motto.includes(compact)&&!motto.includes(full))
  assert.ok(other.includes(full)&&!other.includes(compact))
  assert.ok(style('вечна.</em> <em>Навсегда.').includes(full))
})

test('В исходном дереве есть уведомления о правах на шрифты и терминал',()=>{
  const webFiles=JSON.parse(text('web/.generated.json'))
  const course=text('web/assets/'+webFiles.find(name=>name.startsWith('course-')))
  const offline=text('index.html')
  for(const path of ['ascent/cormorant-LICENSE','ascent/golos-text-LICENSE','trail/geologica-OFL.txt']){
    const notice=text('assets/'+path)
    const copyright=notice.split('\n')[0]
    const license=notice.slice(notice.indexOf('SIL OPEN FONT LICENSE Version 1.1')).trimEnd()
    for(const edition of [course,offline]){
      assert.ok(edition.includes(copyright),path)
      assert.ok(edition.includes(license),path)
    }
    assert.match(notice,/Copyright/i)
    assert.match(notice,/SIL OPEN FONT LICENSE Version 1\.1/i)
  }
  const fonts=webFiles.filter(f=>f.endsWith('.woff2')).map(f=>readFileSync(new URL('../web/assets/'+f,import.meta.url)))
  assert.equal(fonts.length,5)
  const subset=readFileSync(new URL('../assets/ascent/motto.woff2',import.meta.url))
  const script=fonts.some(f=>subset.equals(f))?'ascent/motto':'ascent/serif'
  for(const name of [script,'ascent/golos-text-latin','ascent/golos-text-cyrillic','trail/geologica-lat','trail/geologica-cyr']){
    const bytes=readFileSync(new URL('../assets/'+name+'.woff2',import.meta.url))
    assert.ok(fonts.some(b=>bytes.equals(b)),name)
    assert.ok(offline.includes('data:font/woff2;base64,'+bytes.toString('base64')),name)
  }
  for(const lib of ['xterm-6.0.0','addon-fit-0.11.0']){
    const notice=text('lab/pilot/desk/vendor/xterm-'+lib+'.LICENSE')
    assert.match(notice,/Copyright/i)
    assert.match(notice,/Permission is hereby granted/)
  }
})
