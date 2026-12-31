// The whole programme on the front page: what a beginner starts with, then every chapter by its topic.
import {chapters} from '../path.mjs'
export const tasks=[
  ['foto','312 фотографий','Разложи снимки по месяцам одной строкой'],
  ['sait','Свой сайт','Подними страницу и открой её с телефона'],
  ['avariya','Магазин лежит, 02:47','Найди, почему сайт отвечает ошибкой'],
  ['sluzhba','Приложение, которое встаёт само','Проверь, запустится ли оно снова после сбоя']
]
const lessons=n=>n+' '+(n%10===1&&n%100!==11?'урок':n%10>1&&n%10<5&&(n%100<10||n%100>20)?'урока':'уроков')
const row=(href,n,name,note,size)=>'<a class="item" href="'+href+'"><span class="n">'+n+'</span><span><strong>'+name+'</strong><small>'+note+'</small></span><span class="t">'+size+'</span></a>'
const part=(name,note,free)=>'<div class="part'+(free?' free':'')+'"><h3>'+name+'</h3><span>'+note+'</span></div>'
export function program(nets,apps,works){
  const [first,...rest]=chapters,all=chapters.flatMap(c=>c.ids).length+nets+apps
  return '<div class="list">'+part('Бесплатный модуль','7 уроков, около 2 часов в браузере, вход не нужен',true)+
    row('#/courses/1',1,first.topic,first.title,lessons(first.ids.length))+
    row('#/net','','Как заказ доходит от кассы до сервера','Сети, уроки 1–3',lessons(3))+
    '<div class="item"><span class="n"></span><span><strong>Четыре задания на пять минут</strong><span class="four">'+tasks.map(([id,name])=>'<a href="#'+id+'">'+name+'</a>').join('')+'</span></span><span class="t">4 задания</span></div>'+
    part('Дальше в курсе',lessons(all-first.ids.length-3)+' и '+(works-2)+' работ на своём сервере. Сейчас тоже открыты')+
    rest.map(c=>row('#/courses/'+c.id,c.id,c.topic,c.title==='Финальный проект'?'DAYMAYR Boutique':c.title,lessons(c.ids.length))).join('')+
    row('#/net','','Сети руками: провода, роутер, порты, HTTPS','Второй курс, уроки 4–'+nets,lessons(nets-3))+
    row('#/dev','','Своё приложение на сервере','Служба, секреты, Nginx впереди',lessons(apps))+'</div>'
}
