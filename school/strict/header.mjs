// One header for the front page and the course. The front page prints it before
// the course has loaded, the course renders the same sections and classes in React.
export const brandMark='M1 15.9 9 2h15l4.3 7.4h-15l-3.8 6.5 3.8 6.7h15L24 30H9zM15.4 12.5h13l2.5 3.5-2.500 3.7h-13l-2-3.7z'
export const sections=[
  ['home','#/','Учиться','M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15'],
  ['courses','#/courses','Курс','m2 19 7-14 5 9 2-4 6 9z M6 13l3-1 2 1 1-2'],
  ['lab','#/lab','Мой сервер','M4 3h16q2 0 2 2v3q0 2-2 2H4q-2 0-2-2V5q0-2 2-2z M4 14h16q2 0 2 2v3q0 2-2 2H4q-2 0-2-2v-3q0-2 2-2z M6 6.5h.3M6 17.5h.3'],
  ['review','#/review','Карточки','m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5'],
  ['project','#/project','Магазин','M2 7q0-3 2-3h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z']
]
const due='<span class="tr-due" hidden><span></span><span class="ed-sr"> на сегодня</span></span>'
const links=mobile=>sections.map(([id,href,text,glyph])=>'<a href="'+href+'">'+
  (mobile?'<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyph+'"/></svg>':'')+
  '<span>'+text+'</span>'+(id==='review'?due:'')+'</a>').join('')
export function headerMarkup(total){
  return '<header class="tr-head tr-over"><a class="tr-logo" href="#map" title="Дерево направлений" aria-label="Cyborg Obarg, дерево направлений">'+
    '<svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true"><path d="'+brandMark+'"/></svg><span>Cyborg Obarg</span></a>'+
    '<nav class="tr-nav" aria-label="Разделы курса">'+links(false)+'</nav>'+
    '<a class="tr-me" href="#/profile" aria-label="Личный кабинет"><span class="tr-ava" aria-hidden="true">Я</span>'+
    '<span class="tr-who"><b>Кабинет</b><small>0 из '+total+'</small></span></a></header>'+
    '<nav class="tr-tabs" aria-label="Разделы">'+links(true)+'</nav>'
}
