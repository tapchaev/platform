// Test-only, in-memory transport shared by the introductory lesson and transfer.
// Apply to a page or a disposable context. Never fall through to a real endpoint.
import {readFileSync as file} from 'node:fs'
import {serveDesk,frameName} from '../lab/pilot/desk/assets.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {byID} from '../lab/pilot/machines.mjs'
const origin='http://127.0.0.1:58618',agent='http://127.0.0.1:58715'
const read=s=>file(new URL('../'+s,import.meta.url),'utf8')
const doc=read('index.html'),frame=read('lab/pilot/view.html').replace('<body>','<body class="embedded" data-parents="'+origin+'">')

export async function firstServer(target,site){
  const task=lessons.find(l=>l.n===3),vm={...byID('linux-01'),state:'absent',ready:false}
  const lab={lessons:[task],vms:[vm],busy:null,notice:null,version:'test',arch:'arm64',ram:16,examples:[],checks:{}}
  const calls=[],unexpected=[],opened=[],failNext=[]
  const health={agent:true,diagnosis:'ready',virtualbox:true,mac:true}
  // The actual console reads a streaming SSH response, then sends typed characters
  // to the same loopback origin. Keep the stream open after the fake prompt.
  await target.addInitScript(host=>{
    if(location.origin!==host)return
    const fetchStatic=window.fetch.bind(window)
    let stream,line=''
    const write=s=>stream.enqueue(new TextEncoder().encode(s))
    window.fetch=async (path,options)=>{
      const r=await fetchStatic(path,options)
      if(path==='/api/ssh/open'){
        const prompt=await r.text()
        return new Response(new ReadableStream({start(c){stream=c;write(prompt)}}),{headers:r.headers})
      }
      if(path==='/api/ssh/write'){
        const {data}=JSON.parse(options.body)
        if(data){
          write(data)
          line+=data
          if(line==='hostname\r'){write('\r\nlinux-01\r\nstudent@linux-01:~$ ');line=''}
          if(line==='exit\r'){write('\r\nlogout\r\n');stream.close();line=''}
        }
      }
      return r
    }
  },agent)
  await target.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url()),path=url.pathname
    if((url.origin===origin||url.origin===site)&&req.method()==='GET'){
      if(path==='/')return r.fulfill({contentType:'text/html',body:doc})
      if(url.origin===origin&&path==='/lab-version')return r.fulfill({json:{version:'test',latest:null}})
      if(url.origin===origin&&path==='/lab-status')return r.fulfill({json:health})
      if(path==='/favicon.ico')return r.fulfill({status:204})
    }
    if(url.origin===agent){
      if(path==='/embed/3'&&!health.agent)return r.fulfill({status:503,contentType:'text/html',body:'<p>Unavailable</p>'})
      if(path==='/embed/3')return r.fulfill({contentType:'text/html',body:frame})
      if(['/app.js','/styles.css'].includes(path))return r.fulfill({contentType:path.endsWith('css')?'text/css':'application/javascript',body:read('lab/pilot'+path)})
      if(path==='/api/state')return r.fulfill({json:lab})
      if(path==='/api/ssh/open'){
        const {id,n}=req.postDataJSON()
        opened.push([n,id])
        return r.fulfill({headers:{'X-Session':'test'},body:'student@linux-01:~$ '})
      }
      if(path.startsWith('/api/ssh/'))return r.fulfill({json:{}})
      if(path==='/api/services')return r.fulfill({json:{ready:true,services:null}})
      let response
      if(await serveDesk(path,frameName(path),(status,body,contentType)=>{response={status,body,contentType}},'test',[origin]))return r.fulfill(response)
      if(path==='/api/action'&&req.method()==='POST'){
        const {action,n}=req.postDataJSON()
        if(n===3&&['boot','check','stop'].includes(action)){
          if(action==='stop')Object.assign(vm,{state:'poweroff',ready:false})
          if(action==='boot')Object.assign(vm,{state:'running',ready:true,epoch:'boot'})
          calls.push(action)
          if(action==='check'){
            const missed=failNext.shift()
            lab.checks[n]={passed:Object.keys(task.checks).filter(key=>key!==missed),time:Date.now(),installing:false,boot:'boot'}
          }
          lab.notice={n,action,serial:calls.length,ok:true,text:'Проверка завершена.'}
          return r.fulfill({status:202,json:{serial:calls.length}})
        }
      }
    }
    unexpected.push([req.method(),url.origin,path])
    return r.abort()
  })
  return {vm,calls,unexpected,opened,health,failNext,checks:task.checks}
}
