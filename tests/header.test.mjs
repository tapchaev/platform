import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sections,headerMarkup} from '../school/strict/header.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')

test('витрина и курс берут одни и те же разделы из одного файла',()=>{
  const markup=headerMarkup(49),page=read('index.html')
  for(const {text,href} of sections.map(s=>Array.isArray(s)?{text:s.find(x=>/[а-я]/i.test(x)),href:s.find(x=>x.startsWith?.('#'))}:{text:s.text||s.title||s.label,href:s.href})){
    assert.ok(markup.includes(text),text)
    if(href)assert.ok(markup.includes('href="'+href+'"'),href)
  }
  assert.ok(page.includes(markup.slice(0,200)))
  assert.doesNotMatch(read('school/landing.css')+read('school/trail/landing.css')+read('school/trail/theme.css'),/\.tr-nav\s*\{|\.tr-logo\s*\{/)
})
test('старое правило выгрузки для nav не двигает меню на средних экранах',()=>{
  const nav=read('school/strict/header.css').match(/^\.tr-nav\{([^}]*)\}/m)[1]
  for(const rule of ['order:0','width:auto','height:auto'])assert.ok(nav.includes(rule),rule)
})
test('у всех уроков один финал',()=>{
  for(const name of ['school/first-login.js','school/pilot.js','school/reader-build.mjs'])assert.match(read(name),/strictUI\.Finish/,name)
})
