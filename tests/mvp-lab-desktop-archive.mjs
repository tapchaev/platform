// Run on a trusted local practice build, never on a downloaded archive.
// No extraction, application launch, course listener or live network.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join,resolve} from 'node:path'
import {brotliDecompressSync,gunzipSync} from 'node:zlib'

const [folder,mode,...extra]=process.argv.slice(2)
const tester=mode==='--tester-site'
if(!folder||folder.startsWith('--')||extra.length||(mode!==undefined&&!tester))
  throw Error('node tests/mvp-lab-desktop-archive.mjs <каталог с комплектом> [--tester-site]')
const {chromium}=createRequire(import.meta.url)('playwright')
const dir=resolve(folder)
const prefix=tester?'DAYMAYR-Practice-Testers-':'DAYMAYR-Practice-'
const linux=prefix+'Linux-x64.tar.gz'
const read=name=>readFileSync(join(dir,name))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const manifests=[],checksums=[]
for(const [archive,base] of [
  [linux,''],[prefix+'Mac-arm64.dmg','Contents/Resources/'],[prefix+'Windows-x64.zip','']
]){
  const sidecar=archive+'.files.json'
  if(!tester&&archive!==linux&&!existsSync(join(dir,archive))&&!existsSync(join(dir,sidecar)))continue
  checksums.push(sha(read(archive))+'  '+archive)
  manifests.push({archive,base,files:JSON.parse(read(sidecar))})
}
assert.deepEqual(read('SHA256SUMS.txt').toString('utf8').trimEnd().split(/\r?\n/),checksums,'Archive checksums')
const selected=['lab/pilot/version.json','web/index.html','web/index.html.gz','web/index.html.br']
const raw=execFileSync('python3',['-I','-B','-S','-c',`
import base64, json, sys, tarfile
entries = {}
root = sys.argv[2]
wanted = set(sys.argv[3:])
with tarfile.open(sys.argv[1], 'r:gz') as archive:
    for member in archive:
        if not member.name.startswith(root):
            continue
        name = member.name[len(root):]
        if name not in wanted:
            continue
        if not member.isfile() or not 0 < member.size <= 1024*1024 or name in entries:
            raise ValueError('Invalid practice member')
        entries[name] = base64.b64encode(archive.extractfile(member).read()).decode('ascii')
if set(entries) != wanted:
    raise ValueError('Missing practice member')
print(json.dumps(entries))
`,join(dir,linux),tester?'DAYMAYR-Testers/':'DAYMAYR/',...selected],{maxBuffer:6*1024*1024})
const data=JSON.parse(raw)
for(const name of selected){
  const bytes=Buffer.from(data[name],'base64')
  const digest=sha(bytes)
  for(const {archive,base,files} of manifests)
    assert.equal(files[base+name],digest,archive+' · '+base+name)
  data[name]=bytes
}
const html=data['web/index.html']
assert.deepEqual(gunzipSync(data['web/index.html.gz']),html)
assert.deepEqual(brotliDecompressSync(data['web/index.html.br']),html)
const {version,build}=JSON.parse(readFileSync(new URL('../lab/pilot/version.json',import.meta.url)))
assert.deepEqual(JSON.parse(data['lab/pilot/version.json']),{
  edition:'practice-only',version,build,site:tester?'tester':4173,web:58618,agent:58715
})
const lab='http://127.0.0.1:58618/',website=tester?'https://cyberobarg.ru/full/':'http://127.0.0.1:4173/'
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
  async function follow(link,target){
    assert.equal(await link.getAttribute('href'),target)
    const [page]=await Promise.all([context.waitForEvent('page'),link.press('Enter')])
    await page.getByRole('heading',{name:'Макет сайта'}).waitFor()
    const url=page.url()
    assert.equal(url,target)
    assert(await page.evaluate(()=>!window.opener&&!document.referrer))
    await page.close()
    await catalogue.bringToFront()
    return url
  }
  assert.equal(await catalogue.locator('li[data-work]').count(),47)
  await follow(catalogue.locator('header a'),website+'#/courses')
  for(const [no,id,work] of [[3,3,3],[21,45,22]]){
    const row=catalogue.locator('li[data-work="'+work+'"]')
    const lesson=website+'#/lesson/'+id
    await catalogue.locator('#query').fill('Урок №'+no)
    await follow(row.locator('a'),lesson+(tester?'?lab=1':''))
    await row.locator('button').press('Enter')
    assert.equal(await catalogue.locator('#number').innerText(),'Урок №'+no)
    const url=await follow(catalogue.locator('#lesson'),lesson+'?lab=1')
    console.log('№'+no,'· работа',work,'· строка адреса',url)
    await catalogue.locator('#back').press('Enter')
  }
  assert.deepEqual(errors,[])
  assert.deepEqual(visits,[lab,...Array(5).fill(website)])
  console.log('Lab',version,'· сборка',build,'· проверены SHA-256 и манифесты',manifests.map(m=>m.archive).join(', '))
  console.log('HTML',sha(html),'· gzip и Brotli совпадают')
  console.log('5 переходов · Chromium без сети · сайт заменён макетом · порты не открывались')
}finally{await browser.close()}
