// QR-код без сторонних библиотек: байтовый режим, уровень L, версии 1-13.
const EC=[7,10,15,20,26,18,20,24,30,18,20,24,26],BL=[1,1,1,1,1,2,2,2,2,4,4,4,4],TOT=[26,44,70,100,134,172,196,242,292,346,404,466,532]
const AL=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62]]
const E=[],G=[];for(let i=0,x=1;i<255;i++){E[i]=E[i+255]=x;G[x]=i;x<<=1;if(x>255)x^=285}
const mul=(a,b)=>a&&b?E[G[a]+G[b]]:0
function rs(d,n){let g=[1];for(let i=0;i<n;i++){const h=[...g,0];for(let j=0;j<g.length;j++)h[j+1]^=mul(g[j],E[i]);g=h}
  const r=[...d,...Array(n).fill(0)];for(let i=0;i<d.length;i++){const c=r[i];if(c)for(let j=1;j<g.length;j++)r[i+j]^=mul(g[j],c)}return r.slice(d.length)}
export function qr(text){
  const b=[...new TextEncoder().encode(text)];let v=0;const cap=v=>TOT[v]-EC[v]*BL[v];while(v<13&&b.length+(v>8?3:2)>cap(v))v++
  if(v>12)throw Error('Слишком длинная ссылка')
  let bits='0100'+b.length.toString(2).padStart(v>8?16:8,'0')+b.map(x=>x.toString(2).padStart(8,'0')).join('');const C=cap(v)
  bits+='0000'.slice(0,Math.min(4,C*8-bits.length));bits=bits.padEnd(Math.ceil(bits.length/8)*8,'0')
  const d=bits.match(/.{8}/g).map(x=>parseInt(x,2));for(let i=0;d.length<C;i++)d.push(i%2?17:236)
  const nb=BL[v],short=Math.floor(C/nb),long=C%nb,bl=[];let p=0;for(let i=0;i<nb;i++){const l=short+(i>=nb-long?1:0);bl.push(d.slice(p,p+=l))}
  const ec=bl.map(x=>rs(x,EC[v])),out=[];for(let i=0;i<=short;i++)bl.forEach(x=>i<x.length&&out.push(x[i]));for(let i=0;i<EC[v];i++)ec.forEach(x=>out.push(x[i]))
  const N=21+4*v,M=Array.from({length:N},()=>Array(N).fill(null)),F=Array.from({length:N},()=>Array(N).fill(false))
  const set=(y,x,c)=>{if(y>=0&&x>=0&&y<N&&x<N){M[y][x]=c?1:0;F[y][x]=true}}
  for(const[y,x]of[[0,0],[0,N-7],[N-7,0]])for(let i=-1;i<8;i++)for(let j=-1;j<8;j++){const r=Math.max(Math.abs(i-3),Math.abs(j-3));set(y+i,x+j,r!==2&&r<4)}
  for(let i=8;i<N-8;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
  for(const y of AL[v])for(const x of AL[v]){if(F[y][x]&&!(y===6||x===6))continue;if((y<9&&x<9)||(y<9&&x>N-10)||(y>N-10&&x<9))continue;for(let i=-2;i<3;i++)for(let j=-2;j<3;j++)set(y+i,x+j,Math.max(Math.abs(i),Math.abs(j))!==1)}
  const bch=(x,g,n)=>{let r=x<<n;const l=z=>32-Math.clz32(z);while(l(r)>n)r^=g<<(l(r)-n-1);return x<<n|r}
  const info=(m)=>{const f=bch(1<<3|m,0x537,10)^0x5412;for(let i=0;i<15;i++){const c=f>>i&1;if(i<6)set(i,8,c);else if(i<8)set(i+1,8,c);else set(N-15+i,8,c)
    if(i<8)set(8,N-1-i,c);else if(i<9)set(8,7,c);else set(8,14-i,c)}set(N-8,8,1)}
  info(0);if(v>5){const w=bch(v+1,0x1f25,12);for(let i=0;i<18;i++){const c=w>>i&1,a=Math.floor(i/3),z=i%3+N-11;set(a,z,c);set(z,a,c)}}
  const s=out.map(x=>x.toString(2).padStart(8,'0')).join('');let i=0
  for(let x=N-1,up=true;x>0;x-=2,up=!up){if(x===6)x--;for(let k=0;k<N;k++){const y=up?N-1-k:k;for(const c of[x,x-1])if(!F[y][c])M[y][c]=+(s[i++]||0)}}
  const mk=[(y,x)=>(y+x)%2,(y)=>y%2,(y,x)=>x%3,(y,x)=>(y+x)%3,(y,x)=>((y>>1)+Math.floor(x/3))%2,(y,x)=>y*x%2+y*x%3,(y,x)=>(y*x%2+y*x%3)%2,(y,x)=>((y+x)%2+y*x%3)%2]
  let best,bs=1e9;for(let m=0;m<8;m++){info(m);const Q=M.map((r,y)=>r.map((c,x)=>F[y][x]?c:c^(mk[m](y,x)===0?1:0)));let sc=0,dk=0
    for(let y=0;y<N;y++){let a=0,z=0;for(let x=0;x<N;x++){dk+=Q[y][x];a=x&&Q[y][x]===Q[y][x-1]?a+1:1;z=x&&Q[x][y]===Q[x-1][y]?z+1:1;for(const t of[a,z])sc+=t===5?3:t>5?1:0;if(y&&x&&Q[y][x]===Q[y-1][x]&&Q[y][x]===Q[y][x-1]&&Q[y][x]===Q[y-1][x-1])sc+=3}}
    sc+=10*Math.floor(Math.abs(dk/N/N*100-50)/5);if(sc<bs){bs=sc;best=Q}}
  return best
}
export const qrSvg=t=>{const m=qr(t),N=m.length;return `<svg class="qr" viewBox="-3 -3 ${N+6} ${N+6}" role="img" aria-label="QR-код твоего сайта"><path fill="#fff" d="M-3-3h${N+6}v${N+6}H-3z"/><path fill="#071216" shape-rendering="crispEdges" d="${m.map((r,y)=>r.map((c,x)=>c?`M${x} ${y}h1v1h-1z`:'').join('')).join('')}"/></svg>`}
