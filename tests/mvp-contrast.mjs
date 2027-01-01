// Follow up on axe's "incomplete" targets in the trial. Measure backgrounds
// under actual words, including images. Use a disposable page and restore its
// scroll position. Never include a field value in diagnostics.
export async function startOfPage(page){
  // A focused field can re-anchor a scrolled Firefox viewport on the next
  // paint. Wait for a stable origin before combining document and image pixels.
  const y=await page.evaluate(()=>window.scrollY)
  await page.waitForFunction(async()=>{
    window.scrollTo({top:0,behavior:'instant'})
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    return scrollY===0
  },undefined,{timeout:3500})
  return y
}
export async function auditContrast(page,selectors){
  if(!selectors.length)return []
  const dialog=page.locator('dialog[open]')
  if(!(await dialog.count()))return measure(page,selectors)
  // The dialog has its own scrolling area. Words past the bottom edge
  // would otherwise be compared to the border or the dimmed page.
  const top=await dialog.evaluate(e=>e.scrollTop),rows=[]
  try{
    for(const selector of selectors){
      await dialog.evaluate((el,target)=>{
        const node=el.querySelector(target)
        if(!node)throw Error('Missing dialog contrast target '+target)
        node.scrollIntoView({block:'center',behavior:'instant'})
      },selector[0])
      rows.push(...await measure(page,[selector],true))
    }
    return rows
  }finally{await dialog.evaluate((e,value)=>{e.scrollTop=value},top)}
}
async function measure(page,selectors,modal=false){
  const y=await startOfPage(page)
  const {items,expanded}=await page.evaluate(async list=>{
    const items=[]
    // On a phone the default view crops the map. All of its topic
    // markers are visible in the expanded view.
    const show=document.querySelector('.cb-whole[aria-expanded="false"]')
    const expanded=!!show?.offsetWidth
    if(expanded)show.click()
    await Promise.all([...document.images].filter(el=>el.offsetWidth).map(el=>{
      el.loading='eager'
      return el.decode().catch(()=>{})
    }))
    await document.fonts.ready
    // Collect positions after scroll anchoring, focus and font layout settle.
    // Use document coordinates for the full-page background below.
    window.scrollTo({top:0,behavior:'instant'})
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    for(const selector of list){
      const seen=new Set()
      if(selector.length!==1)throw Error('Nested contrast target '+selector)
      const source=document.querySelector('dialog[open]')||document
      for(const node of source.querySelectorAll(selector[0])){
        const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT)
        while(walker.nextNode()){
          const n=walker.currentNode,e=n.parentElement,s=getComputedStyle(e)
          if(!n.data.trim()||seen.has(n)||s.visibility==='hidden'||e.closest('script,style,[hidden],svg'))continue
          seen.add(n)
          const rgb=s.color.match(/[.\d]+/g).map(Number),rects=[]
          let alpha=rgb[3]??1
          for(let a=e;a;a=a.parentElement)alpha*=Number(getComputedStyle(a).opacity)
          const r=document.createRange()
          for(const word of n.data.matchAll(/\S+/gu)){
            r.setStart(n,word.index)
            r.setEnd(n,word.index+word[0].length)
            for(const b of r.getClientRects())if(b.width&&b.height)rects.push([b.left+scrollX,b.top+scrollY,b.right+scrollX,b.bottom+scrollY])
          }
          if(rects.length)items.push({selector:selector[0],rgb:rgb.slice(0,3),alpha,rects,
            need:parseFloat(s.fontSize)>=(Number(s.fontWeight)>=700?18.67:24)?3:4.5})
        }
      }
    }
    const hide=document.createElement('style')
    hide.id='audit-background'
    // A fixed tab bar is drawn once over the full-page screenshot. Hide
    // the overlay while measuring the page behind it, not its own glyphs.
    hide.textContent='*:not(svg),*::placeholder{-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}.tr-tabs{visibility:hidden!important}'
    document.head.append(hide)
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    return {items,expanded}
  },selectors)
  try{
    await startOfPage(page)
    const shot=await page.screenshot({fullPage:!modal,animations:'disabled',scale:'css'})
    if(await page.evaluate(()=>scrollY!==0))throw Error('Document moved during contrast measurement')
    return await page.evaluate(async({items,bg})=>{
      const img=new Image()
      img.src='data:image/png;base64,'+bg
      await img.decode()
      const ctx=new OffscreenCanvas(img.width,img.height).getContext('2d',{willReadFrequently:true})
      ctx.drawImage(img,0,0)
      const pixels=ctx.getImageData(0,0,img.width,img.height).data
      const luminance=channels=>{
        const [r,g,b]=channels.map(x=>x/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
        return .2126*r+.7152*g+.0722*b
      }
      return items.map(({selector,alpha,rgb,rects,need})=>{
        let min=22,at
        for(const [l,t,r,b] of rects){
          for(let y=Math.max(0,Math.ceil(t));y<Math.min(img.height,Math.floor(b));y++){
            for(let x=Math.max(0,Math.ceil(l));x<Math.min(img.width,Math.floor(r));x++){
              const i=4*(x+y*img.width),under=[pixels[i],pixels[i+1],pixels[i+2]]
              const a=luminance(under),c=luminance(rgb.map((v,k)=>v*alpha+under[k]*(1-alpha)))
              const value=(Math.max(a,c)+.05)/(Math.min(a,c)+.05)
              if(value<min){min=value;at=[x,y,...under]}
            }
          }
        }
        return {selector,need,min:+min.toFixed(3),at,pass:!!at&&min>=need}
      })
    },{items,bg:shot.toString('base64')})
  }finally{
    await page.evaluate(({y,expanded})=>{
      document.getElementById('audit-background')?.remove()
      if(expanded)document.querySelector('.cb-whole[aria-expanded="true"]')?.click()
      window.scrollTo({top:y,behavior:'instant'})
    },{y,expanded})
  }
}
