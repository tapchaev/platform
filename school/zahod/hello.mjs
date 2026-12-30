import {say} from './persona.mjs'
import {esc,plural,pile,heap,month,carry,lost} from './tools.mjs'
// ---------- Первая команда прямо на первом экране главной ----------
export function hello(root,pz){
  const $=q=>root.querySelector(q),input=$('input'),task=$('.start-task')
  const table=pile($('.bed'),12,left=>{$('.cap b').textContent=heap(left)})
  const STAR='mv IMG_202607* 07',SCRIPT='bash razbor.sh'
  let step=0
  const miss=(text,bar='не то')=>{say(pz,'miss',bar);task.innerHTML=text}
  $('form').onsubmit=e=>{
    e.preventDefault()
    const line=input.value.trim().replace(/\s+/g,' '),want=[STAR,SCRIPT][step]
    if(!want)return
    if(!line)return miss(`Строка пустая. Набери <code>${esc(want)}</code> и нажми «Выполнить».`,'жду')
    const m=!step&&line.match(/^mv IMG_2026(0[1-9]|1[0-2])\*(?:\.jpg)? (\d\d)\/?$/)
    if(m&&m[1]!==m[2])return miss(`Так снимки за ${m[1]} уедут в папку ${m[2]}. Компьютер бы послушался. Проверь числа.`,'точно?')
    if(m){
      const n=table.fly(p=>month(p.m)===m[1],14)
      say(pz,'ok',String(n));step=1;input.value=SCRIPT
      task.innerHTML=`<b>${n} ${plural(n,'снимок','снимка','снимков')}, одна строка.</b> Осталось одиннадцать месяцев. Повторять скучно, а скуку отдают скрипту: это файл с командами.`
      return
    }
    if(step&&/^(bash |sh |\.\/)(\.\/)?razbor\.sh$/.test(line)){
      say(pz,'run',String(table.fly(()=>true,5)));setTimeout(()=>say(pz,'ok','готово'),1900)
      step=2;carry.sorted=true;$('form').hidden=true
      task.innerHTML=`<b>${table.all.length} снимков по местам.</b> Поставь это на каждую ночь, и компьютер справится без тебя. <a class="start-go" href="#foto">Продолжить задание</a>`
      return
    }
    miss(lost(line,want,['mv','bash']))
  }
}
