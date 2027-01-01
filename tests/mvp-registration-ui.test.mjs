import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import {createAccount} from '../school/account.mjs'
import {createBackup} from '../school/backup.mjs'
import {courseIntent} from '../school/course-intent.mjs'

const source=['tester-login.js','account-ui.js','tester-access.js']
  .map(name=>readFileSync(new URL('../school/'+name,import.meta.url),'utf8')).join('\n')
const registration={email:true,yandex:true}
const guest={in:false,registration,tester:false}
const student={...guest,in:true,profile:'student',version:1,emailLinked:false}
const member={...student,profile:'member',tester:true}
const studentConsent='/api/consent?student=1'
const today={text:'Согласие ученика',digest:'digest-student',version:'student'}
const pilot={text:'Согласие участника',digest:'digest-tester',version:'tester'}

// Execute the actual components with local storage and an in-memory API.
// Each form keeps its own hooks across input events. No DOM or network.
function page(me=guest,hash='#/account'){
  const calls=[],moves=[],data=new Map(),storage={
    get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,
    setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
  const location={hash,pathname:'/',replace:url=>moves.push(url),reload:()=>moves.push('reload')}
  const yn=()=>{const [pathname,search]=location.hash.slice(1).split('?');return {pathname,search}}
  const fetch=async(url,{body,headers}={})=>{
    const value=body&&JSON.parse(body)
    calls.push({url,value,headers})
    if(url==='/api/me')return Response.json(me)
    if(url==='/api/progress')return Response.json({progress:value.progress,version:1,changed:1})
    if(url===studentConsent||url==='/api/consent')return Response.json(url===studentConsent?today:pilot)
    if(url==='/api/email/start')return Response.json({ok:true})
    if(url==='/api/email/verify')return Response.json({ok:true,linked:!!headers['X-Profile']})
    throw Error('Unexpected request '+url)
  }
  const win={localStorage:storage,fetch,document:{addEventListener(){}},setInterval:()=>1}
  const account=createAccount(win,createBackup(storage,[1,2,3,4],true),{pilot:true,apply(){}})
  const context={location,yn,fetch,window:{addEventListener(){},removeEventListener(){}},localStorage:storage,history:{replaceState:(_s,_t,url)=>moves.push(url)},
    strictUI:{Row:'row'},LabProgress:'lab',courseIntent,courseTitles:{3:'Сервер',9:'Файлы'},
    netLessons:[],appLessons:[],topicMap:{},setTimeout:()=>0}
  const {createAccountUI,createTesterAccess}=new Function(...Object.keys(context),
    source+'\nreturn {createAccountUI,createTesterAccess}')(...Object.values(context))
  let slots,index,instances=new Map()
  const React={
    createContext:value=>({value}),useContext:context=>context.value,
    createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),
    useState(initial){
      const hooks=slots,i=index++
      if(!(i in hooks))hooks[i]=initial
      return [hooks[i],value=>{hooks[i]=value}]
    },
    useRef(value){return this.useState({current:value})[0]},
    useEffect(effect){const i=index++;if(!(i in slots))slots[i]={cleanup:effect()}},
    useLayoutEffect(){},useSyncExternalStore:(_subscribe,get)=>get()}
  const ui=createAccountUI(React,account,{testers:true,accounts:true,name:'Школа',since:'1 января 2027',email:'help@example.test'})
  const access=createTesterAccess(React,ui,{order:[3,9],number:n=>n,chapterOf:()=>({id:1})},'free',{})
  function draw(name='SignIn'){
    const nodes=[],labels=[],next=new Map()
    function visit(node,path){
      if(typeof node==='string'){labels.push(node);return}
      if(!node||typeof node!=='object')return
      const {type,props,children}=node
      if(typeof type==='function'){
        const id=path+'/'+type.name+'-'+(props.key??'')
        slots=instances.get(id)||[];index=0
        next.set(id,slots)
        return visit(type(props),id)
      }
      if(props.ref)props.ref.current={focus(){},scrollIntoView(){}}
      nodes.push(node)
      children.forEach((child,i)=>visit(child,path+'.'+i))
    }
    visit(React.createElement(ui[name]||access[name]),'')
    for(const [id,hooks] of instances)if(!next.has(id))for(const hook of hooks)hook?.cleanup?.()
    instances=next
    const find=(prop,value)=>nodes.find(n=>n.props[prop]===value)?.props
    return {nodes,find,text:labels.join(' '),links:nodes.filter(n=>n.type==='a').map(n=>n.props.href),
      consent:nodes.find(n=>n.props.type==='checkbox'&&n.props.required)?.props}
  }
  async function render(name){
    await account.open(true)
    draw(name);await flush()
    return draw(name)
  }
  return {draw,render,account,calls,moves,location}
}

test('Вход доступен только после /me с подходящим согласием и способами регистрации',async()=>{
  for(const [email,yandex] of [[true,true],[false,true],[true,false]]){
    const p=page({...guest,registration:{email,yandex}},'#/account?login=1')
    assert.doesNotMatch(p.draw().text,/Согласие|Яндекс ID|ключ/)
    assert.deepEqual(p.calls.map(c=>c.url),['/api/me'])
    const form=await p.render()
    assert.deepEqual(p.calls.map(c=>c.url),['/api/me',studentConsent])
    assert.equal(form.consent.checked,false)
    assert.equal(!!form.find('id','ac-email'),email)
    assert.equal(!!form.find('className','ac-yandex'),yandex)
    assert.equal(form.text.includes('Яндекс ID'),yandex)
    assert.equal(form.text.includes('почт'),email)
    assert.equal(form.find('name','remember').checked,false)
    assert.ok(form.links.includes('#/order?login=key'))
    assert.match(form.text,/Согласие ученика/)
    assert.doesNotMatch(form.text,/заказ|демо|тестирован|приглашени|Lab/i)
  }
})

test('У нового и прежнего входа разные формы и независимые согласия',async()=>{
  for(const [hash,id] of [['#/account','tester-promo'],['#/account?login=1','tester-login-key'],['#/account?login=key','tester-login-key']]){
    const p=page({in:false},hash),form=await p.render()
    assert.ok(form.find('id',id))
    assert.ok(!form.links.includes('#/account'))
    assert.deepEqual(p.calls.map(c=>c.url),['/api/me','/api/consent'])
  }
  const p=page(guest,'#/account?next=/lesson/3')
  const first=await p.render()
  first.consent.onChange({target:{checked:true}})
  assert.equal(p.draw().consent.checked,true)
  const other=first.links.find(h=>h.startsWith('#/order?login=key'))
  assert.ok(other)
  p.location.hash=other
  const key=await p.render('Order')
  assert.ok(key.find('id','tester-login-key'))
  assert.ok(key.links.includes('#/account?next=/lesson/3'))
  assert.equal(key.find('id','tester-consent').checked,false)
  assert.match(key.text,/Согласие участника/)
  assert.doesNotMatch(key.text,/Согласие ученика/)
  p.location.hash='#/account?next=/lesson/3'
  assert.equal((await p.render()).consent.checked,false)
  for(const hash of ['#/account?login=key','#/account?next=/order','#/account?next=%2Forder%3Fnext%3D%252Flesson%252F9']){
    const legacy=await page(guest,hash).render()
    assert.ok(legacy.find('id','tester-login-key'))
    assert.ok(legacy.links.includes('#/account'))
  }
})

test('Почта и Яндекс ID требуют согласия. Повторный вход возвращает к открытому шагу',async()=>{
  const p=page(guest,'#/account?next=/lesson/3')
  let form=await p.render()
  const submit=()=>p.draw().find('className','ac-mail').onSubmit({preventDefault(){}})
  const action='/api/login?next=%2Flesson%2F3'
  let prevented=false
  const yandex=()=>p.draw().find('action',action).onSubmit({preventDefault(){prevented=true}})
  assert.equal(form.find('name','digest').disabled,true)
  yandex()
  assert.equal(prevented,true)
  form.find('id','ac-email').onChange({target:{value:'learner@example.test'}})
  submit()
  assert.ok(p.draw().find('id','ac-miss'))
  assert.ok(!p.calls.some(c=>c.url.includes('/email')))
  form.consent.onChange({target:{checked:true}})
  form.find('name','remember').onChange({target:{checked:true}})
  prevented=false
  yandex()
  assert.equal(prevented,false)
  assert.equal(p.draw().find('name','digest').disabled,false)
  assert.equal(form.find('name','digest').value,today.digest)
  submit()
  await flush()
  assert.deepEqual(p.calls.at(-1).value,{email:'learner@example.test',consent:today.version,digest:today.digest,remember:true,link:false})
  form=p.draw()
  assert.equal(form.find('className','ac-yandex').disabled,true)
  form.find('id','ac-code').onChange({target:{value:'002345'}})
  form.consent.onChange({target:{checked:false}})
  submit()
  assert.equal(p.calls.at(-1).url,'/api/email/start')
  form.consent.onChange({target:{checked:true}})
  submit()
  await flush()
  assert.equal(p.calls.at(-1).url,'/api/email/verify')
  assert.deepEqual(p.calls.at(-1).value,{code:'002345'})
  assert.deepEqual(p.moves,['#/lesson/3?account=in','reload'])
  for(const [next,want] of [['/net/3','/net/3'],['/net/4','/profile'],['/lesson/9','/profile'],['/lab','/profile'],['/full','/profile']]){
    const target=await page(guest,'#/account?next='+next).render()
    assert.ok(target.find('action','/api/login?next='+encodeURIComponent(want)))
  }
})

test('Ответ по коду после ухода с формы не перебивает вход по ключу',async()=>{
  const p=page()
  const form=await p.render()
  form.consent.onChange({target:{checked:true}})
  form.find('id','ac-email').onChange({target:{value:'learner@example.test'}})
  const submit=()=>p.draw().find('className','ac-mail').onSubmit({preventDefault(){}})
  submit()
  await flush()
  p.draw().find('id','ac-code').onChange({target:{value:'123456'}})
  submit()
  assert.equal(p.calls.at(-1).url,'/api/email/verify')
  p.location.hash='#/order?login=key'
  p.draw('Order')
  await flush()
  assert.ok(p.draw('Order').find('id','tester-login-key'))
  assert.deepEqual(p.moves,[])
})

test('Обычная сессия сохраняет прогресс и не получает полный курс или Lab',async()=>{
  const p=page(student,'#/order?next=/lesson/9')
  const order=await p.render('Order')
  assert.equal(p.account.tester(),false)
  assert.deepEqual(p.account.registration(),registration)
  assert.ok(p.account.saved())
  assert.match(order.text,/сначала выйди/)
  assert.ok(order.links.includes('#/profile?leave=1'))
  assert.deepEqual(p.moves,[])
  p.location.hash='#/account?login=key'
  assert.match((await p.render()).text,/сначала выйди/)
  p.location.hash='#/profile'
  for(const name of ['Status','Settings']){
    const screen=await p.render(name)
    assert.ok(!screen.links.some(h=>h.startsWith('/full')))
    assert.ok(!screen.nodes.some(n=>n.type==='lab'))
    assert.doesNotMatch(screen.text,/личный ключ|тестирован|заказ|демо|Lab/i)
  }
  for(const me of [member,{in:true,profile:'legacy',version:1}]){
    const t=page(me,'#/order?next=/lesson/9')
    await t.render('Order')
    assert.equal(t.account.tester(),true)
    assert.deepEqual(t.moves,['/full/#/lesson/9'])
    const settings=await t.render('Settings')
    assert.ok(settings.nodes.some(n=>n.type==='lab'))
    assert.ok(!settings.find('id','ac-email'))
    assert.ok(!t.calls.some(c=>c.url===studentConsent))
  }
})

test('Привязка почты к профилю требует отдельного согласия и совпадения профиля',async()=>{
  const p=page(student,'#/profile')
  let form=await p.render('Settings')
  const submit=()=>p.draw('Settings').find('className','ac-mail').onSubmit({preventDefault(){}})
  assert.equal(form.find('className','ac-mail-consent').checked,false)
  form.find('id','ac-email').onChange({target:{value:'new@example.test'}})
  submit()
  assert.ok(!p.calls.some(c=>c.url.includes('/email')))
  form.consent.onChange({target:{checked:true}})
  submit()
  await flush()
  const start=p.calls.at(-1)
  assert.equal(start.headers['X-Profile'],student.profile)
  assert.equal(start.value.digest,today.digest)
  assert.equal(start.value.link,true)
  form=p.draw('Settings')
  form.find('id','ac-code').onChange({target:{value:'123456'}})
  submit()
  await flush()
  assert.equal(p.calls.at(-1).headers['X-Profile'],student.profile)
  assert.match(p.draw('Settings').text,/Почта привязана/)
  assert.deepEqual(p.moves,[])
})

test('Раздельные документы ведут к исходной форме без торговых условий',async()=>{
  for(const name of ['Privacy','Consent']){
    const p=page(guest,'#/'+name.toLowerCase()+'?next=/lesson/2')
    const doc=await p.render(name)
    assert.equal(p.calls.at(-1).url,studentConsent)
    assert.ok(doc.links.includes('#/account?next=/lesson/2'))
    assert.match(doc.text,/Согласие ученика.*5 минут.*10 минут.*12 часов.*90 дней.*трёх лет.*14 дней/s)
    assert.doesNotMatch(doc.text,/тестирован|личный ключ|Lab|заказ|демо|оплат|стенд/i)
    const tester=await page(guest,'#/'+name.toLowerCase()+'?login=key').render(name)
    assert.match(tester.text,/Согласие участника/)
    assert.ok(tester.links.includes('#/order?login=key'))
    assert.doesNotMatch(tester.text,/Яндекс ID|фамилию/)
    for(const [email,yandex] of [[false,true],[true,false],[true,true]]){
      const {text}=await page({...guest,registration:{email,yandex}},'#/'+name.toLowerCase()).render(name)
      assert.equal(text.includes('логин, имя, фамилию и пол'),yandex)
      assert.equal(text.includes('Эти данные мы не сохраняем'),yandex)
      assert.equal(text.includes('отпечаток идентификатора'),yandex)
      assert.equal(text.includes('одноразового кода'),email)
    }
  }
})
