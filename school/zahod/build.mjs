import {brandMark} from '../strict/header.mjs'
// Собирает персонажа и первые минуты в один скрипт главной. Курс берёт персонажа из window.cyberObarg.
const persona=plain=>'(()=>{\nconst brandMark='+JSON.stringify(brandMark)+'\n'+plain('persona-paths')+plain('notebook')+plain('persona')+'\nreturn {draw,say,appear,lid}})()'
const plainFrom=file=>name=>file('school/zahod/'+name+'.mjs').replace(/^export /gm,'').replace(/^import .*\n/gm,'')
export const personaScript=file=>'// Собрано командой node build.mjs из school/zahod. Не правь руками.\nwindow.cyberObarg='+persona(plainFrom(file))+'\n'
export function entryModule(file){
  const plain=plainFrom(file)
  // У каждого захода свои имена, поэтому каждый живёт в своей функции.
  const mission=(name,run)=>'const '+run+'=(()=>{\n'+plain(name)+'\nreturn '+run+'})()'
  return 'const persona='+persona(plain)+'\nwindow.cyberObarg=persona\n'+
    'const zahod=(()=>{\nconst {draw,say}=persona\n'+plain('tools')+plain('qr')+'\n'+
    [mission('photos','photos'),mission('site','first'),mission('shop','second'),mission('service','third')].join('\n')+'\n'+
    plain('index')+'\nreturn {match,createEntries}})()'
}
export const personaStyle=file=>file('school/zahod/persona.css')
export const entryMarkup=file=>'<div id="zahod" hidden><template><style>'+file('school/zahod/persona.css')+file('school/zahod/zahod.css')+'</style><main></main></template></div>'
