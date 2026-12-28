import http from 'node:http'
import {readFile} from 'node:fs/promises'
const files=new Map([['/',['index.html','text/html']],['/index.html',['index.html','text/html']],['/plan.pdf',['../../output/pdf/daymayr-virtualbox.pdf','application/pdf']]])
const port=58714
http.createServer(async(req,res)=>{
 const entry=files.get(req.url.split('?')[0])
 if(!entry||!['HEAD','GET'].includes(req.method)){res.writeHead(404);res.end();return}
 try{
 const buf=await readFile(new URL(entry[0],import.meta.url))
 res.writeHead(200,{'Content-Type':entry[1],'Content-Length':buf.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
 res.end(req.method==='HEAD'?undefined:buf)
 }catch{res.writeHead(500);res.end()}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
