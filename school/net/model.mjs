// A deliberately small IPv4 model. Nothing here opens a socket or starts a process.
// State is flat, except for tables that are replaced on every write.
const source='10.0.1.1', server='10.0.2.1', cashier='10.0.0.1'
export const shopResolver='10.0.1.53'
const branches=['kassa','sklad','office']
const ipAt=(m,at)=>at==='site'?server:m[at+'IP']
const cableOn=m=>m.pair&&['kassa','sklad'].every(k=>m[k+'Attached']&&m[k+'Up'])
const cashGateway=m=>m.kassaIP.replace(/\d+$/,'254')
// The shop models a default, the cash desk's /24, or the cash desk alone.
export const withRoute=m=>m.forward&&m.viaKassa===cashGateway(m)&&m.viaSite===(m.siteGateway||'10.0.2.254')&&
  ['default',m.kassaIP,m.kassaIP.replace(/\d+$/,'0/24')].includes(m.siteRoute)
const showRules=m=>['-P INPUT ACCEPT',...m.rules.map(([port,target])=>'-A INPUT -p tcp -m tcp --dport '+port+' -j '+target+(target==='REJECT'?' --reject-with tcp-reset':''))].join('\n')
const listener=(port,pid)=>'LISTEN 0  128  0.0.0.0:'+port+'  0.0.0.0:*  users:(("orders",pid='+pid+',fd=3))'
const natRule=net=>'-A POSTROUTING -s '+net+' -o vr-site -j MASQUERADE'
const translated=m=>m.nat===m.kassaIP.replace(/\d+$/,'0/24')?'10.0.2.254':m.kassaIP
const recordedSyn=ip=>['IP '+ip+'.38182 > '+server+'.5555: Flags [S], seq 3936574482, length 0']

export function freshNetwork(id){
  const m={kassaIP:source,viaKassa:'10.0.1.254',viaSite:'10.0.2.254',siteRoute:'default',forward:true,
    rules:[],listeners:[],hosts:{},probes:{},nodes:[],members:[],learned:[],files:{}}
  switch(id){
    case 3:return {...m,kassaIP:cashier,skladIP:'10.0.0.2',officeIP:'10.0.0.3',silent:'10.0.0.9'}
    case 4:return {...m,kassaIP:'',skladIP:'',neighbors:{}}
    case 5:return {...m,kassaIP:'192.168.50.1',skladIP:'192.168.50.2',officeIP:'192.168.50.3'}
    case 6:return {...m,viaKassa:'',viaSite:'',siteRoute:'',forward:false}
    case 7:return {...m,files:{'before.pcap':recordedSyn(source)}}
    case 8:return {...m,listeners:[7777,8080]}
    case 10:return {...m,listeners:[8080]}
    case 9:return {...m,tls:false}
    case 11:return {...m,forward:false,rules:[[80,'DROP']],listeners:[80,8080],orders:12}
    default:return m
  }
}

// A short deterministic transcript, with one line per reply. A local routing
// error precedes transmission and does not produce packet statistics.
function probe(id,m,at,ip,count){
  const from=ipAt(m,at)
  let trip,ok=true,ttl=64,patch={}
  const noRoute=()=>({out:'ping: connect: Network is unreachable',bad:true,failure:'route',trip:at+' !',note:'Нет маршрута. Запрос не вышел из узла.'})
  if(id===3){
    ok=ip!==m.silent&&[m.skladIP,m.officeIP].includes(ip)
    trip=ok?'kassa '+(ip===m.skladIP?'sklad':'office')+' kassa':'kassa !'
  }else if(id===4){
    if(!from||!m[at+'Up']||!m[at+'Attached'])return noRoute()
    const peer=at==='kassa'?'sklad':'kassa'
    ok=cableOn(m)&&ip===ipAt(m,peer)
    trip=ok?at+' '+peer+' '+at:at+' !'
    // Both ends learn the other address during ARP on this pair of interfaces.
    if(ok)patch.neighbors={...m.neighbors,[at]:{['veth-'+at]:ip},[peer]:{['veth-'+peer]:from}}
  }else if(id===5){
    const peer=branches.find(n=>ipAt(m,n)===ip&&n!==at)
    const active=n=>m.members.includes(n)&&m[n+'Up']
    const arrived=m.bridge&&m.bridgeUp&&active(at)
    ok=arrived&&active(peer)
    trip=ok?at+' br0 '+peer+' br0 '+at:at+' br0 !'
    // A frame teaches the bridge its source even if the destination is silent.
    if(arrived)patch.learned=[...new Set([...m.learned,at,...ok?[peer]:[]])]
  }else{
    if(!(at==='site'?m.viaSite:m.viaKassa))return noRoute()
    const destination=at==='site'?m.kassaIP:server
    ok=ip===destination&&!!withRoute(m)
    const path=at==='site'?'site router kassa':'kassa router site'
    trip=ok?path+' router '+at:id===11?undefined:!m.forward?at+' router !':
      ip===destination&&m.viaKassa===cashGateway(m)?path+' !':at+' !'
    ttl=63
  }
  const lines=['PING '+ip+' ('+ip+') 56(84) bytes of data.']
  for(let n=1;n<=count;n++){
    if(ok)lines.push('64 bytes from '+ip+': icmp_seq='+n+' ttl='+ttl+' time='+(n===1?'0.342':'0.081')+' ms')
    else if(id===3)lines.push('From '+from+' icmp_seq='+n+' Destination Host Unreachable')
  }
  const got=ok?count:0
  lines.push('','--- '+ip+' ping statistics ---',count+' packets transmitted, '+got+' received, '+(!ok&&id===3?'+'+count+' errors, ':'')+(ok?0:100)+'% packet loss, time '+(count-1)*1001+'ms')
  patch.probes={...m.probes,[ip]:{count,got}}
  const observation=id===6&&trip==='kassa router !'?' · на схеме запрос остановился у роутера':
    id===6&&trip==='kassa router site !'?' · на схеме запрос дошёл до сервера':
    id===11?' · место потери неизвестно':' · потери 100%'
  return {patch,trip,bad:!ok,failure:ok?undefined:'loss',out:lines.join('\n'),note:ip+' · ответов '+got+' из '+count+(ok?' · TTL '+ttl:observation)}
}

function connect(m,host,port,http=false){
  const ip=m.hosts[host]||host,rule=m.rules.find(([p])=>p===port)?.[1]
  const error='nc: connect to '+ip+' port '+port+' (tcp) '
  const fail=(out,note,trip,failure)=>({out:http?'curl: (7) Failed to connect to '+ip+' port '+port:out,bad:true,note,trip,failure,patch:{connected:0,http:0}})
  if(ip!==server)return fail('nc: getaddrinfo for host "'+host+'": Name or service not known','Адрес для имени не найден.','kassa !')
  if(!m.viaKassa)return fail(error+'failed: Network is unreachable','Нет маршрута.','kassa !')
  if(!withRoute(m)||rule==='DROP')return fail(error+'timed out: Operation in progress','TCP '+port+' · время ожидания вышло',m.forward?'kassa router site !':'kassa router !','timeout')
  if(rule==='REJECT'||!m.listeners.includes(port))return fail(error+'failed: Connection refused','TCP '+port+' · получен отказ','kassa router site router kassa','refused')
  return {out:http?'HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\n\r\nDAYMAYR · Заказы: '+m.orders:'Connection to '+ip+' '+port+' port [tcp/*] succeeded!',
    patch:{connected:port,http:http?200:0},note:http?'HTTP 200 · проверь тело ответа':'TCP '+port+' · соединение установлено',trip:'kassa router site router kassa'}
}

function capture(m,cmd){
  // These are synthetic, complete excerpts of the shop's own test traffic.
  const read=/^tcpdump (?:-c (\d+) )?-([tn]*)r (\w+\.pcap)( -A(?: \| grep(?: -i)? DAYMAYR)?)?$/.exec(cmd)
  if(read){
    const [,limit,flags,file,ascii]=read
    const lines=m.files[file]
    if(!lines)return {out:'tcpdump: '+file+': No such file or directory',bad:true}
    const kept=lines.slice(0,limit?Number(limit):lines.length)
    const text=kept.map((line,i)=>(flags.includes('t')?'':'10:00:00.00'+i+'000 ')+(ascii?line:line.split('\n')[0])).join('\n')
    if(file==='before.pcap'||file==='after.pcap'||file==='new.pcap'){
      const ip=/^IP ((?:\d+\.){3}\d+)\.\d+ > /.exec(kept[0])?.[1]
      if(!ip)return {out:text,bad:true,note:'В '+file+' не видно адреса отправителя.'}
      const branch=file==='new.pcap'
      return {out:text,patch:{readFile:file,seenSource:ip},
        note:branch?'new.pcap · один пакет':file+' · первая касса · источник '+ip+' · TCP 38182'}
    }
    const filter=ascii?.includes(' -i ')?/DAYMAYR/i:/DAYMAYR/
    const out=ascii?.includes('grep')?text.split('\n').filter(l=>filter.test(l)).join('\n'):text
    const visible=out.includes('DAYMAYR-TEST')
    return {out,patch:{readFile:file,readCount:kept.length,visible},note:file+' · прочитано пакетов '+kept.length}
  }
  const write=/^tcpdump -i (vr-kassa|vr-site) -c (\d+) -w (\w+\.pcap) tcp port (\d+)$/.exec(cmd)
  if(!write)return
  const [,dev,n,file,port]=write
  const lines=samplePackets(m.tls,port).slice(0,Number(n))
  return {out:'tcpdump: listening on '+dev+', link-type EN10MB (Ethernet), snapshot length 262144 bytes\n'+lines.length+' packets captured',
    patch:{files:{...m.files,[file]:lines},captured:dev,readFile:null,visible:false},note:file+' · TCP '+port+' · записано '+lines.length,trip:'kassa router site router kassa'}
}

export function samplePackets(tls,port){
  const a=source+'.47014',b=server+'.'+port
  // Store the printable excerpt with each packet. In TLS mode this sample
  // starts after the handshake. The TCP filter excludes the unrelated UDP.
  return tls?[
    'IP '+a+' > '+b+': Flags [P.], seq 1:35, ack 1, length 34\n    ....Z..c.',
    'IP '+b+' > '+a+': Flags [.], ack 35, length 0\n    ....B..q..',
    'IP '+b+' > '+a+': Flags [P.], seq 1:27, ack 35, length 26\n    ......a...',
    'IP '+a+' > '+b+': Flags [.], ack 27, length 0\n    ......s.e.']:[
    'IP '+a+' > '+b+': Flags [S], seq 4000, length 0\n    ....Z..c.',
    'IP '+b+' > '+a+': Flags [S.], seq 9000, ack 4001, length 0\n    ....B..q..',
    'IP '+a+' > '+b+': Flags [.], ack 1, length 0\n    ......a...',
    'IP '+a+' > '+b+': Flags [P.], seq 1:13, ack 1, length 12\n    ....DAYMAYR-TEST']
}

// Only scoped commands reach this interpreter. Changes, observations and the
// drawing all read the same model. Commands without stdout stay silent.
export function simulate(id,m,at,cmd){
  const change=(patch,note,out='')=>({patch,note,out})
  const read=(out,note)=>({out,note})
  const parts=cmd.split(' '),tail=parts.at(-1),dev=parts[3]
  if(cmd==='hostname')return read('kassa','Имя узла · kassa')
  if(cmd.startsWith('ping '))return probe(id,m,at,tail,Number(parts[2]))
  if(cmd.startsWith('ip -br addr')){
    const name='veth-'+at,ip=ipAt(m,at)
    const status=id===3||cableOn(m)?'UP':'DOWN'
    const line=name+'@if'+(at==='sklad'?11:12)+'   '+status+'   '+(ip?ip+'/24':'')
    return read((cmd==='ip -br addr'?'lo              UNKNOWN   127.0.0.1/8\n':'')+line,name+' · '+status+' · '+(ip||'без адреса'))
  }
  if(cmd.startsWith('ip netns add '))return change({nodes:m.nodes.concat(tail)},'Создан узел '+tail)
  if(cmd==='ip netns list')return read(m.nodes.slice().reverse().join('\n'),'Пространств имён · '+m.nodes.length)
  if(cmd.startsWith('ip link add '))return tail==='bridge'?change({bridge:true},'Мост br0 создан, пока выключен'):change({pair:true},'Созданы два конца veth')
  if(cmd.startsWith('ip link set ')){
    if(dev==='br0')return change({bridgeUp:true},'Мост br0 включён')
    if(parts[4]==='netns')return change({[tail+'Attached']:true},dev+' → '+tail)
    const node=dev.split('-')[1]
    if(parts[4]==='master')return change({members:m.members.concat(node)},dev+' подключён к br0')
    const up=tail==='up'
    const update={[node+'Up']:up,...(!up&&m.learned.includes(node)?{learned:m.learned.filter(n=>n!==node)}:{})}
    return change(update,dev+' · '+(id===4&&up&&!cableOn({...m,...update})?'включён, нет связи со вторым концом':tail.toUpperCase()))
  }
  if(cmd.startsWith('ip addr add '))return change({[at+'IP']:dev.split('/')[0]},tail+' · '+dev)
  if(cmd==='ip neigh'){
    const iface='veth-'+at,ip=m.neighbors[at]?.[iface]
    if(!ip)return read('','Список соседей пуст')
    const [mac,peer]=at==='kassa'?['f2:8a:bd:6f:34:b7','склада']:['ae:65:29:9e:b4:e4','кассы']
    return read(ip+' dev '+iface+' lladdr '+mac+' REACHABLE','ARP · найден MAC '+peer)
  }
  if(cmd==='bridge link show')return read(m.members.map(n=>(17+branches.indexOf(n)*2)+': br-'+n+' master br0 state '+(m[n+'Up']&&m.bridgeUp?'forwarding':'disabled')).join('\n'),'Мост br0 · портов '+m.members.length)
  if(cmd.startsWith('bridge fdb ')){
    const mac=['aa:bb:76:70:a5:f2','ae:65:29:9e:b4:e4','9e:1a:fc:62:5b:f4']
    return read(m.learned.map(n=>mac[branches.indexOf(n)]+' dev br-'+n+' master br0').join('\n'),'Изучено адресов · '+m.learned.length)
  }
  if(cmd.startsWith('ip route add ')||cmd.startsWith('ip route replace ')){
    const dest=parts[3]==='0.0.0.0/0'?'default':parts[3].replace(/\/32$/,'')
    const via=parts[parts.indexOf('via')+1]
    return change(at==='site'?{viaSite:via,siteRoute:dest}:{viaKassa:via},dest+' через '+via)
  }
  if(cmd==='ip route'){
    const via=at==='site'?m.viaSite:m.viaKassa,ip=ipAt(m,at)
    const dest=at==='site'?m.siteRoute:'default'
    return read((via?dest+' via '+via+' dev v-'+at+'\n':'')+ip.replace(/\d+$/,'0/24')+' dev v-'+at+' proto kernel scope link src '+ip,via?dest+' через '+via:'Только местная сеть')
  }
  if(cmd.startsWith('sysctl ')){
    const setting=/^sysctl net\.ipv4\.ip_forward(?:=([01]))?$/.exec(cmd)
    if(!setting)return null
    const write=setting[1]!==undefined,forward=write?setting[1]==='1':m.forward
    return change(write?{forward}:{},'Пересылка IPv4 '+(forward?'включена':'выключена'),'net.ipv4.ip_forward = '+Number(forward))
  }
  if(cmd.startsWith('traceroute '))return {out:'traceroute to '+server+' ('+server+'), 30 hops max\n 1  '+m.viaKassa+'  0.162 ms  0.144 ms  0.131 ms\n 2  '+server+'    0.325 ms  0.301 ms  0.312 ms',note:'Два перехода до сервера',trip:'kassa router kassa router site router kassa'}
  if(cmd.startsWith('iptables -t nat -A ')){
    // Aslan makes a fresh probe after each rule change. File reads must
    // never synthesize an earlier packet from the current branch's address.
    const nat=parts[6],file=m.kassaIP===source?'after.pcap':'new.pcap'
    const files={...m.files,[file]:recordedSyn(translated({...m,nat}))}
    return change({nat,files,readFile:null,seenSource:null},'MASQUERADE · '+nat+' → vr-site')
  }
  if(cmd==='iptables -t nat -S POSTROUTING')return read('-P POSTROUTING ACCEPT'+(m.nat?'\n'+natRule(m.nat):''),m.nat||'Нет правил NAT')
  if(cmd.startsWith('conntrack '))return read('tcp 6 118 TIME_WAIT src='+m.kassaIP+' dst='+server+' sport=38182 dport=5555\n                    src='+server+' dst='+translated(m)+' sport=5555 dport=38182 [ASSURED]','Обратный адрес · '+translated(m))
  if(cmd==='iptables -S INPUT')return change({inspected:true},'INPUT · правил '+m.rules.length,showRules(m))
  if(cmd.startsWith('iptables ')){
    const rules=m.rules.slice(),port=Number(parts[parts.indexOf('--dport')+1]),target=parts[parts.indexOf('-j')+1]
    if(parts[1]==='-D'){
      const index=parts[3]==='-p'?rules.findIndex(([p,t])=>p===port&&t===target):Number(parts[3])-1
      if(!rules[index])return {out:'iptables: Bad rule (does a matching rule exist in that chain?).',bad:true}
      rules.splice(index,1)
    }else if(parts[1]==='-R')rules[Number(parts[3])-1]=[port,target]
    else rules.push([port,target])
    return change({rules,connected:0},'INPUT · '+(rules.map(([p,t])=>p+' '+t).join(' · ')||'нет правил'))
  }
  if(cmd.startsWith('nc '))return connect(m,parts.at(-2),Number(tail))
  if(cmd.startsWith('curl '))return connect(m,server,Number(tail.split(':')[1]?.split('/')[0]||80),true)
  if(cmd.startsWith('tcpdump -i ')&&cmd.endsWith('icmp')){
    const present=parts[2]==='vr-kassa'||m.forward
    const count=present?2:0
    return change({samples:{...m.samples,[parts[2]]:count}},parts[2]+' · запросов '+count,
      'tcpdump: listening on '+parts[2]+', link-type EN10MB (Ethernet)\n'+(present?[1,2].map(n=>'10:00:0'+n+'.000000 IP '+source+' > '+server+': ICMP echo request, id 321, seq '+n+', length 64').join('\n')+'\n':'')+'^C\n'+count+' packets captured')
  }
  if(cmd.startsWith('tcpdump '))return capture(m,cmd)
  if(cmd==='ss -lnpt')return read('State Recv-Q Send-Q Local Address:Port Peer Address:Port Process\n'+m.listeners.map((p,i)=>listener(p,i+195)).join('\n'),'Слушают TCP · '+m.listeners.join(', '))
  if(cmd==='cat /etc/nsswitch.conf')return read('hosts: files dns','Порядок · файл → DNS')
  if(cmd==='cat /etc/resolv.conf')return read('nameserver '+shopResolver,'DNS магазина · '+shopResolver)
  if(cmd.startsWith('echo ')){
    const [,ip,name]=parts
    return change({hosts:{...m.hosts,[name]:ip}},name+' → '+ip+' · только на кассе')
  }
  if(cmd.startsWith('getent ')){
    const ip=m.hosts[tail]
    return {patch:{resolved:ip?tail:null},out:ip?ip+'   '+tail:'',note:ip?tail+' → '+ip:'Системный поиск не дал адреса',bad:!ip,failure:ip?undefined:'absent'}
  }
  if(cmd.startsWith('dig '))return change({dnsStatus:'NXDOMAIN'},'DNS · NXDOMAIN',';; ->>HEADER<<- opcode: QUERY, status: NXDOMAIN, id: 413\n;; flags: qr rd ra; QUERY: 1, ANSWER: 0\n;; QUESTION SECTION:\n;'+tail+'.    IN    A')
  return null
}
