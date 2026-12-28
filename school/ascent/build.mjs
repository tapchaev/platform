import {readFileSync} from 'node:fs'

// The map shares the same self-contained, offline export as the lessons.
// Put each large texture in a custom property once, including across shadow roots.
export function ascentBundle(file) {
  const part = name => file('school/ascent/' + name)
  const embed = (name, type='image/webp') => 'data:'+type+';base64,'+
    readFileSync(new URL('../../assets/ascent/'+name,import.meta.url)).toString('base64')
  const textures = ['trailhead','foot','bridge','aslan',...Array.from({length:13},(_,i)=>'chapter-'+(i+3))].map(name=>
    '--ridge-'+name+':url('+embed(name+'.webp')+');').join('')
  const fonts=part('fonts.css').replace(/url\(assets\/ascent\/([^)]+)\)/g,
    (_,name)=>'url('+embed(name,'font/woff2')+')')
  const view='<style>'+part('theme.css')+'</style>'+part('view.html')
    .replace('__ICONS__',()=>part('icons.svg'))
  const code=[
    'const ascentUI=((React,path,historyOf)=>{',
    'const {chapters}=path',
    part('content.js'),
    part('trail.js'),
    'const markup='+JSON.stringify(view).replaceAll('<','\\u003c'),
    'function mount(root,initial,advance,close,signal){',
    part('graph.js'),
    part('map.js'),
    '}',
    part('entry.js'),
    '})(P,schoolPath,()=>Wn.history)'
  ].join('\n')
  return {
    code,
    styles:fonts+'\n:root{'+textures+'}\n'+part('entry.css')+'\n'+part('trail.css'),
    landing:part('landing.html'),
    wires:part('roots.svg'),
    landingStyle:part('landing.css'),
    landingScript:part('landing.js')
  }
}
