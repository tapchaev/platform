import {alignExamples} from './approved.mjs'
import {readFileSync} from 'node:fs'

// The index of a source turn is the learner's bookmark. Keep the sequence,
// speaker, attached commands and terminal replies intact. A plain index edits
// only the first line. "n:k" edits one line, "n!" the entire spoken message.
// "n^" retains the last paragraph (command). "n> text" is what the student says
// after the terminal output; react() adds it once every example is final.
// A pilcrow separates paragraphs. Raw blocks are verified in the browser suite.
const reaction=/^(\d+)> (.+)$/
export function react(id,{dialogue}){
  const src=readFileSync(new URL('./'+id+'.txt',import.meta.url),'utf8')
  for(const entry of src.split('\n')){
    const [,number,said]=entry.match(reaction)||[]
    if(!said)continue
    const turn=dialogue[number]
    const output=turn?.role==='student'&&turn.text.match(/^(?:.*?вывод[^\n:]*:|[^\n]*\n)([\s\S]+)$/i)?.[1]
    if(!output||turn.text.includes('\n\nОтвет: '))throw Error('No output to react to '+id+'/'+number)
    turn.text='Вывод:\n'+output.trim()+'\n\nОтвет: '+said
  }
}
export function writeConversation(id,lesson){
  const src=readFileSync(new URL('./'+id+'.txt',import.meta.url),'utf8')
  const {dialogue}=lesson
  const lines=src.trim().split('\n')
  const size=Number(lines.shift())
  if(size!==dialogue.length)throw Error('Re-read dialogue '+id+' before editing its turns')
  const used=new Set()
  for(const entry of lines){
    if(!entry||entry.startsWith('#')||reaction.test(entry))continue
    const match=entry.match(/^(end|\d+)(!|\^|:\d+)? (.+)$/)
    if(!match)throw Error('Invalid line in dialogue '+id+': '+entry.slice(0,30))
    const [,number,mode='',value]=match
    const text=value.replaceAll(' ¶ ','\n\n')
    const key=number+mode
    if(used.has(key))throw Error('Duplicate line in dialogue '+id+'/'+key)
    used.add(key)
    if(number==='end'){
      if(dialogue.at(-1).role!=='student')throw Error('Unexpected ending '+id)
      dialogue.at(-1).farewell=text
      continue
    }
    const turn=dialogue[+number]
    if(!turn||turn.role==='student'&&(/вывод:/i.test(turn.text)||turn.text.includes('\n')))
      throw Error('Re-read response '+id+'/'+key)
    if(mode==='!')turn.text=text
    else if(mode==='^'){
      const at=turn.text.lastIndexOf('\n\n')
      if(at<0)throw Error('Missing command in '+id+'/'+key)
      turn.text=text+turn.text.slice(at)
    }else{
      const parts=turn.text.split('\n'),line=Number(mode.slice(1))
      if(!parts[line]?.trim())throw Error('Missing line '+id+'/'+key)
      parts[line]=text
      turn.text=parts.join('\n')
    }
  }
  alignExamples(id,lesson)
}
