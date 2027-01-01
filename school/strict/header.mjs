// One header for the front page and the course. The front page prints it before
// the course has loaded, the course renders the same sections and classes in React.
// CyberObarg in one square: the papakha, the beard and the bar with a cursor.
export const brandMark='<path fill="#52666d" d="M7.600 2.500Q16 .4 24.400 2.500 27.500 3.400 27 7.500L25.600 14H6.400L5 7.500Q4.500 3.400 7.600 2.500Z"/><path fill="#b9a7a2" d="M7.500 13h17v8.500Q24.500 28 16 31 7.500 28 7.500 21.500Z"/><path fill="#0a1317" d="M7.500 21.500q1.500 2.700 4.700 2.200 3.800-1.800 7.600 0 3.200.5 4.700-2.200Q24.500 28 16 31 7.500 28 7.500 21.500Zm5.700 4.300q2.800 1.200 5.600 0-2.800-1.500-5.600 0Z"/><path fill="#fff" d="M3 12.800h26v6.400H3z"/><path fill="#0a1317" d="M5.500 14.300h2.700v3.400H5.500z"/>'
export const sections=[
  ['home','#/','Учиться','M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15'],
  ['courses','#/courses','Курс','m2 19 7-14 5 9 2-4 6 9z M6 13l3-1 2 1 1-2'],
  ['lab','#/lab','Мой сервер','M4 3h16q2 0 2 2v3q0 2-2 2H4q-2 0-2-2V5q0-2 2-2z M4 14h16q2 0 2 2v3q0 2-2 2H4q-2 0-2-2v-3q0-2 2-2z M6 6.5h.3M6 17.5h.3'],
  ['project','#/project','Заявки','M2 7q0-3 2-3h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z']
]
const links=mobile=>sections.map(([,href,text,glyph])=>'<a href="'+href+'">'+
  (mobile?'<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyph+'"/></svg>':'')+
  '<span>'+text+'</span></a>').join('')
export function headerMarkup(total,accounts=false,free=false){
  const count=(free?'Пройдено ':'Linux · ')+'0 из '+total
  return '<header class="tr-head"><a class="tr-logo" href="#start" aria-label="CyberObarg, на главную">'+
    '<svg width="34" height="34" viewBox="0 0 32 32" aria-hidden="true">'+brandMark+'</svg><span>CyberObarg</span></a>'+
    '<nav class="tr-nav" aria-label="Разделы курса">'+links(false)+'</nav>'+
    (accounts?'<a class="tr-in" href="#/account">Войти</a>':'')+
    '<a class="tr-me" href="#/profile" aria-label="Мой прогресс, '+count+' уроков"><span class="tr-ava" aria-hidden="true" data-initial="Я"></span>'+
    '<span class="tr-who"><b>Мой прогресс</b> <small>'+count+'</small></span></a></header>'+
    '<nav class="tr-tabs" aria-label="Разделы">'+links(true)+'</nav>'
}
