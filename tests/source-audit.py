"""Read local learning exports as data. No external connection or student command execution.
Usage: python3 tests/source-audit.py [directory of bootcamp] [path to saved pre-edit build].
Use --linux-only for the source checks that require only the built local course.
The author's report includes changes to fictional dialogue. Never collect student/user data.
"""
import sys, subprocess, functools, operator, json, re, hashlib, ast
from ipaddress import ip_address, ip_interface, ip_network
from pathlib import Path
from collections import Counter
root = Path(__file__).resolve().parents[1]
folder = Path(sys.argv[1]) if len(sys.argv)>1 else Path.home() / 'Downloads/prostodevops-bootcamp'
out = root / 'audit/evidence'
out.mkdir(parents=True,exist_ok=True)
def write(name,obj):
    (out/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
def digest(v):
    return hashlib.sha256(json.dumps(v,sort_keys=True,ensure_ascii=False).encode()).hexdigest()

@functools.lru_cache(maxsize=20)
def doc(i):
 f=next((folder/'raw').glob(f'{i:03d}*.html'))
 s=f.read_text()
 pieces=[]
 for a in re.finditer(r'self\.__next_f\.push\(',s):
  try:
   t=json.JSONDecoder().raw_decode(s,a.end())[0]
   if len(t)>1 and isinstance(t[1],str):pieces.append(t[1])
  except ValueError:pass
 return ''.join(pieces)
def extract(i,k):
 s=doc(i)
 for a in re.finditer('"'+k+'":',s):
  try:yield json.JSONDecoder().raw_decode(s,a.end())[0]
  except ValueError:pass
def field(i,k):return next(extract(i,k))
def quiz(i):return sorted(field(i,'questions'),key=lambda a:a['order'])


def parsed(html):
    i=html.index('ox={"1":{"brief":')+3
    return json.JSONDecoder().raw_decode(html,i)[0]
def fixtures(s):
    return {i:[title,json.loads(t),json.loads(c)] for i,title,t,c in re.findall(
        r'\{id:(\d+),title:"([^"]*)",task:("(?:\\.|[^"\\])*"),command:("(?:\\.|[^"\\])*")\}',s)}
def probes(d):
    """Document defects in the supplied export. No script is interpreted on this machine."""
    data={}
    def brief(i):return d[str(i)]['brief'].split('## Что прислать')[0]
    script=brief(15).split('#!/usr/bin/env python3\n',1)[1].split('\nPYEOF')[0]
    try:
        ast.parse('#!/usr/bin/env python3\n'+script)
        data[15]={'syntax':'ok'}
    except SyntaxError as e:
        data[15]={'syntax':type(e).__name__,'line':e.lineno,'issue':e.msg}
    prep=next(x for x in brief(29).splitlines() if 'backup.sh' in x and 'sudo tee ' in x)
    parse=subprocess.run(['/bin/bash','--noprofile','--norc','-n'],input=prep+'\n',text=True,
                         env={'PATH':'/usr/bin:/bin'},capture_output=True,timeout=3)
    data[29]={'parseExit':parse.returncode,'doubleQuotes':prep.count('"')}
    data[40]={'includeWithoutHeader':bool(re.search(r'^#include[ \t]*$',brief(40),flags=re.M))}
    for i in [44,48]:
        data[i]={'sudoBeforeRedirection':re.findall(r'^sudo cat > (/(?:etc|usr)/\S+)',brief(i),flags=re.M)}
    data[48]['substitutionOnExample']={}
    for option,value in [('PermitRootLogin','prohibit-password'),('MaxAuthTries','6')]:
        # Model only the two literal expressions on strings. No reads of SSH settings.
        find=r'^#\?'+option+'.'
        if find not in brief(48):continue
        swap=brief(48).split(find+'/',1)[1].split('/')[0]
        old='#'+option+' '+value
        data[48]['substitutionOnExample'][old]=re.sub('^#?'+option+'.',swap,old)
    data[32]={'imageMiB':int(re.search(r'bs=1M count=(\d+)',brief(32))[1]),
              'deviceLabels':sorted(set(re.findall('/dev/(?:loop[0-9]+|sdc)',brief(32))))}
    data[46]={'partitioned':bool(re.search('fdisk /dev/loop10',brief(46))),
              'formattedWhole':bool(re.search(r'mkfs[^\n]* /dev/loop10\s',brief(46)))}
    data[23]={'zoneWithEscapedQuotes':brief(23).count('zone \\"')}
    data[18]={'literalPattern':" -name '.log.' " in brief(18)}
    write('practice-diagnostics.json',data)
def excerpts(before,after):
    """Keep the difference and several context words, never the long, shared code blocks."""
    a,b=before.split(),after.split()
    prefix=suffix=0
    while prefix < min(len(a),len(b)) and a[prefix]==b[prefix]:
        prefix+=1
    while prefix+suffix<min(len(a),len(b)) and a[-1-suffix]==b[-1-suffix]:
        suffix+=1
    def excerpt(words):
        begin=prefix-6 if prefix>9 else 0
        end=len(words)-suffix+7 if suffix>10 else len(words)
        return ('… ' if begin else '')+' '.join(words[begin:end])+(' …' if end<len(words) else '')
    return excerpt(a),excerpt(b)
def speech_log(source,current,before,changed):
    log={'lessons':{},'networks':{},'linux':{}}
    for key,items in changed.items():
        group=log['lessons'][key]=[]
        for j in items:
            a,b=(d[key]['dialogue'][j] for d in (source,current))
            old,new=a['text'],b['text']
            if old in ('Что дальше?', 'А дальше?'):reason='question'
            elif old.startswith('Отлично, ') and old[len('Отлично, '):].lower()==new.lower():reason='repeat'
            elif re.search('«(?:Дальше|Далее|Next)»',old):reason='navigation'
            elif a['role']=='student':reason='student'
            else:reason='teacher'
            left,right=excerpts(old,new)
            assert left!=right,(key,j)
            group.append({'turn':j+1,'speaker':'Аслан' if a['role']=='teacher' else 'Саид',
                          'kind':reason,'old':left,'new':right})
    def openings(path):
        text=(path/'school/first-login.js').read_text().split('  const initial=')[0]
        return re.findall(r"\['[^']+','(Саид, (?:привет! Амина|давай)[^']+)'",text)
    a,b=openings(before),openings(root)
    assert len(a)==len(b)==2
    for i,(l,r) in enumerate(zip(a,b),1):
        assert l!=r
        log['lessons'][str(i)]=[{'turn':1,'speaker':'Аслан','kind':'start','old':l,'new':r}]
    for key,stem in [('networks','studio'),('linux','linux')]:
        def lines(path):
            text=(path/f'school/{stem}-stand.js').read_text()
            return re.findall(r"\['([^']+)','(«.+?»\.?)','([^']+)'",text)
        a,b=lines(before),lines(root)
        assert len(a)==len(b)==6
        for i,((title,l,who),(title2,r,who2)) in enumerate(zip(a,b),1):
            assert (title,who)==(title2,who2) and l!=r
            log[key][i]=[{'speaker':who,'kind':'client','old':l,'new':r}]
    assert len(log['lessons'])==49
    write('speech.json',log)
def check_linux():
    html=(root/'index.html').read_text()
    d=parsed(html)
    assert len(d)==len(fixtures(html))==49
    probes(d)
    stop=re.compile(r'^[ \t]*(?:#{1,6}\s*Что прислать на проверку|Подсказки:|После выполнения всех шагов,? (?:предоставь скриншоты|пришлите содержимое)|Пришлите результаты выполнения команд для проверки)',re.I|re.M)
    blocks=re.compile(r'^BASH\r?\n((?:(?!^BASH$)[\s\S])*?)\r?\n📋[ \t]*$',re.M)
    counts={}
    for i,lesson in d.items():
        if int(i)<3:continue
        task=stop.split(lesson['brief'],1)[0].strip()
        assert task
        samples=blocks.findall(task)
        notes=[]
        for k,line in enumerate(samples,1):
            # -n reads the grammar only. Even command substitutions are never evaluated.
            p=subprocess.run(['/bin/bash','--noprofile','--norc','-n'],input=line+'\n',text=True,
                             env={'PATH':'/usr/bin:/bin'},capture_output=True,timeout=3)
            if p.returncode or p.stderr:
                notes.append({'block':k,'reason':'<PID>' if '<PID>' in line else 'inspect'})
        counts[i]={'renderedBlocks':len(samples),'review':notes}
    obj={'checks':counts,'practiceCount':len(counts),'blockCount':sum(t['renderedBlocks'] for t in counts.values()),
         'syntaxNotes':sum(len(t['review']) for t in counts.values()),'commandsExecuted':0}
    # Keep both the size and the exact list of known placeholders visible.
    sizes=(obj['practiceCount'],obj['blockCount'])
    assert sizes==(47,267),('unexpected Linux exercise/block count',sizes)
    placeholders=[(str(i),t['block'],t['reason']) for i,x in counts.items() for t in x['review']]
    assert placeholders==[('19',b,'<PID>') for b in (4,5,6,7,8,9,11)],placeholders
    print('Linux:',sizes[0],'assignments,',sizes[1],'shell blocks,',len(placeholders),'PID placeholders, 0 commands executed')
    write('linux-blocks.json',obj)
    if len(sys.argv)<3:return
    before=Path(sys.argv[2])
    old=(before/'index.html').read_text()
    source=parsed(old)
    assert fixtures(html)==fixtures(old)
    assert (root/'school/recall.mjs').read_bytes()==(before/'school/recall.mjs').read_bytes()
    assert (root/'school/path.mjs').read_bytes()==(before/'school/path.mjs').read_bytes()
    changed={}
    for i,lesson in d.items():
        original=source[i]
        assert {k:v for k,v in original.items() if k!='dialogue'}=={k:v for k,v in lesson.items() if k!='dialogue'},i
        assert len(original['dialogue'])==len(lesson['dialogue'])
        updated=[]
        for j,(a,b) in enumerate(zip(original['dialogue'],lesson['dialogue'])):
            if a==b:continue
            assert {k:v for k,v in a.items() if k!='text'}=={k:v for k,v in b.items() if k!='text'}
            # No changed code, command, path, number or technical output. The old
            # navigation label Next was prose in the source player.
            def technical(t):
                return re.findall(r'[0-9A-Za-z_]+|[$/<>*=|]',t.replace('«Next»',''))
            assert technical(a['text'])==technical(b['text']),(i,j)
            if a.get('reply') or b.get('reply'):assert a.get('reply')==b.get('reply')
            updated.append(j)
        if updated:changed[i]=updated
    compare={}
    for stem in ('linux','studio'):
        def skeleton(path):
            s=(path/('school/'+stem+'-stand.js')).read_text()
            return re.sub(r"'«.+?»\.?'", "'<speech>'",s)
        assert skeleton(before)==skeleton(root)
        compare[stem]=digest(skeleton(root))
    def intro(path):
        s=(path/'school/first-login.js').read_text().split('  const initial=')[0]
        return re.sub(r"(\['[^']+',)'Саид, (?:привет! Амина|давай)[^']+'",r"\1'<opening>'",s)
    assert intro(before)==intro(root)
    speech_log(source,d,before,changed)
    def protected(source):
        return {k:{**v,'dialogue':[a['role'] for a in v['dialogue']]} for k,v in source.items()}
    def repeated(src):
        return sum(t['text'] in ('Что дальше?', 'А дальше?') for i in range(3,50) for t in src[str(i)]['dialogue'])
    write('content-check.json',{'lessonCount':len(d),'sourceSnapshot':hashlib.sha256(old.encode()).hexdigest(),
      'testedBuild':hashlib.sha256(html.encode()).hexdigest(),
      'genericNextCue':{'before':repeated(source),'after':repeated(d)},
      'unchanged':{'old':digest(protected(source)),'new':digest(protected(d))},
      'exercisePairs':len(fixtures(old)),'tasksAndCommands':digest(fixtures(old)),'hintsAndChecker':digest((root/'school/recall.mjs').read_text()),
      'standExceptSpeech':compare,'courseOrderAndTimes':digest((root/'school/path.mjs').read_text()),
      'editedDialogueLines':sum(map(len,changed.values())),'editedBySourceId':changed,'introOpenings':2,'ticketQuotes':12})

def play_scenario():
    s=field(84,'inlineConfig')
    nodes={n['id']:n for n in s['nodes']}
    metrics={m['id']:m for m in s['metrics']}
    initial={k:v['initialValue'] for k,v in metrics.items()}
    modes={'>=':operator.ge,'<':operator.lt}
    def ending(state):
        for item in s['endings']:
            cond=item['condition']
            if cond.get('default'):return item['id']
            assert cond['operator']=='AND'
            if all(modes[c['comparison']](state[c['metric']],c['value']) for c in cond['rules']):return item['id']
        raise AssertionError('no ending')
    def transition(state,choice):
        result=state.copy()
        for e in choice['effects']:
            name=e['metric']
            result[name]=min(metrics[name]['maxValue'],max(0,result[name]+e['delta']))
        return result
    visited=set()
    @functools.lru_cache(None)
    def count(k,values):
        visited.add(k)
        node=nodes[k]
        if k=='end':return Counter([ending(dict(values))])
        total=Counter()
        for c in node['choices']:
            total.update(count(c['targetNode'],tuple(transition(dict(values),c).items())))
        return total
    counter=count('start',tuple(initial.items()))
    assert set(nodes)==visited and set(counter)=={e['id'] for e in s['endings']}
    # A student path inferred from the incident description. No API call or platform grade.
    k='start'
    state=initial
    for decision in ['outside','now','private','revert','minutes','check','full']:
        choice=next(c for c in nodes[k]['choices'] if c['id']==k+'_'+decision)
        state=transition(state,choice)
        k=choice['targetNode']
    assert k=='end' and ending(state)=='clean'
    return {'nodes':len(visited),'choices':sum(len(n.get('choices',[])) for n in nodes.values()),
            'paths':sum(counter.values()),'pathsByEnding':counter,'completion':s['completionCriteria']['type'],
            'example':{'steps':7,'metricValues':state,'ending':ending(state)},'staticOnly':True}
def address_review():
    """Recalculate the addressing examples in the local archive. Send no packets."""
    first=quiz(71)
    last=quiz(86)
    def fields(q):
        return [t['text'].strip(chr(96)) for t in q['answers']]
    def from_mask(mask):
        return ip_network('0.0.0.0'+mask)
    prefix={o['text']:from_mask(o['text']).num_addresses for o in first[0]['config']['leftItems']}
    options={int(t['text'].split('адрес')[0].replace(' ','')) for t in first[0]['config']['rightItems']}
    assert set(prefix.values())==options
    biggest=sorted((o['text'] for o in first[1]['config']['items']),key=lambda m:-from_mask(m).num_addresses)
    blanks=[v for m in ['/24','/30'] for v in (prefix[m],sum(1 for _ in from_mask(m).hosts()))]
    same=ip_interface('10.0.1.10/24').network==ip_interface('10.0.1.240/24').network
    other=ip_address('10.0.2.10') not in ip_interface('10.0.1.77/24').network
    c=first[5]['config']
    groups={v['label']:[t['text'] for t in c['items'] if ip_address(t['text']) in ip_network(v['label'])] for v in c['categories']}
    assert len(set(sum(groups.values(),[])))==len(c['items'])
    all_ipv4=[s for s in fields(first[6]) if ip_network(s).num_addresses==2**32]
    cidr=str(ip_interface('10.0.3.40/24').network)
    outside=[s for s in fields(first[8]) if ip_address(s) not in ip_network('10.0.0.0/22')]
    try:ip_network('10.0.1.0/16',strict=True)
    except ValueError:strict='rejected'
    else:raise AssertionError('Expected host bits')
    wide=ip_network('10.0.1.0/16',strict=False)
    host=[s for s in fields(last[0]) if ip_address(s) in ip_network('10.0.2.0/28').hosts()]
    routes={ip_network('0.0.0.0/0'):'10.0.1.1',ip_network('10.0.1.0/24'):'on-link',ip_network('10.0.0.0/24'):'10.0.1.254'}
    route=max((n for n in routes if ip_address('10.0.0.53') in n),key=lambda net:net.prefixlen)
    assert all(str(n) in last[7]['text'] for n in list(routes)[1:])
    assert routes[route] in fields(last[7])
    assert prefix=={'/30':4,'/27':32,'/24':256,'/16':65536}
    assert biggest==['/8','/16','/24','/30'] and blanks==[256,254,4,2] and same and other
    assert all_ipv4==['0.0.0.0/0'] and cidr=='10.0.3.0/24' and outside==['10.0.4.1']
    assert host==['10.0.2.14'] and routes[route]=='10.0.1.254'
    return {'method':'local IPv4 calculation, no server grading',
      '071':[prefix,biggest,blanks,same,{'differentSubnet':other},groups,all_ipv4,cidr,outside,
      {'strict':strict,'normalized':str(wide),'rangeRatio':wide.num_addresses//prefix['/24']}],
      '086':{'1':host,'8':{'matchingRoute':str(route),'via':routes[route]}}}
def check_network():
    data={}
    for i in range(70,87):
        md=next((folder/'md').glob(f'{i:03d}*.md')).read_text()
        assert md.strip() and doc(i)
        data[i]={'id':i,'mdWords':len(md.split()),'mdTitle':md.splitlines()[0].lstrip('# '),
                 'mdDigest':digest(md),'rawPayloadDigest':digest(doc(i))}
        if i in (71,75,86):
            config=field(i,'quiz')
            q=quiz(i)
            data[i].update(questions=len(q),passing=config['passingScore'],pool=config['poolEnabled'],
                types=Counter(t['type'] for t in q),explanations=sum(bool(x['explanation']) for x in q),
                questionList=[{'number':n,'sourceOrder':t['order'],'type':t['type'],'hasExplanation':bool(t['explanation']),'digest':digest(t)}
                              for n,t in enumerate(q,1)])
        if i in (73,77,79,81,82,85):
            tasks=field(i,'tasks') if i<82 else field(i,'mission')['goals']
            for t in tasks:
                assert t['description'] and t['checkSteps']
                assert all(x['label'] for x in t['checkSteps'])
            data[i]['goals']=[{'number':n,'title':t['title'],'optional':t.get('required') is False,
               'checks':len(t['checkSteps']),'minutes':t.get('estimateMinutes'),'digest':digest(t)}
               for n,t in enumerate(tasks,1)]
            data[i].update(tasks=len(tasks),checks=sum(len(t['checkSteps']) for t in tasks),
                optional=sum(t.get('required') is False for t in tasks),
                fullMinutes=(sum(t['estimateMinutes'] for t in tasks) if i<82 else field(i,'mission')['brief']['estimateMinutes']),
                mainMinutes=(sum(t['estimateMinutes'] for t in tasks if t.get('required') is not False)
                             if i<82 else field(i,'mission')['brief']['estimateMinutes']))
        if i==84:data[i]['scenario']=play_scenario()
    totals={k:sum(v.get(k,0) for v in data.values()) for k in ['questions','tasks','checks','optional','mainMinutes','fullMinutes']}
    assert totals['questions']==29 and totals['tasks']==47 and totals['checks']==180
    write('network-source.json',{'totals':totals,'entries':data,'addressReview':address_review()})
    print(totals,data[84]['scenario'])
if __name__=='__main__':
    if sys.argv[1:]!=['--linux-only']:
        check_network()
    check_linux()

