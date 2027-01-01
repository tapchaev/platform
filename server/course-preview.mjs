// The pilot and local preview share an immutable file allowlist. Neither the
// offline edition nor the repository is served. Never mix their HTML editions.
import {readFileSync,statSync} from 'node:fs'
import {brotliDecompressSync,gunzipSync} from 'node:zlib'
import {extname,join} from 'node:path'
import {createHash} from 'node:crypto'
import {trialOffer,courseOpens,courseTerms,discountEnds} from '../school/trial-offer.mjs'

const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png',
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'}
// Capture the checked text variants together so a partial replacement
// cannot mix the old public gzip file and the current set of lessons.
function variants(file){
  if(!/\.(?:html|js|json|css)$/.test(file))return {file}
  const identity=readFileSync(file),data={identity}
  for(const [coding,suffix,unpack] of [['br','.br',brotliDecompressSync],['gzip','.gz',gunzipSync]]){
    if(!statSync(file+suffix,{throwIfNoEntry:false}))continue
    const bytes=readFileSync(file+suffix)
    if(!unpack(bytes,{maxOutputLength:identity.length+1}).equals(identity))throw Error('Stale compressed variant for '+file)
    data[coding]=bytes
  }
  return {file,data}
}
// RFC 9110 §12.5.3. An omitted or empty field receives the identity form.
function coding(header='',data){
  const weights=new Map()
  for(const part of header.toLowerCase().split(',')){
    const [key,q]=part.trim().split(/\s*;\s*q\s*=\s*/)
    weights.set(key,q===undefined?1:/^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(q)?Number(q):0)
  }
  const quality=name=>weights.get(name)??weights.get('*')??0
  const br=data?.br?quality('br'):0,gzip=data?.gzip?quality('gzip'):0
  const identity=weights.get('identity')??(weights.get('*')===0?0:undefined)
  if(identity>Math.max(br,gzip))return 'identity'
  if(br||gzip)return br>=gzip?'br':'gzip'
  return identity===0?null:'identity'
}
// Hash the fixed scripts of this edition once, using the same immutable
// bytes that will be served. No per-request HTML or inline event handlers.
function policy(html=''){
  const hashes=[]
  for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    const digest=createHash('sha256').update(script.replace(/\r\n?/g,'\n')).digest('base64')
    hashes.push("'sha256-"+digest+"'")
  }
  return "default-src 'self'; script-src 'self'"+hashes.map(hash=>' '+hash).join('')+"; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
}
const defaultPolicy=policy()
function manifest(directory,prefix){
  const files=new Map()
  const index=variants(join(directory,'index.html'))
  index.policy=policy(index.data.identity.toString('utf8'))
  files.set(prefix,index)
  files.set(prefix+'index.html',index)
  const generated=JSON.parse(readFileSync(join(directory,'.generated.json'),'utf8'))
  for(const name of generated){
    if(!/^[a-zA-Z0-9._-]+$/.test(name))throw Error('invalid generated filename')
    if(!mime[extname(name)])continue
    files.set(prefix+'assets/'+name,variants(join(directory,'assets',name)))
  }
  return files
}
const {product}=trialOffer
export function coursePreview({free,full,now=Date.now,opens=courseOpens,testers=false}){
  if(!free||!full||free===full)throw Error('Separate free and full editions required')
  const guest=manifest(free,'/'),paid=manifest(full,'/full/')
  for(const [html,kind] of [[guest.get('/'),'free'],[paid.get('/full/'),'full']]){
    const body=html.data.identity
    if(testers!==body.includes('<meta name="course-pilot" content="invite">')||
      testers&&(!body.includes('<meta name="course-access" content="'+kind+'">')||body.includes('name="course-offer"')))
      throw Error('Unexpected course audience')
  }
  const bookmarks=guest.get('/').data.identity.includes('function resumePreview(')
  const consent={version:'local-2',text:'Разрешаю хранить пробный профиль, прогресс, согласие и заказ до остановки стенда.'}
  const terms=courseTerms(now(),opens)
  function serve(req,res,url,access){
    const path=url.pathname
    const secure=path==='/full'||path.startsWith('/full/')
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Vary','Cookie, Accept-Encoding')
    res.setHeader('Content-Security-Policy',defaultPolicy)
    function end(code,body=''){
      res.statusCode=code
      if(!res.hasHeader('Content-Type'))res.setHeader('Content-Type','text/plain; charset=utf-8')
      return res.end(req.method==='HEAD'?undefined:body)
    }
    if(!['GET','HEAD'].includes(req.method))return end(405)
    if(!testers&&path==='/course-price.json'){
      const at=now(),{offer}=courseTerms(at,opens)
      res.setHeader('Content-Type','application/json; charset=utf-8')
      return end(200,JSON.stringify({amount:offer.amount,currency:offer.currency,version:offer.version,
        now:at,opens:offer.opens,ends:discountEnds}))
    }
    if(secure){
      const state=access(product)
      if(state!=='open'){
        if(req.headers['sec-fetch-dest']==='document'&&['/full','/full/','/full/index.html'].includes(path)){
          // Keep the original fragment in the browser. It contains the
          // lesson bookmark and is not included in the HTTP request.
          // A rollback can temporarily serve an edition without the relay.
          res.setHeader('Location',bookmarks?(state==='guest'?'/?resume=login':'/?resume=order'):
            (state==='guest'?'/#/account?next=/order':'/#/order'))
          return end(303)
        }
        return end(state==='guest'?401:403,testers?'Войди по личному ключу.':'Полная версия доступна после входа и проверки заказа.')
      }
      if(path==='/full'){res.setHeader('Location','/full/');return end(303)}
    }
    const entry=(secure?paid:guest).get(path)
    if(!entry)return end(404)
    if(entry.policy)res.setHeader('Content-Security-Policy',entry.policy)
    const {file,data}=entry
    const selected=coding(req.headers['accept-encoding'],data)
    if(!selected)return end(406)
    const bytes=data?data[selected]:req.method==='HEAD'?null:readFileSync(file)
    if(selected!=='identity')res.setHeader('Content-Encoding',selected)
    res.setHeader('Content-Type',mime[extname(file)])
    res.setHeader('Content-Length',bytes?.length??statSync(file).size)
    return end(200,bytes)
  }
  return testers?{serve}:{serve,...terms,consent,now}
}
