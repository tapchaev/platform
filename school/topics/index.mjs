import {readFileSync} from 'node:fs'

// Lessons with a dialogue written anew. In nine of them the exported one taught
// another subject than their title, in 29 and 31 it was twice as long as the lesson
// needs, in 11, 35 and 36 it left the story of the shop, in 3 and 4 nothing ever went wrong.
// The exported one is kept
// as extra reading, so no material is lost.
// Append new ids: progress.js restarts unfinished lessons once per id.
//
//   lead / reply      the opening line and the student's first question
//   todo              what the work consists of, ¶ separates paragraphs
//   more / moreabout  the name of the exported dialogue and why to read it
//   == name           a stage; it always starts after a student's reply
//   А text            Aslan        С text   the student
//   $ command         belongs to Aslan's line above
//   % command         the same, typed by the learner
//   > output          what the student gets back
//   ? a | b           a step Aslan skips aloud: the learner finds the command, b also fits
//   ?? text           what he says when the learner is stuck
//   ! text | answer   a guess the learner may pick instead of a scripted reply,
//   !! text | answer  the right one; the answer opens Aslan's next message
export const ids=[45,48,44,38,46,43,42,47,49,29,31,11,35,36,3,4]
export const said='\n\nОтвет: '
// By default the talk reads as if the right guess was made; useGuesses() swaps both texts.
export function guessTurns(options,next){
  const right=options.findIndex(o=>o.right)
  if(right<0||options.length<2)throw Error('A guess needs a right answer among others: '+options[0]?.text)
  const guess=options.map(o=>[o.text,o.say+' '])
  return [{role:'student',text:options[right].text,guess,right},{...next,text:guess[right][1]+next.text}]
}

export function parse(source){
  const topic={stages:[],dialogue:[]},{dialogue}=topic
  let command=null,output=null,stage=null,replies=0,hands=false,options=null
  const last=()=>dialogue.at(-1)
  function close(){
    if(command)last().text+='\n\n```\n'+command.join('\n')+'\n```'
    if(hands)last().type=command
    if(output){dialogue.push({role:'student',text:'Вывод:\n'+output.join('\n')});replies++}
    command=output=null
    hands=false
  }
  for(const [n,line] of source.trimEnd().split('\n').entries()){
    const fail=why=>{throw Error('Line '+(n+1)+': '+why+': '+line.slice(0,50))}
    const head=line.match(/^(lead|reply|todo|more|moreabout|end) (.+)$/)
    if(head){topic[head[1]]=head[2].replaceAll(' ¶ ','\n\n');continue}
    if(line.startsWith('?? ')){
      if(!last()?.gap)fail('a hint without a skipped step')
      last().gap.hint=line.slice(3).replaceAll('`','')
    }else if(line.startsWith('? ')){
      if(output||command||last()?.role!=='teacher')fail('a skipped step needs a line by Aslan')
      const [wanted,...also]=line.slice(2).split(' | ')
      Object.assign(last(),{type:[wanted],gap:{also}})
    }else if(line.startsWith('!')){
      const [,mark,text,say]=line.match(/^(!!?) (.+?) \| (.+)$/)||fail('a guess needs an answer')
      close()
      if(!options&&last()?.role!=='teacher')fail('a guess needs a question by Aslan')
      ;(options??=[]).push({text,say,right:mark==='!!'})
    }else if(options&&!/^А /.test(line)){
      fail('Aslan answers a guess')
    }else if(/^[$%]/.test(line)){
      if(output||last()?.role!=='teacher')fail('a command needs a line by Aslan')
      if(command&&hands!==(line[0]==='%'))fail('typed and shown commands together')
      hands=line[0]==='%'
      ;(command??=[]).push(line.slice(2))
    }else if(line.startsWith('>')){
      if(!command&&!last()?.gap)fail('output without a command')
      ;(output??=[]).push(line.slice(2))
    }else if(!line){
      close()
    }else if(line.startsWith('== ')){
      close()
      if(dialogue.length&&last().role!=='student')fail('a stage starts after a reply')
      stage=line.slice(3)
    }else if(/^[АС] /.test(line)){
      const text=line.slice(2)
      if(!dialogue.length){
        dialogue.push({role:'teacher',text:topic.todo,lead:topic.lead,reply:topic.reply},{role:'student',text:topic.reply})
        replies=1
        topic.stages.push([0,stage])
        stage=null
      }
      if(line[0]==='А'){
        close()
        if(stage){topic.stages.push([replies+1,stage]);stage=null}
        if(options){
          dialogue.push(...guessTurns(options,{role:'teacher',text}))
          options=null;replies++
        }else dialogue.push({role:'teacher',text})
      }else{
        const answer=!!output
        close()
        if(stage)fail('Aslan opens a stage')
        // The pasted output and the words after it are one reply.
        if(answer)last().text+=said+text
        else if(last().role==='student')fail('two replies in a row')
        else{dialogue.push({role:'student',text});replies++}
      }
    }else fail('unknown mark')
  }
  close()
  for(const key of ['lead','reply','todo','more','moreabout','end'])if(!topic[key])throw Error('No '+key)
  if(options||last().role!=='student')throw Error('The student has the last word')
  last().farewell=topic.end
  return topic
}
export const topics=Object.fromEntries(ids.map(id=>[id,parse(readFileSync(new URL('./'+id+'.txt',import.meta.url),'utf8'))]))

export function teachTopic(id,lesson){
  const topic=topics[id]
  if(!topic)return
  const turns=lesson.dialogue.filter(t=>!/^(?:(?:←|Fullscreen|Reload|Next|Previous)\s*)+$/.test(t.text.trim()))
    .map(({role,text})=>({role,text}))
  lesson.more={title:topic.more,about:topic.moreabout,turns}
  lesson.dialogue=topic.dialogue.map(t=>({...t}))
}
