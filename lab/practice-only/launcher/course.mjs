// Private desktop edition. No update, install, sign-in or purchase service.
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {desktop,terminal} from './desktop.mjs'

// Only this narrow state projection is available to the catalogue.
// Never route credentials, destinations or VM results from a browser.
async function accountRequest(req,res,link){
  function send(status,value){
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify(value||{}))
  }
  if(!link)return send(404)
  const headers=req.headers,origin='http://'+headers.host
  if(headers['x-lab-edition']!==(link.site==='tester'?'tester':undefined))return send(403)
  if(headers['sec-fetch-site']!=='same-origin'||
     headers.origin!==undefined&&headers.origin!==origin)return send(403)
  if(req.method==='GET')return send(200,link.view())
  if(req.method!=='POST')return send(405)
  if(headers.origin!==origin||headers['x-lab-version']!=='1'||
     headers['content-type']!=='application/json')return send(403)
  let input=''
  for await(const part of req){
    input+=part
    if(input.length>128)return send(413)
  }
  let body
  try{body=JSON.parse(input)}catch{return send(400)}
  if(!body||Object.keys(body).length!==1||
     !['start','refresh','confirm','unlink'].includes(body.action))return send(400)
  try{return send(200,await link.manage(body.action))}
  catch(error){return send([401,403,409].includes(error?.status)?error.status:503,link.view())}
}

export function catalogue(serve,status,account=()=>null){
  return createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-DNS-Prefetch-Control','off')
    if(req.headers.host!=='127.0.0.1:'+req.socket.localPort){res.writeHead(404);res.end();return}
    try{
      if(req.url==='/lab-account')return await accountRequest(req,res,account())
      if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
      if(req.url!=='/lab-status')return await serve(req,res)
      const state=await status()
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'})
      res.end(req.method==='HEAD'?undefined:JSON.stringify(state))
    }catch{
      if(res.headersSent)return res.destroy()
      res.writeHead(503)
      res.end()
    }
  })
}
async function run(){
  const native=process.argv.includes('--desktop')
  const only=process.argv.includes('--catalogue-only')
  const config=JSON.parse(await readFile(new URL('version.json',import.meta.url),'utf8'))
  if(config.edition!=='practice-only'||config.web!==58618||config.agent!==58715)throw Error('edition')
  const {serveCourse}=await import('./web.mjs')
  const send=message=>console.log(JSON.stringify(message))
  let status=async()=>({agent:false,protocol:null,virtualbox:false})
  let link
  const page=catalogue(serveCourse,()=>status(),()=>link)
  page.listen(only?0:config.web,'127.0.0.1')
  await once(page,'listening')
  const url='http://127.0.0.1:'+page.address().port+'/'
  // Tests can exercise the exact bundled HTML on an ephemeral port with no
  // imports of the server, VM helpers, SSH, host probe or browser launcher.
  if(only){console.log(url);return}
  const {name}=await import('./agent-health.mjs')
  const variant=config.site==='tester'?'-tester':''
  if(name!=='daymayr-practice-47-v1-'+config.web+'-'+config.agent+variant)throw Error('protocol')
  const {createAccountLink}=await import('./account-link.mjs')
  const {labServer,usage,connectAccount}=await import('./server.mjs')
  if(!labServer.listening)await once(labServer,'listening')
  if(labServer.address()?.address!=='127.0.0.1'||labServer.address().port!==config.agent)throw Error('port')
  link=createAccountLink({site:config.site})
  connectAccount(link)
  const {vb}=await import('./vbox.mjs')
  const {openLocal,diagnose,host,bundled}=await import('./platform.mjs')
  status=async()=>{
    const diagnosis=await diagnose(vb,host,bundled)
    return {agent:labServer.listening,protocol:name,virtualbox:diagnosis==='ready',diagnosis}
  }
  if(native){
    send({status:'ready'})
    await desktop(usage,process.stdin,send)
  }else{
    console.log('Практикум DAYMAYR · '+url)
    console.log('Оставь окно открытым. Перед выходом выключи учебные машины. Для завершения нажми Ctrl+C.')
    const done=terminal(usage)
    if(!process.argv.includes('--no-open'))await openLocal('course').catch(()=>console.log('Открой в браузере '+url))
    await done
  }
  page.close()
  labServer.close()
  process.exit(0)
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  run().catch(error=>{
    const occupied=error.code==='EADDRINUSE'
    console.error(occupied?'Закрой другую копию Lab и повтори запуск.':'Не удалось запустить практикум. Проверь комплект файлов.')
    process.exit(occupied?2:1)
  })
