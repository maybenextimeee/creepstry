import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {createApi} from './api.mjs'
import {routePath} from './public/routes.mjs'

const {PORT=4173, API_ORIGIN='http://localhost:'+PORT, SITE_URL=API_ORIGIN+'/', STEAM_KEY, OPENDOTA_KEY}=process.env
const api=createApi({API_ORIGIN,SITE_URL,STEAM_KEY,OPENDOTA_KEY})
export const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 try{
 const url=new URL(req.url, API_ORIGIN)
 const path=url.pathname
 if(path.startsWith('/api/')){
   const response=await api(new Request(url,{method:req.method,headers:req.headers}),req.socket.remoteAddress)
   for(const [key,value] of response.headers)if(key!=='set-cookie')res.setHeader(key,value)
   for(const value of response.headers.getSetCookie())res.appendHeader('Set-Cookie',value)
   res.writeHead(response.status)
   return res.end(Buffer.from(await response.arrayBuffer()))
 }
 const file=routePath(path)?'index.html':path.slice(1)
 const type={html:'text/html',mjs:'text/javascript',css:'text/css',json:'application/json',png:'image/png',svg:'image/svg+xml'}[file.split('.').pop()]
 if(!type||!/^\w+\.\w+$/.test(file))return res.writeHead(404).end()
 const body=await readFile(new URL('./public/'+file,import.meta.url))
 res.setHeader('Content-Type',type);return res.end(body)
 }catch(e){res.writeHead(e.code==='ENOENT'?404:500).end()}
})
if(!process.env.TEST_MODE){
 if(process.env.LOCAL_PREVIEW!=='1')server.once('error',async error=>{
   if(error.code!=='EADDRINUSE'||API_ORIGIN!=='http://localhost:4173')throw error
   const page=await fetch(API_ORIGIN,{redirect:'error',signal:AbortSignal.timeout(3000)}).catch(()=>null)
   if(!page?.ok||!(await page.text()).includes('<title>Creepstry ·'))throw error
   console.log('Creepstry уже запущен — '+API_ORIGIN)
 })
 server.listen(Number(PORT),process.env.HOST||'127.0.0.1',()=>console.log(API_ORIGIN))
}
