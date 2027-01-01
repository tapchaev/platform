// Local verification only. The standalone index.html and the normal release
// tree are intentionally outside both of these web directories.
import {execFileSync} from 'node:child_process'
import {cpSync,lstatSync,mkdirSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve,sep} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {coursePreview} from '../server/course-preview.mjs'
import {pairLabel,pairText,readPair} from './mvp-edition.mjs'
import {buildTrial} from './mvp-preview.mjs'

const source=realpathSync(fileURLToPath(new URL('../',import.meta.url)))
const kinds=['free','full']
const contents=pair=>readPair(pair).manifest

function fresh(run){
  const pair=buildTrial()
  try{return run(pair)}finally{pair.clean()}
}

function compare(actual,expected,packed=true){
  const a=actual.sha256,b=expected.sha256
  for(const path of new Set([...Object.keys(a),...Object.keys(b)])){
    if(!a[path]||!b[path]||a[path]!==b[path]&&(packed||!/[.](?:gz|br)$/.test(path)))
      throw Error('Different course builds · '+path)
  }
}

// Trust a fresh build, never the manifest read from a candidate directory.
export function checkPair(directory,expected=fresh(contents),{rehearsal=false}={}){
  function exact(folder,names){
    if(!lstatSync(folder).isDirectory()||readdirSync(folder).sort().join('/')!==names.join('/'))
      throw Error('Unexpected package contents '+folder)
  }
  exact(directory,[pairLabel,...kinds])
  const pair={}
  for(const kind of kinds){
    const folder=join(directory,kind)
    exact(folder,['web'])
    pair[kind]=join(folder,'web')
    if(!lstatSync(pair[kind]).isDirectory())throw Error('Invalid web directory '+kind)
  }
  const {manifest:actual,guest}=readPair(pair)
  if(guest.rehearsal!==rehearsal)throw Error('Different payment mode')
  // Node 24 and 26 can emit different gzip bytes. Check every stored byte
  // against its own manifest, then compare the originals and reconstruct
  // every variant with the same reader as the preview. No server starts.
  compare(actual,expected,false)
  coursePreview(pair)
  return actual
}

export function buildPair(destination){
  const out=destination&&resolve(destination)
  if(out){
    const parent=realpathSync(dirname(out))
    if(parent===source||parent.startsWith(source+sep)||lstatSync(out,{throwIfNoEntry:false}))
      throw Error('Choose a new directory outside the source tree')
  }
  return fresh(first=>{
    const report=contents(first)
    fresh(second=>compare(contents(second),report))
    // Compare every byte, including both compressed copies. Then unpack
    // and audit the identical payload once against the lesson sources.
    const env={...process.env,MVP_FREE_WEB:first.free,MVP_FULL_WEB:first.full}
    delete env.NODE_TEST_CONTEXT
    execFileSync(process.execPath,['--test','tests/mvp-edition-content.mjs'],{cwd:source,env})
    if(!out)return report
    mkdirSync(out,{mode:0o700})
    try{
      for(const kind of kinds)cpSync(first[kind],join(out,kind,'web'),{recursive:true,errorOnExist:true,force:false})
      writeFileSync(join(out,pairLabel),pairText(report),{flag:'wx'})
      return checkPair(out,report)
    }catch(error){rmSync(out,{force:true,recursive:true});throw error}
  })
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [mode,folder]=process.argv.slice(2)
  if(process.argv.length!==2&&!(process.argv.length===4&&['--out','--check'].includes(mode)&&folder))
    throw Error('node tools/mvp-pair.mjs [--out NEW_DIRECTORY | --check DIRECTORY]')
  const report=mode==='--check'?checkPair(folder):buildPair(folder)
  console.log(report.use)
  console.log(mode==='--check'?'Состав и распакованные файлы совпали с новой сборкой.':'Две сборки совпали, содержимое проверено.')
  console.log(report.editions,Object.keys(report.sha256).length,'файлов',folder?resolve(folder):'')
}
