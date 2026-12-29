import {readFileSync} from 'node:fs'

// The paintings share the same self-contained, offline export as the lessons.
// Put each large texture in a custom property once, including across shadow roots.
export function ascentBundle(file) {
  const part = name => file('school/ascent/' + name)
  const embed = (name, type='image/webp') => 'data:'+type+';base64,'+
    readFileSync(new URL('../../assets/ascent/'+name,import.meta.url)).toString('base64')
  const textures = ['map','trailhead','foot','bridge','aslan',...Array.from({length:13},(_,i)=>'chapter-'+(i+3))].map(name=>
    '--ridge-'+name+':url('+embed(name+'.webp')+');').join('')
  const fonts=part('fonts.css').replace(/url\(assets\/ascent\/([^)]+)\)/g,
    (_,name)=>'url('+embed(name,'font/woff2')+')')
  const code='const ascentUI=(React=>{\n'+part('entry.js')+'\n})(P)'
  return {
    code,
    styles:fonts+'\n:root{'+textures+'}\n'+part('entry.css'),
    landingStyle:part('landing.css')
  }
}
