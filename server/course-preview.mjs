// Local, isolated course preview. Only manifests created by the two builds
// define routes. Neither the offline edition nor the repository is served.
import {readFileSync} from 'node:fs'
import {extname,join} from 'node:path'

const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png',
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'}
function manifest(directory,prefix){
  const files=new Map()
  files.set(prefix,join(directory,'index.html'))
  files.set(prefix+'index.html',join(directory,'index.html'))
  const generated=JSON.parse(readFileSync(join(directory,'.generated.json'),'utf8'))
  for(const name of generated){
    if(!/^[a-zA-Z0-9._-]+$/.test(name))throw Error('invalid generated filename')
    if(!mime[extname(name)])continue
    files.set(prefix+'assets/'+name,join(directory,'assets',name))
  }
  return files
}
const product='linux-demo'
export function coursePreview({free,full,now=Date.now,opens=now()+60000}){
  if(!free||!full||free===full)throw Error('Separate free and full editions required')
  const guest=manifest(free,'/'),paid=manifest(full,'/full/')
  const consent={version:'local-1',text:'Разрешаю хранить тестовый профиль, прогресс, согласие и учебный заказ до остановки стенда. Использую только вымышленные данные. Письма не отправляются.'}
  const offer={product,title:'Linux и сети · полный курс',version:'local-1',currency:'RUB',amount:290000,opens,
    description:'В тренажёре откроются все 49 уроков Linux, 15 уроков по сетям и 3 занятия по запуску приложения.',
    terms:'Сейчас проверяем предзаказ на локальном стенде. Списание моделируется при подтверждении. Доступ откроется после оплаты и наступления указанной даты. Полный возврат можно проверить в «Моём заказе».',
    support:'https://example.invalid/support'}
  function serve(req,res,url,access){
    const path=url.pathname
    const secure=path==='/full'||path.startsWith('/full/')
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Vary','Cookie')
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    function end(code,body=''){
      res.statusCode=code
      if(!res.hasHeader('Content-Type'))res.setHeader('Content-Type','text/plain; charset=utf-8')
      return res.end(req.method==='HEAD'?undefined:body)
    }
    if(!['GET','HEAD'].includes(req.method))return end(405)
    if(secure){
      const state=access(product)
      if(state!=='open'){
        if(req.headers['sec-fetch-dest']==='document'&&['/full','/full/','/full/index.html'].includes(path)){
          res.setHeader('Location',state==='guest'?'/#/account?next=/order':'/#/order')
          return end(303)
        }
        return end(state==='guest'?401:403,'Полная версия доступна после входа и проверки заказа.')
      }
      if(path==='/full'){res.setHeader('Location','/full/');return end(303)}
    }
    const file=(secure?paid:guest).get(path)
    if(!file)return end(404)
    const bytes=readFileSync(file)
    res.setHeader('Content-Type',mime[extname(file)])
    res.setHeader('Content-Length',bytes.length)
    return end(200,bytes)
  }
  return {serve,offer,consent,now}
}
