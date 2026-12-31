import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {practice} from '../lab/pilot/practice.mjs'

const read=name=>readFileSync(new URL('../lab/pilot/scripts/'+name+'.sh',import.meta.url),'utf8')
const keys=n=>Object.keys(practice.find(work=>work.n===n).checks)

test('5 · тип папки и доступ проверяются от имени разработчика',()=>{
  assert.deepEqual(keys(5),['user','dirs','sites','hidden'])
  const body=read('check5')
  // Моделируем предикаты find. Ни sudo, ни shell не запускаются.
  const rule=body.match(/asroot -u d\.ivanov find "\$1" -maxdepth 0 -type (\w) (.+?) -print \| grep -Fxq -- "\$1"/)
  assert.ok(rule)
  const accepts=(type,rights)=>type===rule[1]&&rule[2].split(' ').every(flag=>rights.includes({
    '-readable':'r','-writable':'w','-executable':'x'
  }[flag]))
  assert.ok(accepts('d','rwx'))
  for(const [type,rights] of [['f','rwx'],['l','rwx'],['d','rx'],['d','rw'],['d','wx']])
    assert.equal(accepts(type,rights),false,type+rights)
  assert.match(body,/workdir "\$p" && for d in projects styles images; do workdir "\$p\/\$d" \|\| exit 1; done \) && echo dirs/)
  assert.match(body,/workdir "\$p\/projects\/site1" && asroot -u d\.ivanov test -f "\$p\/projects\/site1\/index.html"/)
  assert.match(body,/workdir "\$p\/projects\/site2" &&\s+entry=\$\(asroot -u d\.ivanov find "\$p\/projects\/site2" -mindepth 1 -printf x -quit\) && \[\[ -z \$entry \]\]/)
})

test('43 · три актуальные страницы в потоке tar.gz, без распаковки на диск',()=>{
  assert.deepEqual(keys(43),['link','nano','data','pages','archive','reverse','key'])
  const body=read('check43-app-server')
  const checker=body.match(/<<'PY'\n([\s\S]+?)\nPY\nthen echo archive\nfi/)[1]
  assert.doesNotMatch(body,/archive_has|\.extract(?:all)?\(/)
  assert.match(checker,/os\.O_NOFOLLOW/)
  assert.match(checker,/with regular\('\/tmp\/blog_backup\.tar\.gz'\)[\s\S]*os\.setuid\([\s\S]*ok = matches\(/)
  // Весь блок только компилируем. Вызываем лишь функцию сравнения с файлами в памяти.
  const model=checker.match(/\ndef matches\([\s\S]*?(?=\ndef regular\()/)[0]
  assert.doesNotMatch(model,/\bos\.|(?<!\.)\bopen\(|\bimport\b/)
  const fixtures=String.raw`
import gzip, io, tarfile
from pathlib import PurePosixPath
compile(${JSON.stringify(checker)}, 'check43', 'exec')
${model}
pages = {'index.html': b'<h1>Home</h1>\n', 'about.html': '<h2>О нас</h2>'.encode(),
         'contact.html': b'<h1>Contact</h1>' + b'x' * 65536}
rows = list(pages.items())
def pack(entries):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode='w:gz') as tar:
        for name, data in entries:
            item = tarfile.TarInfo(name)
            if isinstance(data, tuple):
                item.type, item.linkname = data
                tar.addfile(item)
            else:
                item.size = len(data)
                tar.addfile(item, io.BytesIO(data))
    return buf.getvalue()

def valid(data):
    try:
        return matches(io.BytesIO(data), lambda name: io.BytesIO(pages[name]))
    except (OSError, EOFError, tarfile.TarError):
        return False

for prefix in ('', './', 'blog/', 'var/www/blog/'):
    entries = [(prefix, (tarfile.DIRTYPE,''))] if prefix else []
    assert valid(pack(entries + [(prefix+n, b) for n,b in reversed(rows)] + [('note.txt', b'ok')])), prefix
for i, (name, data) in enumerate(rows):
    for wrong in (data[:-1]+b'!', data[:-1], data+b'!', b'', (tarfile.DIRTYPE,''), (tarfile.SYMTYPE, 'index.html'), (tarfile.LNKTYPE, 'index.html')):
        assert not valid(pack(rows[:i] + [(name, wrong)] + rows[i+1:])), name
assert not valid(pack(rows[:2]))
assert not valid(pack(rows + rows[:1]))
assert not valid(pack([('elsewhere/index.html', rows[0][1])] + rows[1:]))
for prefix in ('../', '/'):
    assert not valid(pack([(prefix+n, b) for n,b in rows]))
assert not valid(pack(rows + [('extra', (tarfile.SYMTYPE, 'about.html'))]))
assert not valid(pack(rows)[:-4])
assert not valid(b'not gzip')
`
  execFileSync('python3',['-I','-B','-S','-c',fixtures],{timeout:5000})
})
