// The tree was painted on black. Black becomes transparent, so the picture takes the colour of any night.
// NODE_PATH=<folder with playwright> node tools/tree-alpha.cjs, then node build.mjs
const {chromium}=require('playwright'),fs=require('fs'),path=require('path')
const art=path.join(__dirname,'../assets/engineering-tree.png')
;(async()=>{
  const browser=await chromium.launch({channel:'chrome'}),page=await browser.newPage()
  const make=size=>page.evaluate(async([src,size])=>{
    const img=new Image();img.src=src;await img.decode()
    const c=document.createElement('canvas');c.width=c.height=size
    const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(img,0,0,size,size)
    const d=g.getImageData(0,0,size,size),p=d.data
    // A soft mask in a few steps: exact black-to-alpha made the file four times heavier.
    const m=document.createElement('canvas');m.width=m.height=size
    const q=m.getContext('2d');q.filter='blur('+size/250+'px) brightness(3.2)';q.drawImage(c,0,0)
    const k=q.getImageData(0,0,size,size).data
    for(let i=0;i<p.length;i+=4){
      const a=Math.min(1,Math.max(0,Math.max(k[i],k[i+1],k[i+2])-22)/150)
      p[i+3]=Math.round(Math.round(a*20)/20*255)
    }
    g.putImageData(d,0,0)
    return c.toDataURL('image/webp',.84).split(',')[1]
  },['data:image/png;base64,'+fs.readFileSync(art).toString('base64'),size])
  for(const [name,size] of [['engineering-tree',1254],['engineering-tree-small',720]]){
    const bytes=Buffer.from(await make(size),'base64')
    fs.writeFileSync(path.join(__dirname,'../assets',name+'.webp'),bytes)
    console.log(name,size,bytes.length)
  }
  await browser.close()
})()
