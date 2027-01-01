// Audit an existing private demo in memory. No listener, provider, credentials,
// deployment or generated files. The declaration describes a rehearsal only.
import {lstatSync,readdirSync,readFileSync} from 'node:fs'
import {basename,join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {hash,pairLabel,readPair} from './mvp-edition.mjs'
import {coursePreview} from '../server/course-preview.mjs'

export function example(){
  return {
    host:'127.0.0.1',entry:'server/account-preview.mjs',course:'server/course-preview.mjs',
    publicRoots:[],labDownloads:false,yandex:'shared-fixture',mail:'screen',
    payment:'fixture',database:':memory:'
  }
}

const reasons={
  schema:'Нужен только набор полей из примера без дополнительных настроек.',
  host:'Локальный показ разрешён только на 127.0.0.1.',
  entry:'Нужен локальный запуск аккаунтов с проверкой заказов. Обычный сервер аккаунтов не включает платную выдачу.',
  course:'Нужен обработчик, который проверяет право при каждом запросе полной версии.',
  publicRoots:'Запрещена прямая раздача каталогов и файлов, включая корень пары, web/ и автономный курс.',
  labDownloads:'Старые пакеты Lab, установщик и обновления должны остаться вне выдачи.',
  yandex:'На учебном стенде допустим только общий вымышленный профиль Яндекс ID.',
  mail:'На учебном стенде код отображается на экране. Внешняя доставка отключена.',
  payment:'Учебный курс работает только с локальным имитатором банка.',
  database:'Для показа используйте временную базу в памяти.',
  web:'Одиночный каталог web/ не разделяет выдачу двух версий через сервер.',
  offline:'Автономный HTML нельзя отдавать как платную версию.',
  lab:'Найдены файлы установщика, архива или обновления Lab.',
  layout:'Нужен закрытый каталог одной пары с PAIR.json и двумя деревьями free/web и full/web без лишних файлов и ссылок.',
  pair:'Пара не совпала с манифестом, редакциями уроков или действующими условиями.',
  content:'Сжатые данные, права выдачи или ответы обработчика не прошли проверку.'
}
const blockers=[
  'Обе редакции учебные. Для платной версии нужны отдельная сборка и сервер с проверкой права на каждый файл.',
  'Общий вход, экранный код, имитатор банка и временная база подходят только для показа.',
  'До продаж нужны реквизиты продавца, выбор провайдера, условия продажи, поддержка и проверенный источник прежних результатов.',
  'Для платного курса не подтверждены доставка писем и чеков, внешняя оплата, выдача через прокси и кеши, закрытие прежних загрузок и восстановление данных.'
]

function declaration(input){
  const required=example()
  if(!input||typeof input!=='object'||Array.isArray(input))return ['schema']
  const codes=Object.keys(input).some(k=>!Object.hasOwn(required,k))?['schema']:[]
  for(const [key,value] of Object.entries(required))
    if(!Object.hasOwn(input,key)||!isDeepStrictEqual(input[key],value))codes.push(key)
  return codes
}

const isLab=name=>/^(?:install(?:\.sh)?|latest\.json|lab)$|\.(?:dmg|zip|tar\.gz)$/i.test(name)
class LayoutError extends Error{}
function exact(dir,folders,files){
  const entries=readdirSync(dir,{withFileTypes:true})
  const allowed=new Set(files)
  for(const item of entries){
    if(isLab(item.name))throw new LayoutError('lab')
    if(folders.includes(item.name)?item.isDirectory():allowed.has(item.name)&&item.isFile())continue
    throw new LayoutError(item.name==='index.html'?'offline':'layout')
  }
  if(entries.length!==folders.length+files.length)throw new LayoutError('layout')
}

function layout(dir){
  if(isLab(basename(dir)))throw new LayoutError('lab')
  if(basename(dir)==='index.html')throw new LayoutError('offline')
  if(!lstatSync(dir).isDirectory())throw new LayoutError('layout')
  if(readdirSync(dir).includes('.generated.json'))throw new LayoutError('web')
  exact(dir,['free','full'],[pairLabel])
  const pair={}
  const temporary=readdirSync(join(dir,'free')).includes('index.html')
  for(const kind of ['free','full']){
    const parent=join(dir,kind)
    // buildTrial() retains an offline sibling for each edition. The package
    // exported by mvp-pair.mjs deliberately omits both of them.
    exact(parent,['web'],temporary?['index.html']:[])
    const web=pair[kind]=join(parent,'web')
    exact(web,['assets'],['index.html','index.html.gz','index.html.br','.generated.json'])
    const files=JSON.parse(readFileSync(join(web,'.generated.json'),'utf8'))
    const expected=files.flatMap(name=>/\.(?:js|json)$/.test(name)?[name,name+'.gz',name+'.br']:[name])
    exact(join(web,'assets'),[],expected)
  }
  return pair
}

// Probe the same manifest reader and route handler used for the preview.
// The access callback supplies a synthetic state, not a proof of payment.
function probe(pair,manifest){
  const preview=coursePreview(pair)
  const paths=kind=>Object.keys(manifest.sha256).filter(path=>
    path.startsWith(kind+'/web/assets/')&&!/\.(?:gz|br)$/.test(path)).map(path=>path.slice((kind+'/web').length))
  const paid=['/','/index.html',...paths('full')],free=new Set(paths('free'))
  let responses=0
  function request(path,state,expected,key){
    for(const method of ['GET','HEAD']){
      const headers=new Map()
      let body,calls=0
      const res={
        setHeader:(key,value)=>headers.set(key.toLowerCase(),value),
        hasHeader:key=>headers.has(key.toLowerCase()),
        end:value=>{body=Buffer.from(value??'')}
      }
      preview.serve({method,headers:{}},res,new URL(path,'http://127.0.0.1/'),product=>{
        if(product!==preview.offer.product)throw Error('product')
        calls++
        return state
      })
      if(!body||res.statusCode!==expected||calls!==Number(path.startsWith('/full/'))||
        !headers.get('cache-control')?.includes('no-store')||!headers.get('vary')?.includes('Cookie')||
        method==='HEAD'&&body.length||expected===200&&method==='GET'&&hash(body)!==manifest.sha256[key])throw Error('response')
      responses++
    }
  }
  request('/','guest',200,'free/web/index.html')
  for(const path of free)request(path,'guest',200,'free/web'+path)
  for(const path of paid){
    const key='full/web'+(path==='/'?'/index.html':path)
    for(const [state,status] of [['guest',401],['closed',403],['waiting',403],['open',200]])
      request('/full'+path,state,status,key)
    if(path.startsWith('/assets/')&&!free.has(path))request(path,'open',404)
  }
  for(const path of ['/PAIR.json','/free/web/index.html','/full/web/index.html','/web/index.html',
    '/install','/latest.json','/lab/0.4.0/DAYMAYR-Lab-mac-arm64.zip','/lab/0.4.0/DAYMAYR-Lab-linux-x64.tar.gz'])
    request(path,'open',404)
  return {editions:manifest.editions,protectedPaths:paid.length,responses}
}

export function assess(directory,input=example()){
  const codes=declaration(input)
  let evidence=null,stage='layout'
  try{
    const pair=layout(resolve(directory))
    stage='pair'
    const {manifest,guest}=readPair(pair)
    if(guest.rehearsal)throw Error('Different payment mode')
    stage='content'
    evidence=probe(pair,manifest)
  }catch(error){
    // Avoid echoing environment paths, unexpected filenames or user data.
    codes.push(error instanceof LayoutError?error.message:stage)
  }
  return {localReady:codes.length===0,paidReady:false,evidence,
    issues:codes.map(code=>({code,reason:reasons[code]})),blockers:[...blockers]}
}

function main(args){
  if(args.length===1&&args[0]==='--example')return example()
  const [mode,dir,source]=args
  if(!['--local','--paid'].includes(mode)||!dir||dir.startsWith('--')||
     !(args.length===2||args.length===3&&source==='--stdin'))throw Error('usage')
  const result=assess(dir,source?JSON.parse(readFileSync(0,'utf8')):example())
  process.exitCode=(mode==='--local'?result.localReady:result.paidReady)?0:1
  return result
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{console.log(JSON.stringify(main(process.argv.slice(2)),null,2))}
  catch{
    console.error('node tools/mvp-readiness.mjs --example | (--local | --paid) DIRECTORY [--stdin]')
    process.exitCode=2
  }
}
