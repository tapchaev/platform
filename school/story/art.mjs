import {readFileSync} from 'node:fs'
import {scenes,cardAlt} from './scenes.mjs'

// Pack each image once. The single-file build also works offline via file://.
export function storyAssets(chapters,cards){
  const seen=new Set()
  function webp(key){
    const bytes=readFileSync(new URL('../../assets/daymayr/story/'+key+'.webp',import.meta.url))
    const src='data:image/webp;base64,'+bytes.toString('base64')
    if(bytes.toString('ascii',8,12)!=='WEBP'||seen.has(src))throw Error('Invalid or duplicate illustration '+key)
    seen.add(src)
    return src
  }
  return {
    lessons:Object.fromEntries(chapters.flatMap(c=>c.ids).map(id=>{
      const [name,copy,alt]=scenes[id]
      return [id,{name,copy,alt,src:webp('lesson-'+id)}]
    })),
    cards:Object.fromEntries(cards.map(({id})=>[id,{src:webp(id),alt:cardAlt[id]}]))
  }
}
