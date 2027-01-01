// Read once at startup. Never attach credentials, raw JSON or provider errors
// to log output. Only the two booleans are safe to send to a browser.
import {readFileSync} from 'node:fs'
import {createPostboxSender} from './postbox.mjs'
const record=(o,keys)=>!!o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).every(k=>keys.includes(k))
const credential=v=>typeof v==='string'&&/^[A-Za-z0-9._~-]{12,256}$/.test(v)

export function studentConfig(config){
  if(!record(config,['version','pepper','yandex','mail'])||config.version!=='students-2027'||
     typeof config.pepper!=='string'||!/^[a-f0-9]{64}$/.test(config.pepper)||
     !config.yandex&&!config.mail)throw Error('Missing student configuration')
  const result={pepper:config.pepper}
  if(Object.hasOwn(config,'yandex')){
    const id=config.yandex
    if(!record(id,['client','secret'])||!credential(id.client)||!credential(id.secret)||id.client===id.secret)
      throw Error('Invalid Yandex ID configuration')
    result.client=id.client
    result.secret=id.secret
  }
  if(Object.hasOwn(config,'mail')){
    if(!record(config.mail,['from','serviceAccount'])||typeof config.mail.from!=='string'||
       !/@(?:[a-z0-9-]+\.)*cyberobarg\.ru$/i.test(config.mail.from))throw Error('Invalid sender for this course')
    result.sendCode=createPostboxSender(config.mail)
  }
  return result
}
export function readStudentConfig(file){
  let config
  try{config=JSON.parse(readFileSync(file,'utf8'))}catch{throw Error('Cannot read the student configuration')}
  return studentConfig(config)
}
