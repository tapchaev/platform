const h=React.createElement
function Signal({id,s}){
  const lines=id===1?
    [['Сервер',s.step>=1&&'photo-server'],['Пользователь',s.step>=2&&'student'],['Рабочая папка',s.step>=3&&'/home/student']]:
    [['Сервер','photo-server'],['Каталог',s.dirs.includes('/home/student/sites/catalog')&&'catalog'],['Фотографии',s.dirs.includes('/home/student/sites/catalog/images')&&'images/']]
  return h('div',{className:'ridge-signal','aria-label':'Схема текущего урока'},
    ...lines.map(([label,value],i)=>h('div',{key:label,'data-ready':!!value},
      h('svg',{viewBox:'0 0 24 24',width:20,height:20,fill:'none',stroke:'currentColor',strokeWidth:1.6,strokeLinejoin:'round','aria-hidden':true},
        h('path',{d:i===0?'M3 3h18v7H3z M3 14h18v7H3z M6 6.5h2 M6 17.5h2':
          id===1&&i===1?'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M5 21c0-9 14-9 14 0':
          'M3 5h6l3 3h9v12H3z M3 11h18'})),
      h('span',null,label),h('strong',null,value||'—'))))
}
return {Signal}
