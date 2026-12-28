# Provision only the course's optional example via the local Zabbix API.
import json,urllib.request,pathlib,time
token=None
def call(method,params):
    headers={'Content-Type':'application/json-rpc'}
    if token: headers['Authorization']='Bearer '+token
    body=json.dumps(dict(id=1,jsonrpc='2.0',method=method,params=params)).encode()
    req=urllib.request.Request('http://127.0.0.1/zabbix/api_jsonrpc.php',body,headers)
    obj=json.load(urllib.request.urlopen(req,timeout=10))
    if 'error' in obj: raise RuntimeError(method+' failed: '+obj['error']['message']+' '+obj['error']['data'][:180])
    return obj['result']
token=call('user.login',dict(username='Admin',password=pathlib.Path('/home/student/.daymayr-zabbix').read_text().strip()))
try:
    name='saad_store DB Backup'
    hosts=call('host.get',dict(filter=dict(host=[name]),output=['hostid'],selectInterfaces=['interfaceid','ip','type']))
    if not hosts:
        tpl=call('template.get',dict(filter=dict(host=['Linux by Zabbix agent']),output=['templateid']))[0]
        group=call('hostgroup.get',dict(filter=dict(name=['Linux servers']),output=['groupid']))[0]
        call('host.create',dict(host=name,interfaces=[dict(type=1,main=1,useip=1,ip='192.168.56.40',dns='',port='10050')],groups=[group],templates=[tpl]))
        hosts=call('host.get',dict(filter=dict(host=[name]),output=['hostid'],selectInterfaces=['interfaceid','ip','type']))
    h=hosts[0]
    interface=next(i for i in h['interfaces'] if i['ip']=='192.168.56.40' and str(i['type'])=='1')
    key='proc.num[mariadbd]'
    query=dict(hostids=h['hostid'],filter=dict(key_=[key]),output=['itemid'])
    if not call('item.get',query):
        call('item.create',dict(name='Проверка работы процесса MariaDB (резервный сервер)',key_=key,hostid=h['hostid'],interfaceid=interface['interfaceid'],type=0,value_type=3,delay='15s'))
    item=call('item.get',query)[0]
    if not call('trigger.get',dict(itemids=item['itemid'],output=['triggerid'])):
        call('trigger.create',dict(description='Процесс MariaDB остановлен на '+name,expression='last(/'+name+'/'+key+')=0',priority=4))
finally:
    call('user.logout',[])
