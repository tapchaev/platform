from pathlib import Path
import json,re
from reportlab.pdfgen import canvas
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase import pdfmetrics as fm
from reportlab.lib.colors import HexColor as C
from reportlab.lib.pagesizes import A4
root=Path(__file__).resolve().parents[2]
d=json.loads((root/'tmp/pdfs/plan.json').read_text())
dest=root/'output/pdf/daymayr-virtualbox.pdf'
dest.parent.mkdir(exist_ok=True,parents=True)
for k,name in [('r','Arial'),('b','Arial Bold'),('s','Georgia'),('m','Courier New')]:
 fm.registerFont(TTFont(k,'/System/Library/Fonts/Supplemental/'+name+'.ttf'))
g=canvas.Canvas(str(dest),pagesize=A4)
g.setTitle('Моя лаборатория · 47 практических работ Linux в VirtualBox')
g.setAuthor('Cyborg Obarg · DAYMAYR Boutique')
W,H=A4
fg='#102E2B';mut='#46615F';green='#076350';light='#E5F4EB';paper='#F6F8F5';edge='#DCE7E2';white='#FFFFFF';tan='#FCF1DA';ochre='#85420B'
def box(x,y,w,h,col=white,r=9):
 g.setFillColor(C(col));g.roundRect(x,H-y-h,w,h,r,fill=1,stroke=0)
def txt(x,y,t,z=11,k='r',col=fg,maxw=None):
 t=str(t)
 if maxw and fm.stringWidth(t,k,z)>maxw: raise Exception((page,t,maxw,fm.stringWidth(t,k,z)))
 g.setFont(k,z);g.setFillColor(C(col));g.drawString(x,H-y,t)
def wrap(t,w,z,k='r'):
 lines=[];s=''
 for word in t.split():
  if fm.stringWidth((s+' '+word).strip(),k,z)>w and s:lines.append(s);s=''
  s=(s+' '+word).strip()
 if s:lines.append(s)
 return lines
def para(x,y,t,w,z=11,ld=15,k='r',col=fg):
 for line in wrap(t,w,z,k):txt(x,y,line,z,k,col,w);y+=ld
 return y
def jump(x,y,w,h,target):
 g.linkAbsolute('',target,Rect=(x,H-y-h,x+w,H-y),thickness=0)
page=0
def new(section,title=None):
 global page
 if page:g.showPage()
 page+=1
 box(0,0,W,H,paper,0)
 txt(34,32,'CYBORG OBARG   /   LINUX',9,'b',green);txt(356,32,'DAYMAYR BOUTIQUE     /     VIRTUALBOX',9,'b',mut,210)
 box(34,45,527,1,edge,0)
 g.bookmarkPage('p'+str(page))
 if title:g.addOutlineEntry(title,'p'+str(page),0)
 txt(34,69,section,9.4,'b',green)
 if title: txt(34,106,title,24,'s',fg,528)
 box(34,796,527,1,edge,0)
 for x,w,label,p in [(34,63,'Начало',1),(104,70,'Машины',3),(183,55,'Сеть',4),(245,74,'Задания',5),(326,82,'До запуска',29),(415,80,'Источники',30)]:
  txt(x,818,label,9,'b',green);jump(x,799,w,26,'p'+str(p))
 txt(521,818,'%02d / 30'%page,9,'b',mut)
new('ПЛАН ПРАКТИКИ    /    ПРОЕКТ ДЛЯ ПИЛОТА','Моя лаборатория')
box(34,130,527,173,fg,14)
txt(54,169,'47 практических работ по Linux',22,'s',white)
para(54,197,'Студент запускает машины на своём компьютере и управляет ими в окне VirtualBox. Курс подсказывает состав лаборатории, адреса и способ проверки результата.',480,12,17,'r',light)
for x,num,what in [(54,'39','на одной ВМ'),(213,'7','на двух ВМ'),(380,'1','на стенде Proxmox')]:
 txt(x,280,num,24,'b','#A8F0CB');txt(x+39,279,what,10,'r',white)
y=337
for name,t in [('Как читать маршрут','Номера относятся к урокам курса. Уроки 1 и 2 проходят в тренажёре. Работа 1 начинается в уроке 3, работа 47 завершается в уроке 49. Карточки повторения и дополнительные инциденты считаются отдельно.'),('Сколько машин нужно','На x86-64 предлагаются 13 локальных ВМ за весь курс. Одновременно работают максимум две. В уроке 43 два гостя уже находятся внутри выделенного узла Proxmox. На Apple Silicon отдельно планируем также FreePBX.'),('Как пользоваться планом','Выбери урок ниже. Прочитай вопрос, попробуй ответить без подсказки, затем сверь план и проверь результат на своей машине. После работы сохрани доказательства и останови ненужные ВМ.')]:
 txt(34,y,name,13,'b');y=para(34,y+19,t,527,11.3,15.2)+17
txt(34,598,'Открыть урок',13,'b')
for i in range(47):
 n=i+3;x=34+(i%12)*44;y=612+(i//12)*40
 box(x,y,38,33,light if n!=43 else tan,6);txt(x+12,y+21,'%02d'%n,11,'b',green if n!=43 else ochre);jump(x,y,38,33,'p'+str(5+i//2))
txt(34,781,'Параметры ВМ предложены для пилота. Числа отражают распределение работ на x86-64.',9.4,'r',mut,527)
def info(num,title,items):
 new(num,title);y=130
 for i,item in enumerate(items):
  head,text,*cmd=item
  h=len(wrap(text,472,11.1))*14.6+46+len(cmd)*24
  box(34,y,527,h)
  txt(46,y+22,'%02d'%(i+1),10,'b',green)
  txt(74,y+22,head,12.3,'b',fg,471)
  yy=para(74,y+41,text,472,11.1,14.6)
  if cmd:txt(74,yy+8,cmd[0],10.7,'m',green,475)
  y+=h+9
 assert y<805,(page,y)
info('01  /  ВХОД В ЛАБОРАТОРИЮ','Как устроен первый запуск',d['guide'])
new('02  /  ИНВЕНТАРЬ','Какие ВМ создавать и когда')
para(34,132,'Первый номер в строке — создание или импорт. Остальные — повторный запуск. По 2 vCPU на ВМ. Память и предел VDI указаны в ГиБ. Нажми на имя для перехода к первому уроку.',527,10.6,14)
for x,s in [(44,'ИМЯ  /  АДРЕС'),(172,'ОС'),(296,'ОЗУ / VDI'),(367,'УРОКИ')]:txt(x,175,s,8.7,'b',mut)
for i,m in enumerate(d['vm'].values()):
 y=183+i*41
 box(34,y,527,39,white if i%2==0 else '#EDF3EE',4)
 txt(44,y+15,m['name'],10.8,'b',green);txt(44,y+30,m['ip'],9.3,'m',mut)
 txt(172,y+23,m['os'],9.5,'r',fg,123)
 txt(302,y+23,str(m['ram'])+' / '+str(m['disk']),10,'b')
 seq=[]
 for n in m['lessons']:
  if not seq or seq[-1][1]+1!=n:seq.append([n,n])
  else:seq[-1][1]=n
 val=', '.join('%02d'%a+('–%02d'%b if b>a else '') for a,b in seq)
 para(367,y+(16 if len(val)>32 else 23),val,188,9.6,12,'b')
 jump(34,y,527,39,'p'+str(5+(m['first']-3)//2))
para(34,736,'Урок 43 идёт отдельно. В уроке 47 web-01 нужен только для разбора. Для самостоятельной части он уступает место db-01. В уроке 48 web-01 временно выполняет роль обработчика. В уроках 35–41 дополнительные диски подключаются к disk-01.',527,10.4,14,'r',mut)
info('03  /  НАСТРОЙКА СВЯЗИ','Сеть на компьютере ученика',d['network'])
def block(w,y):
 n=w['n']; vm=d['vm']
 box(34,y,527,347,white,11)
 txt(49,y+20,'УРОК %02d    /    РАБОТА %02d ИЗ 47     ·     '%(n,n-2)+w['chapter'],9,'b',green,490)
 txt(49,y+44,w['title'],16,'b',fg,490)
 q=para(49,y+64,w['question'],497,10.5,12,'b',ochre)
 if n==43:head='Стенд pve-01    /    app-server 10.10.10.2    +    db-server 10.10.10.3'
 elif n==47:head='Создать monitor-01 .30     /     Сначала web-01 .10, затем создать db-01 .40'
 else:
  head='     +     '.join(('Импортировать ' if k=='p' else 'Создать ' if k in w['created'] else 'Включить ')+vm[k]['name']+'  '+vm[k]['ip'] for k in w['keys'])
 box(49,q-3,497,23,light,4);txt(57,q+12,head,10.2,'b',green,484)
 q+=37
 rows=[('Подготовка',w['start']),('Связь',w['link']),('Проверка',w['check']),('После',w['end'])]
 z=11.0
 while True:
  ld=z*1.25
  if q+sum(len(wrap(t,405,z))*ld+6 for label,t in rows)<=y+350:break
  z-=.15
 assert z>9,(n,z)
 for label,t in rows:
  txt(49,q,label,10,'b',mut);q=para(141,q,t,405,z,ld)+6
 assert q<y+352,(n,q-y)
for j,w in enumerate(d['work']):
 if j%2==0:
  new('04   /   ПРАКТИКА     •     УРОКИ %02d–%02d'%(w['n'],w['n']+1) if j!=46 else '04   /   ПРАКТИКА     •     ФИНАЛ')
  g.addOutlineEntry('Урок %02d'%w['n']+(' и %02d'%(w['n']+1) if j!=46 else ''),'p'+str(page),0)
 block(w,83+(j%2)*355)
box(34,441,527,293,fg,12)
txt(52,478,'Что показать на защите',18,'s',white)
y=512
for i,s in enumerate(['Показать final-01 в VirtualBox и объяснить, какой адаптер даёт выход за пакетами, а по какому адресу браузер открывает магазин.','Пройти от запроса к daymayr.test до PHP-FPM и записи в MariaDB. Сверить время визита с журналом Nginx.','Назвать способ восстановления сайта и базы из сохранённых копий. Объяснить, чем снимок ВМ отличается от отдельной копии данных.','Это локальное учебное приложение с журналом визитов. Настоящие платежи, заказы и персональные данные покупателей в него не входят.']):
 txt(53,y,'%02d'%(i+1),10,'b','#A8F0CB');y=para(83,y,s,451,11.2,15,'r',white)+15
info('05  /  ДЛЯ АВТОРА КУРСА','Что подготовить до пилота',d['notes'])
new('06  /  СПРАВКА','Материалы и документация')
y=139
y=para(34,y,'Порядок и содержание 47 самостоятельных работ сверены с локальным курсом Linux и school/path.mjs. Имена ВМ, адреса, распределение ресурсов и порядок снимков предложены специально для пилота. Заголовки работ сокращены.',527,11.5,16)+18
for i,(title,url) in enumerate(d['sources']+[['Pan и Rickard · Перенос знаний после самопроверки','https://pubmed.ncbi.nlm.nih.gov/29733621/']]):
 box(34,y,527,36,white,5);txt(47,y+22,'%02d'%(i+1),10,'b',mut);txt(78,y+22,title,11.1,'b',green,427);txt(525,y+22,'→',12,'b',green)
 g.linkURL(url,(34,H-y-36,561,H-y),relative=0,thickness=0);y+=41
para(34,y+22,'Вопросы перед работами предлагают вспомнить решение до просмотра подсказки. В метаанализе Pan и Rickard (2018) изучался перенос знаний на другие задачи. Эффект именно этого варианта курса ещё нужно измерить.',527,11,15)
assert page==30
g.save()
print(dest)
