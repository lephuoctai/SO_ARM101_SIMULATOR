import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.urdf':'application/xml'}
export const server=createServer(async(req,res)=>{
 const file=req.url==='/'?'index.html':req.url.slice(1)
 try{
  if(!/^(index\.html|style\.css|robot\.urdf|(?:app|bus)\.mjs|assets\/[\w-]+\.stl|node_modules\/three\/[\w/.-]+\.js)$/.test(file)||file.includes('..'))throw Error()
  const data=await readFile(new URL(file,import.meta.url))
  res.setHeader('Content-Type',(types[extname(file)]||'application/octet-stream')+'; charset=utf-8')
  res.end(data)
 }catch{res.writeHead(404).end()}
}).listen(Number(process.env.PORT ?? 8040),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))
