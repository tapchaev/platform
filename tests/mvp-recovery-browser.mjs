// Alternate paths in the simulator only. No shell, Lab or real accounts.
import assert from 'node:assert/strict'
import {preview,go,title,type,act,fit,solve,history,models} from './preview.mjs'
await preview(async({open,url})=>{
  for(const [w,h] of [[320,660],[1366,800]]){
    const p=await open(w,h,{hasTouch:w<600})
    const say=async re=>assert.match(await p.locator('.sc-term [role=status]').innerText(),re)
    const send=async(...commands)=>{for(const line of commands)await type(p,line)}
    const reload=async name=>{await p.reload();await title(p,name)}
    for(const id of [3,4]){
      await go(p,url,id)
      for(const [i,t] of models[id].steps.entries()){
        await title(p,t.name)
        await fit(p)
        switch(id+'/'+i){
          case '3/2':
            await send('mkdir src assets\nmkdir docs backups')
            await say(/по одной команде/)
            await send('mkdir src assets','cd /home')
            await reload(t.name)
            await send('cd ~/daymayr_project','mkdir docs backups')
            break
          case '3/6':
            await send('mv ~/notes.txt docs/project_brief.txt')
            await say(/notes.txt/)
            await send('cp docs/project_brief.txt ~/notes.txt')
            break
          case '3/7':
            await send('mv docs backups/')
            await say(/копи/)
            await send('cp -r backups/docs .')
            break
          case '3/8':
            await send('cd docs','cat project_brief.txt','ls ../backups/docs')
            await say(/\.\.\/backups\/docs/)
            await reload(t.name)
            await send('cat ../backups/docs/project_brief.txt')
            break
          case '3/9':
            await send('cd ..',t.cmd)
            break
          case '3/11':
            await send(t.cmd,'pwd')
            // Keep the correction next to the example, once. A mistyped
            // answer is not proof of a deliberate refusal.
            await title(p,t.name)
            assert.match(await p.locator('.sc-instruction').innerText(),/Файл цел\. cp приняла pwd за ответ\. Повтори команду\..*overwrite.*введи n/)
            assert.equal(await p.locator('.sc-cmd').innerText(),t.cmd)
            assert.equal(await p.locator('.sc-term [role=status]').innerText(),'')
            await send(t.cmd)
            await reload(t.name)
            assert.equal(await p.locator('.sc-cmd').innerText(),'n')
            await send('n')
            await title(p,models[3].steps[i+1].name)
            break
          case '4/6':
            await send('mv script.js analitics.js js/',t.cmd)
            await say(/Результат уже на месте|Шаг зачтён/i)
            break
          case '4/8':
            if(w===320){
              await send('ls css js','cd /')
              await reload(t.name)
              await send('cd ~/project_alpha/images','ls')
              await title(p,models[4].steps[9].name)
              await send('cd ..')
            }else{
              await send('ls css js images image')
              await say(/Шаг зачтён/)
              assert.match(await p.locator('.sc-line pre').last().innerText(),/cannot access 'image'/)
              await send('pwd')
            }
            break
          case '4/9':
            assert.match(await p.locator('.sc-gap[data-part=icon]').innerText(),/favicon.svg/)
            await act(p,t)
            await p.locator('.sc-icon').waitFor()
            break
          case '4/10':
            await send('mv price price.txt','mv price.txt prices/')
            break
          default: await act(p,t)
        }
      }
      await title(p,models[id].end[0])
      assert.equal((await history(p)).length,id-3)
      await p.getByRole('button',{name:'К самопроверке',exact:true}).click()
      await solve(p,id)
      assert.equal((await history(p)).length,id-2)
      console.log(w,'№'+id,'ошибки, возврат, исправление и две самопроверки')
    }
    await p.close()
  }
})
