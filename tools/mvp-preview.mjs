// A disposable, single-origin fixture. It never uses site credentials or the release tree.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {startPreview} from '../server/account-preview.mjs'
import {readEdition,readPair,recordPair} from './mvp-edition.mjs'
import {coursePreview} from '../server/course-preview.mjs'

const source=fileURLToPath(new URL('../',import.meta.url))
export function verifyEdition(directory,edition){
  readEdition(directory,edition)
  return directory
}
export function buildTrial({rehearsal=false}={}){
  const root=mkdtempSync(join(tmpdir(),'cyberobarg-lesson-'))
  const clean=()=>rmSync(root,{recursive:true,force:true})
  const build=edition=>{
    const out=join(root,edition)
    execFileSync(process.execPath,['build.mjs'],{cwd:source,env:{...process.env,TRIAL:JSON.stringify({out,edition,rehearsal})},
      stdio:['ignore','pipe','inherit']})
    if(rehearsal)rmSync(join(out,'index.html'))
    return join(out,'web')
  }
  try{
    const pair={free:build('free'),full:build('full'),clean}
    recordPair(pair)
    return pair
  }catch(error){clean();throw error}
}
export async function previewMvp({port=0,now,opens,editions}={}){
  const built=editions||buildTrial()
  const clean=()=>{if(!editions)built.clean()}
  try{
    if(readPair(built).guest.rehearsal)throw Error('Separate bank test edition')
    const {free,full}=built
    const course=coursePreview({free,full,now,opens})
    const app=await startPreview({port,course})
    return {site:app.site,pastOperator:app.pastOperator,close:async()=>{try{await app.close()}finally{clean()}}}
  }catch(error){clean();throw error}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const port=Number(process.argv[2]||0)
  if(!Number.isInteger(port)||port<0||port>65535||process.argv.length>3)throw Error('node tools/mvp-preview.mjs [port]')
  const app=await previewMvp({port})
  console.log('Учебный стенд '+app.site+'/')
  console.log('Один пробный профиль Яндекс ID или отдельный адрес на example.test. Код на экране. Банк и почта имитируются.')
  console.log('Остановка Ctrl+C удалит серверные данные. Для повторной проверки используй отдельное окно браузера.')
  let stopping=false
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{
    if(stopping)return
    stopping=true
    await app.close()
  })
}
