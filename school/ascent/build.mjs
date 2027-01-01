import {readFileSync} from 'node:fs'

// The paintings share the same self-contained, offline export as the lessons.
// Put each large texture in a custom property once, including across shadow roots.
export function ascentBundle(file) {
  const part = name => file('school/ascent/' + name)
  const embed = (name, type='image/webp') => 'data:'+type+';base64,'+
    readFileSync(new URL('../../assets/ascent/'+name,import.meta.url)).toString('base64')
  const textures = ['map','trailhead','foot','bridge','aslan',...Array.from({length:13},(_,i)=>'chapter-'+(i+3))].map(name=>
    '--ridge-'+name+':url('+embed(name+'.webp')+');').join('')
  // Cormorant is only used for this word. Keep the original font for any other motto.
  const heading=file('school/landing.html').match(/class="ridge-motto">\s*<h2>[^<]*<em>([^<]*)<\/em>\s*<\/h2>/)?.[1]
  const motto=heading==='вечна.'?'motto.woff2':'serif.woff2'
  const fonts=part('fonts.css').replace('serif.woff2',motto).replace(/url\(assets\/ascent\/([^)]+)\)/g,
    (_,name)=>'url('+embed(name,'font/woff2')+')')
  const code='const ascentUI=(React=>{\n'+part('entry.js')+'\n})(P)'
  return {
    code,
    styles:fonts+'\n:root{'+textures+'}\n'+part('entry.css'),
    landingStyle:part('landing.css')
  }
}
