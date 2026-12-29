// The page bundle is one script. Keep the course's small helpers out of its scope.
export function netModule(file){
  const plain=name=>file('school/net/'+name).replace(/^export /gm,'').replace(/^import .*\n/gm,'')
  return `const {netLessons,labStart,labStop,shopSetup,shopRoads,place,run,begin,advance,seat,explain,explainer,layers,createNetBook}=(()=>{
${plain('protocols.mjs')}
${plain('lessons.mjs')}
${plain('engine.mjs')}
${plain('words.mjs')}
return {netLessons:lessons,labStart,labStop,shopSetup,shopRoads,place,run,begin,advance,seat,explain,explainer,layers,createNetBook}
})()
const {appLessons,appWords}=(()=>{
${file('school/app/lessons.mjs').replace(/^export /gm,'')}
${file('school/app/words.mjs').replace(/^export /gm,'')}
return {appLessons:lessons,appWords:words}
})()
${file('school/net/scenes.js')}
${file('school/net/ui.js')}`
}
