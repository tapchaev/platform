// Input is the public programme only. The packaging process never reads
// web/, the Lab agent, grading scripts, work descriptions or account files.
import {createHash} from 'node:crypto'
import {brotliCompressSync,gzipSync} from 'node:zlib'
import {chapters,works} from '../../school/path.mjs'
import {courseTitles} from '../../school/lesson-titles.mjs'

const port=process.argv[2]
if(!/^\d{4,5}$/.test(port)||+port<1024||+port>65535||[58618,58715].includes(+port))throw Error('invalid preview port')
const site='http://127.0.0.1:'+port+'/#'
const escape=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const order=chapters.flatMap(c=>c.ids),practice=order.slice(2)
if(practice.length!==47||new Set(practice).size!==47||practice.some(id=>
  !Number.isInteger(id)||!courseTitles[id]||works.indexOf(id)<2))throw Error('incomplete practice list')

const groups=chapters.map(({title,ids})=>{
  const rows=ids.filter(id=>practice.includes(id)).map(id=>{
    const route='/lesson/'+id
    const price=id===3||id===4?'Бесплатно':'По заказу'
    return `<li id="${route}" data-work="${works.indexOf(id)+1}">
<a href="${site}${route}"><span class="number">${order.indexOf(id)+1}</span><span class="name">${escape(courseTitles[id])}</span><span class="access">${price}</span></a>
</li>`
  })
  return rows.length?`<section><h2>${escape(title)}</h2><ul>${rows.join('\n')}</ul></section>`:''
}).join('\n')

const page=`<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="course-edition" content="EDITION">
<title>Практика Linux · локальная проверка CyberObarg</title>
<style>
*{box-sizing:border-box}
html{color-scheme:dark;background:#091419;color:#e9f2f2;font:100%/1.5 system-ui,sans-serif}
body{max-width:52rem;margin:auto;padding:clamp(1rem,5vw,3rem)}
header{display:flex;align-items:center;justify-content:space-between;gap:.5rem 1rem;flex-wrap:wrap}
header a{color:#79e0b6;display:inline-flex;align-items:center;min-height:44px;text-underline-offset:.2em}
h1,h2{line-height:1.15;text-wrap:balance}
h1{font-size:clamp(2rem,7vw,3.8rem);margin:2rem 0 1rem}
h2{font-size:clamp(1.25rem,4vw,1.55rem);margin:2.25rem 0 .75rem}
p{max-width:58ch;color:#bacfd3}
ul{list-style:none;padding:0;margin:0}
li{border-top:1px solid #33505b;scroll-margin-block:2rem}
li a{display:grid;grid-template-columns:2ch minmax(0,1fr) max-content;gap:.25rem 1rem;align-items:baseline;color:inherit;text-decoration:none;padding:.9rem 0;min-height:48px}
li:target{border-top-color:#ff7430}
li:target .number{color:#ff8a4f}
a:focus-visible{outline:3px solid #ff8a4f;outline-offset:3px}
a:hover .name,a:focus-visible .name{text-decoration:underline;text-underline-offset:.2rem}
.number,.access{font-variant-numeric:tabular-nums;color:#a3b9be}
.name{font-weight:600;overflow-wrap:anywhere}
.access{font-size:.92rem}
@media(max-width:32rem){li a{grid-template-columns:2ch minmax(0,1fr)}.access{grid-column:2}}
</style>
</head>
<body>
<header><strong>CyberObarg</strong><a href="${site}/courses">К программе курса</a></header>
<main id="/courses">
<h1>Практика Linux</h1>
<p>Пробный каталог 47 работ. Выбери урок, чтобы открыть его на локальном стенде курса. Там проверяется доступ. Первые два урока проходят в браузере.</p>
<p>Здесь нет терминала. Установка Lab и запуск машин отключены.</p>
${groups}
</main>
</body>
</html>
`
const edition=createHash('sha256').update(page).digest('hex').slice(0,10)
const html=Buffer.from(page.replace('content="EDITION"','content="'+edition+'"'))
process.stdout.write(JSON.stringify([html,brotliCompressSync(html),gzipSync(html)].map(bytes=>bytes.toString('base64'))))
