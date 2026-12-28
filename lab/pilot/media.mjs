import {createHash} from 'node:crypto'
import {createReadStream,createWriteStream} from 'node:fs'
import {pipeline} from 'node:stream/promises'
import {cache,host} from './platform.mjs'
import {access,mkdir,rename,rm,mkdtemp,realpath} from 'node:fs/promises'
import path from 'node:path'
const base='https://cloud.debian.org/images/cloud/bookworm/20261217-2695/debian-12-generic-'
const ubuntu='https://cloud-images.ubuntu.com/noble/20261215/noble-server-cloudimg-'
export const files={
 'noble-arm64':[ubuntu+'arm64.img','988fa609ca9078ab9374d7574adb0c86ff108340a1afd24e1131018dcf9fb6c5'],
 'noble-amd64':[ubuntu+'amd64.img','8b30889c4dd7210ebb9a875fb57ea0a678064afcbeea2c73fc921352dacf8757'],
 'install-amd64':['https://cdimage.debian.org/mirror/cdimage/archive/12.15.0/amd64/iso-cd/debian-12.15.0-amd64-netinst.iso','cd4462c06aa8892e692c0c4b9c17802f38c8ab8690e85cbfb5ccaa5956e9af17'],
 arm64:[base+'arm64-20261217-2695.qcow2','b8b49b5b4aff738e0909652086de4d17c6f4018ea936e6ad415136a490315bf40a7b2e6b70dab81fc28f1dac462a88335d1334de02868a28ced292aa66308fa4'],
 amd64:[base+'amd64-20261217-2695.qcow2','f06282cbd7cff52406d93e1bf205ec41c0d841bbac9664fc32044b148bb96033fff736655b5dff045f887927c41973ba7a697198af8ed6a6bca4ff38872f9ef9'],
 'install-arm64':['https://cdimage.debian.org/mirror/cdimage/archive/12.15.0/arm64/iso-cd/debian-12.15.0-arm64-netinst.iso','2ff1c33f31bbfae04251267d9fd1cb098c055f7cf39d9943b0cf8d5e73a17eba']
}
export function imageFile(kind,arch=host.image){
 const id=['install','noble'].includes(kind)?kind+'-'+arch:kind
 if(!Object.hasOwn(files,id))throw Error('Для этой системы нет учебного образа.')
 const [url,sum]=files[id]
 const file=kind==='noble'?(arch==='arm64'?'ubuntu.img':'ubuntu-amd64.img'):
  'daymayr-debian12-'+(kind==='install'?arch+'.iso':kind+'.qcow2')
 return {url,sum,file}
}
export async function verifyImage(file,sum){
 const h=createHash(sum.length===64?'sha256':'sha512')
 for await(const buf of createReadStream(file))h.update(buf)
 return h.digest('hex')===sum
}
async function mirrorRequest(url,cancel){
 const limit=AbortSignal.timeout(900000)
 const signal=cancel?AbortSignal.any([cancel,limit]):limit
 for(let redirects=0;redirects<=5;redirects++){
  const target=new URL(url)
  if(target.protocol!=='https:'||target.username||target.password)throw Error('Для образов нужен HTTPS.')
  const res=await fetch(target,{signal,redirect:'manual'})
  if(res.ok)return res
  await res.body?.cancel()
  if(![301,302,303,307,308].includes(res.status)||!res.headers.get('location'))break
  url=new URL(res.headers.get('location'),target)
 }
 throw Error('Зеркало недоступно.')
}
export async function download(url,file,progress,label='образ',cancel){
 for(let attempt=1;attempt<=3;attempt++){
  try{
   cancel?.throwIfAborted()
   const res=await mirrorRequest(url,cancel)
   if(!res.ok||!res.body)throw Error('Не удалось получить образ.')
   const total=Number(res.headers.get('content-length'))
   let received=0,stamp=0
   await pipeline(res.body,async function*(body){
    for await(const chunk of body){
     received+=chunk.length
     if(received>2**30)throw Error('Слишком большой файл.')
     if(Date.now()>stamp+900){
      stamp=Date.now()
      progress('Загружаю '+label+' · '+Math.floor(received/2**20)+(total?' из '+Math.ceil(total/2**20):'')+' МиБ')
     }
     yield chunk
    }
   },createWriteStream(file,{mode:0o600}))
   return
  }catch(error){
   cancel?.throwIfAborted()
   if(error.code==='ENOSPC')throw Error('На диске не хватает места. Освободи место и повтори попытку.')
   if(attempt===3)throw Error('Не получилось скачать '+label+' с '+new URL(url).hostname+'. Проверь интернет и повтори запуск.')
  }
 }
}
export async function media(kind,progress=()=>{}){
 const {url,sum,file}=imageFile(kind)
 await mkdir(cache,{recursive:true})
 const dst=path.join(cache,file)
 const exists=await access(dst).then(()=>true,()=>false)
 const tmp=exists?null:await mkdtemp(path.join(cache,'media.'))
 try{
  const pathToFile=exists?dst:path.join(tmp,'image')
  if(!exists)await download(url,pathToFile,progress)
  progress('Проверяю контрольную сумму образа')
  if(!await verifyImage(pathToFile,sum))throw Error('Контрольная сумма образа не совпала. Проверь файл '+file+' в кэше курса.')
  if(!exists)await rename(pathToFile,dst)
  return await realpath(dst)
 }finally{if(tmp)await rm(tmp,{recursive:true,force:true})}
}
