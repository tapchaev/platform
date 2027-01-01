// Run on a trusted local practice build, never on a downloaded archive.
// No extraction, application launch, course listener or live network.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join,resolve} from 'node:path'
import {brotliDecompressSync,gunzipSync} from 'node:zlib'

if(process.argv.length!==3)throw Error('node tests/mvp-lab-desktop-archive.mjs <каталог с комплектом>')
const {chromium}=createRequire(import.meta.url)('playwright')
const dir=resolve(process.argv[2])
const linux='DAYMAYR-Practice-Linux-x64.tar.gz',mac='DAYMAYR-Practice-Mac-arm64.dmg'
const read=name=>readFileSync(join(dir,name))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const checksums=read('SHA256SUMS.txt').toString('utf8').trim().split(/\r?\n/)
const manifest=JSON.parse(read(linux+'.files.json'))
const alsoMac=existsSync(join(dir,mac+'.files.json'))
const other=alsoMac&&JSON.parse(read(mac+'.files.json'))
assert(checksums.includes(sha(read(linux))+'  '+linux),'Linux archive checksum')
const selected=['lab/pilot/version.json','web/index.html','web/index.html.gz','web/index.html.br']
const raw=execFileSync('python3',['-I','-B','-S','-c',`
import base64, json, sys, tarfile
entries = {}
wanted = set(sys.argv[2:])
with tarfile.open(sys.argv[1], 'r:gz') as archive:
    for member in archive:
        if not member.name.startswith('DAYMAYR/'):
            continue
        name = member.name[len('DAYMAYR/'):]
        if name not in wanted:
            continue
        if not member.isfile() or not 0 < member.size <= 1024*1024 or name in entries:
            raise ValueError('Invalid practice member')
        entries[name] = base64.b64encode(archive.extractfile(member).read()).decode('ascii')
if set(entries) != wanted:
    raise ValueError('Missing practice member')
print(json.dumps(entries))
`,join(dir,linux),...selected],{maxBuffer:6*1024*1024})
const data=JSON.parse(raw)
for(const name of selected){
  const bytes=Buffer.from(data[name],'base64')
  assert.equal(sha(bytes),manifest[name],name)
  if(alsoMac)assert.equal(sha(bytes),other['Contents/Resources/'+name],name+' in Mac manifest')
  data[name]=bytes
}
const html=data['web/index.html']
assert.deepEqual(gunzipSync(data['web/index.html.gz']),html)
assert.deepEqual(brotliDecompressSync(data['web/index.html.br']),html)
const {edition,site,web,agent}=JSON.parse(data['lab/pilot/version.json'])
assert.deepEqual({edition,site,web,agent},{edition:'practice-only',site:4173,web:58618,agent:58715})
const lab='http://127.0.0.1:58618/',website='http://127.0.0.1:4173/'
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--disable-sync','--disable-component-update','--host-resolver-rules=MAP * ~NOTFOUND']})
try{
  const context=await browser.newContext({serviceWorkers:'block',offline:true,viewport:{width:375,height:812}})
  const errors=[],visits=[]
  context.setDefaultTimeout(7500)
  context.on('page',p=>p.on('pageerror',error=>errors.push(String(error))))
  await context.route('**/*',route=>{
    const req=route.request(),url=req.url()
    if(req.method()==='GET'&&req.isNavigationRequest()&&(url===lab||url===website)){
      visits.push(url)
      // Only the destination is a mock. The exact shipped Lab page runs untouched.
      const body=url===lab?html:'<!doctype html><meta charset="utf-8"><h1>Макет сайта</h1>'
      return route.fulfill({body,contentType:'text/html; charset=utf-8'})
    }
    errors.push(url)
    return route.abort('blockedbyclient')
  })
  const catalogue=await context.newPage()
  await catalogue.goto(lab)
  assert.equal(await catalogue.locator('li[data-work]').count(),47)
  assert.equal(await catalogue.locator('header a').getAttribute('href'),website+'#/courses')
  for(const [no,id,work] of [[3,3,3],[21,45,22]]){
    const row=catalogue.locator('li[data-work="'+work+'"]')
    await catalogue.locator('#query').fill('Урок №'+no)
    assert.equal(await row.locator('a').getAttribute('href'),website+'#/lesson/'+id)
    await row.locator('button').press('Enter')
    assert.equal(await catalogue.locator('#number').innerText(),'Урок №'+no)
    const link=catalogue.locator('#lesson'),target=website+'#/lesson/'+id+'?lab=1'
    assert.equal(await link.getAttribute('href'),target)
    const [page]=await Promise.all([context.waitForEvent('page'),link.press('Enter')])
    await page.getByRole('heading',{name:'Макет сайта'}).waitFor()
    assert.equal(page.url(),target)
    assert(await page.evaluate(()=>!window.opener&&!document.referrer))
    console.log('№'+no,'· работа',work,'· строка адреса',page.url())
    await page.close()
    await catalogue.bringToFront()
    await catalogue.locator('#back').press('Enter')
  }
  assert.deepEqual(errors,[])
  assert.deepEqual(visits,[lab,website,website])
  console.log('HTML',sha(html),'· gzip и Brotli совпадают · Mac manifest',alsoMac?'совпадает':'отсутствует')
  console.log('2 перехода · Chromium без сети · сайт заменён макетом · порты не открывались')
}finally{await browser.close()}
