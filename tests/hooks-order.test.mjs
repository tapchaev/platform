// React stops the whole page when a component calls a different number of hooks
// after navigation. The course and a chapter share one component, so a hook below
// an early return left the learner with an empty screen.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'

const root=new URL('../school/',import.meta.url)
const files=readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.js')).map(f=>[f,readFileSync(new URL(f,root),'utf8')])
// A component of these files opens with «  function Name(» and closes with «\n  }».
export const late=source=>[...source.matchAll(/\n  function ([A-Z]\w*)\([^\n]*\{\n([\s\S]*?)\n  \}/g)].flatMap(([,name,body])=>{
  const lines=body.split('\n')
  // Four spaces are the component itself, six are the inside of its «if».
  const exit=lines.findIndex((l,i)=>/^    if\(.*\breturn\b/.test(l)||/^      return\b/.test(l)&&/^    if\(.*\{$/.test(lines.slice(0,i).findLast(x=>/^    \S/.test(x))||''))
  if(exit<0)return []
  return lines.slice(exit+1).filter(l=>/^    \S/.test(l)&&/\bReact\.use[A-Z]|\.useRoute\(|=use\(/.test(l)).map(l=>name+': '+l.trim().slice(0,80))
})
test('хуки React стоят выше любого раннего выхода',()=>{
  assert.deepEqual(late("\n  function Page({mode}){\n    if(mode){\n      return 1\n    }\n    React.useEffect(()=>{},[])\n    return 2\n  }").length,1)
  assert.deepEqual(files.flatMap(([f,s])=>late(s).map(x=>f+' · '+x)),[])
})
