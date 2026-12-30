import {ownFiles} from './training.mjs'
import {react,writeConversation} from './talk/index.mjs'
import {homework} from './homework/index.mjs'
import {attachFirstHomework} from './first-homework.mjs'
import {mailLesson} from './mail.mjs'
import {lessonTitles} from './lesson-titles.mjs'
import {amendPractice} from './practice-fixes.mjs'
import {wordpress} from './wordpress.mjs'
import {asterisk} from './asterisk.mjs'
import {applyMentor} from './mentor.mjs'
import {changes} from './recall.mjs'
import {familiar} from './recall-more.mjs'
import {followUp} from './student-voice.mjs'
import {editDialogue} from './conversation.mjs'
import {teachTopic} from './topics/index.mjs'
import {correct} from './corrections.mjs'
import {askToType} from './typing.mjs'
// Editorial overlay for the exported course. Keep the original file and turn indices intact.
export const accounts = {
  29: { alex:'khalim' },
  31: { alice:'leila', bob:'said' },
  41: {
    'elena.i':'zarema.m', 'petr.s':'timur.a', 'ivan.p':'aslan.a',
    'maria.s':'leila.m', 'alexey.s':'said.i', 'oleg.i':'ruslan.a',
    'Ivan Petrov':'Aslan Aliev', 'Maria Sidorova':'Leila Magomedova', 'Alexey Smirnov':'Said Isaev'
  },
  45: { dev_alex:'dev_khalim' },
  49: { alice:'leila', bob:'said' }
}
const pair = {Алиса:'Лейла', Алисы:'Лейлы', Боб:'Саид', Боба:'Саида'}
const names = {
  1: {'Светлана Волкова':'Амина','Светланы Волковой':'Амины','Светланы':'Амины'},
  4: {'Клиент "Фотограф Иван" заказал':'Амина заказала'},
  10: {'От: Анна,':'От: Амина,'},
  24: {'Меня зовут Джон, я владелец':'Меня зовут Амина, я отвечаю за каталог'},
  29: {Алекс:'Халим'},
  30: {'Имя: Иван\nФамилия: Петров':'Имя: Аслан\nФамилия: Алиев','Имя: Анна\nФамилия: Сидорова':'Имя: Лейла\nФамилия: Магомедова'},
  31: pair,
  41: {
    'Елена Иванова':'Зарема Мусаева','Елену Иванову':'Зарему Мусаеву',
    'Петр Смирнов':'Тимур Алиев','Петра Смирнова':'Тимура Алиева',
    'Иван Петров':'Аслан Алиев','Ивана Петрова':'Аслана Алиева',
    'Мария Сидорова':'Лейла Магомедова','Марии Сидоровой':'Лейлы Магомедовой',
    'Алексей Смирнов':'Саид Исаев','Олег Иванов':'Руслан Ахмедов','по Марии':'по Лейле',
    Ивана:'Аслана',Мария:'Лейла',Марии:'Лейлы',Марию:'Лейлу',Алексей:'Саид',
    Алексея:'Саида',Алексеем:'Саидом',Олега:'Руслана'
  },
  45: {Алексей:'Халим',Алекса:'Халима',Алекс:'Халим'},
  49: pair
}
function cast(id,text){
  for(const [from,to] of Object.entries(accounts[id]||{}))text=text.replaceAll(from,to)
  for(const [from,to] of Object.entries(names[id]||{})){
    text=text.replace(new RegExp('(?<![А-Яа-яЁё])'+from+'(?![А-Яа-яЁё])','gu'),to)
  }
  return text
}
const shortReplies=new Map([
  ['Давай начнем урок','Начнём!'],['Понятно. Что дальше?','Что дальше?'],
  ['Понял. Что дальше?','А дальше?'],['Ясно. Что дальше?','Что дальше?'],
  ['Понятно.','Ясно.'],['Хорошо, что дальше?','Что дальше?']
])
function voice(id,i,role,text){
  if(role==='student')return shortReplies.get(text)??text
  // Only rewrite the words preceding an explanation. Leave commands, output and steps alone.
  if(id===5 && i===2 && text.startsWith('Итак, давай представим нашего клиента'))return 'В студии PixelPerfect каждый день меняют код и загружают снимки. Из-за одной ошибки или сбоя сервера они могут потерять всю работу.'
  if(id===10 && i===2)text=text.replace(/^Начнем с того[^\n]+\nНо сначала[^\n]+/,'Дизайн-студия «АртФактор» прислала письмо. Перед чтением подготовим две папки — для заявок и резервных копий.')
  if(id===24 && i===2)text=text.replace(/^Итак, мы начинаем нашу миссию[^\n]+/,'Амина прислала срочное письмо из «SuperGadgets». Откроем его в консоли.')
  if(id===29 && i===2)text=text.replace(/^Отлично, мы определили цели[^\n]+\n\nНаша задача[^\n]+/,'Разработчик Халим развернул проект «Код и Дизайн». Теперь он не может править файлы, а сайт не загружает картинки. Разберёмся с правами.\n\nСначала установим Nginx, чтобы в системе появился пользователь www-data, который нам ещё понадобится.')
  if(id===41 && i===5 && text.startsWith('Теперь мы видим реальную рабочую заявку'))return 'Вот заявка от HR. Создадим аккаунты для Аслана, Лейлы и Саида. Доступ Халима нужно заблокировать.'
  if(id===41 && i===55)text=text.replace(/^Отлично! Группы созданы\.[^\n]+/,'Группы готовы. Распределим сотрудников. Начнём с Аслана, он разработчик.')
  return text
    .replace(/^(?:Отлично|Супер|Идеально|Прекрасно|Великолепно|Замечательно|Отличная работа)[.!] +(?:[✨🎯🚀🎉👍👏✅💪🔥] +)?(?=[А-ЯЁ])/u,'')
    .replace(/^(?:На этом уроке мы|Сегодня мы) научимся /,'Научимся ')
    .replace(/^Итак, давай /,'Давай ')
    .replace(/^Отлично, (?:раз ты готов, )?давай приступим\. Представь, что /,'Представь, что ')
}
export function readCourse(html){
  const prefix='ox=JSON.parse('+String.fromCharCode(96)
  const start=html.indexOf(prefix)
  const end=html.indexOf(String.fromCharCode(96)+'),Wn=',start)
  if(start<0||end<0)throw Error('Lesson export not found')
  const raw=html.slice(start+prefix.length,end)
  const data=JSON.parse(raw.replace(/\\([\\$`])/g,'$1'))
  return {data,start,end:end+2}
}
export function editCourse(html){
  const {data,start,end}=readCourse(html)
  for(const [key,lesson] of Object.entries(data)){
    const id=Number(key)
    lesson.brief=cast(id,lesson.brief)
    // Apply corrections that predate the client naming pass.
    if(id===44)lesson.brief=lesson.brief.replaceAll('/5    * /usr/local/bin/server_check.sh','*/5 * * * * /usr/local/bin/server_check.sh')
    if(id===49){
      const socket="PHP_SOCK=$(find /run/php -maxdepth 1 -type s -name 'php*-fpm.sock' -print -quit)"
      lesson.brief=lesson.brief
        .replaceAll('PHP_SOCK=$(ls /var/run/php/php\n-fpm.sock | head -1)',socket)
        .replaceAll('PHP_SOCK=$(ls /var/run/php/php-fpm.sock | head -1)',socket)
        .replaceAll('launchpad_db. TO','launchpad_db.* TO')
        .replaceAll('COUNT()','COUNT(*)')
        .replace(/SELECT\s+FROM visitors/g,'SELECT * FROM visitors')
        .replace(/sudo cat > (\/var\/www\/launchpad\/index\.php|\/etc\/nginx\/sites-available\/launchpad) <</g,'sudo tee $1 >/dev/null <<')
        .replace(/systemctl (status|is-active) php-fpm/g,'systemctl $1 php8.3-fpm')
        .replace('12. Проверьте, что PHP-FPM запущен:', '12. Проверьте, что PHP-FPM запущен. На учебной Ubuntu 24.04 используется служба php8.3-fpm:')
    }
    lesson.dialogue.forEach((turn,i)=>{
      turn.text=voice(id,i,turn.role,cast(id,turn.text))
    })
    applyMentor(id,lesson)
    editDialogue(id,lesson.dialogue)
    followUp(id,lesson.dialogue)
    amendPractice(id,lesson)
    attachFirstHomework(id,lesson)
    if(id===6)wordpress(lesson)
    if(id===8)asterisk(lesson)
    if(id===30)mailLesson(lesson)
    if(homework[id]){
      lesson.homework=homework[id]
      writeConversation(id,lesson)
    }
    correct(id,lesson)
    teachTopic(id,lesson)
    if(homework[id])react(id,lesson)
    askToType(id,lesson)
    const exercise=changes[id]||familiar[id]
    if(exercise)lesson.output=exercise.output
    ownFiles(lesson)
    if(id===1)lesson.output='daymayr'
  }
  const updated=new Set()
  const outline=data[2].dialogue[0]
  const before=html.slice(0,start).replace(/(\{id:(\d+),title:)"([^"]*)"(?=,task:)/g,(entry,prefix,id,old)=>{
    const title=lessonTitles[id]
    if(!title)return entry
    if(updated.has(id))throw Error('Duplicate lesson title '+id)
    updated.add(id)
    outline.text=outline.text.replace(old,title)
    return prefix+JSON.stringify(title)
  })
  if(updated.size!==Object.keys(lessonTitles).length)throw Error('Missing lesson title')
  const json=JSON.stringify(data).replaceAll('<','\\u003c')
  return before+'ox='+json+html.slice(end)
}
// The lessons as they stand in an edited document.
export function readLessons(html){
  const start=html.indexOf('ox={"1":{"brief":')+3
  return JSON.parse(html.slice(start,html.indexOf(',Wn={login:',start)))
}
