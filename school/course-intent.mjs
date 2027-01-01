// The return address is a course identifier, never an arbitrary redirect.
// Get the public names and positions from the actual catalogue.
export function courseIntent(route,path,titles,net,apps,tickets,topics){
  if(typeof route!=='string'||route.length>64)return null
  const practice=route.match(/^\/lesson\/([1-9]\d?)\?lab=1$/)
  if(practice){
    const id=Number(practice[1])
    if(id<3||!path.order.includes(id)||!titles[id])return null
    return {name:'Практика · '+path.number(id)+'. '+titles[id],back:'#/courses/'+path.chapterOf(id).id}
  }
  let match=route.match(/^(linux-lab|networks)(?:\/([1-6]))?$/)
  if(match){
    const [,area,index]=match,linux=area==='linux-lab'
    const name=linux?'Заявки Амины':'Поломки сети'
    const chapter=linux&&index&&path.forTicket(Number(index))
    return {name:index?(linux?'Заявка Амины':'Поломка сети')+' · '+index+'. '+tickets[area][Number(index)-1]:name,
      back:chapter?'#/courses/'+chapter.id:linux?'#/courses':'#/net'}
  }
  match=route.match(/^\/(lesson|net|app)\/([1-9]\d?)$/)
  if(match){
    const area=match[1],id=Number(match[2])
    if(area==='lesson'){
      if(!path.order.includes(id)||!titles[id])return null
      return {name:'Linux · '+path.number(id)+'. '+titles[id],back:'#/courses/'+path.chapterOf(id).id}
    }
    const list=area==='net'?net:apps,place=list.findIndex(l=>l.id===id)
    if(place<0)return null
    return {name:(area==='net'?'Сети':'Своё приложение')+' · '+(place+1)+'. '+list[place].title,back:area==='net'?'#/net':'#/dev'}
  }
  const topic=route.match(/^\/review\?topic=([a-z0-9-]+)$/)
  if(topic){
    const found=topics?.find(topic[1])
    return found?{name:'Повторение · '+found.name,back:'#/review'}:null
  }
  const names={
    '/courses':'Курс Linux','/dev':'Linux для разработчика','/net':'Сети руками',
    '/review':'Повторение','/review?mode=lpic1':'Вопросы LPIC-1','/shop':'Витрина DAYMAYR',
    '/project':'Магазин Амины','/lab':'Мой сервер'
  }
  if(Object.hasOwn(names,route))return {name:names[route],back:route.startsWith('/review')?'#/review':'#/courses'}
  return null
}
