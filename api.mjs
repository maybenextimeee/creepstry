import {profile,compactMatch} from './public/opendota.mjs'
import {ranked} from './public/stats.mjs'

export function createApi({API_ORIGIN,SITE_URL,STEAM_KEY,OPENDOTA_KEY},sessions=new Map()){
const origin=new URL(SITE_URL).origin, secure=API_ORIGIN.startsWith('https:')
const steam='https://steamcommunity.com/openid/login', ns='http://specs.openid.net/auth/2.0'
const cache=new Map(), rates=new Map()
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
const prefix=secure?'__Host-':''
function issue(res,key,user,ttl){
 const id=token()
 if(user) sessions.set(id,{key,user,end:Date.now()+ttl*1000})
 res.append('Set-Cookie',prefix+key+'='+id+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+ttl+(secure?'; Secure':''))
 return id
}
function fail(code,status=400){throw Object.assign(Error(code),{status})}
async function request(url,options={}){
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(12000)})
 if(r.status===429)fail(url instanceof URL && url.hostname==='api.opendota.com'?'opendota_limit':'limited',429)
 if(!r.ok)fail(r.status===404?'pending':'offline',503)
 return r
}
async function dota(path,ttl=60000){
 const old=cache.get(path)
 if(old?.end>Date.now())return old.value
 if(cache.size>=300||[...cache.values()].filter(c=>c.end-c.ttl>Date.now()-60000).length>=50)fail('limited',429)
 const url=new URL('https://api.opendota.com/api/'+path)
 if(OPENDOTA_KEY)url.searchParams.set('api_key',OPENDOTA_KEY)
 const value=await request(url).then(r=>r.json()).then(data=>{if(!path.startsWith('matches/'))return data;return compactMatch(data)}).catch(e=>{cache.delete(path);throw e})
 cache.set(path,{value,end:Date.now()+ttl,ttl})
 return value
}
async function valve(path,params){
 if(!STEAM_KEY)return
 try{return await (await request('https://api.steampowered.com/'+path+'/?'+new URLSearchParams({...params,key:STEAM_KEY}))).json()}catch{return}
}
return async function handle(req,client='local'){
 const {pathname:path,searchParams:q}=new URL(req.url)
 const res=new Headers({
   'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
   'Referrer-Policy':'no-referrer','Vary':'Origin'
 })
 const caller=req.headers.get('Origin')
 const allowed=caller===origin || (origin==='https://maybenextime.online' && caller==='https://www.maybenextime.online')
 if(allowed){
   res.set('Access-Control-Allow-Origin',caller)
   res.set('Access-Control-Allow-Credentials','true')
 }
 const json=(v,status=200)=>{
   res.set('Content-Type','application/json')
   return new Response(JSON.stringify(v),{headers:res,status})
 }
 const redirect=url=>{
   res.set('Location',String(url))
   return new Response(null,{status:302,headers:res})
 }
 try{
 if(req.method!=='GET' && !(path==='/api/logout' && req.method==='POST'))fail('method',405)
 for(const map of [cache,rates])for(const [id,v] of map)if(v.end<=Date.now())map.delete(id)
 if(sessions instanceof Map)for(const [id,v] of sessions)if(v.end<=Date.now())sessions.delete(id)
 const ip=client
 let rate=rates.get(ip)
 if(!rate||rate.end<Date.now())rates.set(ip,rate={end:Date.now()+60000,n:0})
 if(++rate.n>180)fail('limited',429)
 const cookie=key=>(req.headers.get('Cookie')||'').split(/; */).find(v=>v.startsWith(prefix+key+'='))?.split('=')[1]
 const get=key=>{const id=cookie(key);const s=id&&sessions.get(id);return s?.key===key&&s.end>Date.now()?s.user:null}
 const callback=state=>API_ORIGIN+'/api/callback?state='+state
 if(path==='/api/health')return json({service:'creepstry',ok:true})
 if(path==='/api/login'){
 const state=issue(res,'flow',true,600)
 const ident=ns+'/identifier_select'
 return redirect(steam+'?'+new URLSearchParams({'openid.ns':ns,'openid.mode':'checkid_setup','openid.identity':ident,'openid.claimed_id':ident,'openid.realm':API_ORIGIN+'/','openid.return_to':callback(state)}))
 }
 if(path==='/api/callback'){
 const state=q.get('state'), val=k=>q.get('openid.'+k)
 const id=/^https:\/\/steamcommunity\.com\/openid\/id\/(7656119\d{10})$/.exec(val('claimed_id'))?.[1]
 const signed=val('signed')?.split(',')||[]
 const nonce=Date.parse(val('response_nonce')?.slice(0,20))
 if(!get('flow')||state!==cookie('flow')||!id||val('identity')!==val('claimed_id')||val('mode')!=='id_res'||val('ns')!==ns||val('op_endpoint')!==steam||val('return_to')!==callback(state)||
 !['claimed_id','identity','op_endpoint','return_to','response_nonce','assoc_handle'].every(k=>signed.includes(k))||
 !(Math.abs(Date.now()-nonce)<600000)||[...q.keys()].some(k=>q.getAll(k).length!==1))return redirect(SITE_URL+'?auth=error')
 sessions.delete(state)
 q.delete('state');q.set('openid.mode','check_authentication')
 const check=await request(steam,{method:'POST',body:q})
 if(!/^is_valid:true\s*$/m.test(await check.text()))return redirect(SITE_URL+'?auth=error')
 if(cookie('sid'))sessions.delete(cookie('sid'))
 issue(res,'sid',String(BigInt(id)-76561197960265728n),86400)
 return redirect(SITE_URL)
 }
 if(path==='/api/logout'){
 if(req.method!=='POST'||!allowed)fail('forbidden',403)
 if(cookie('sid'))sessions.delete(cookie('sid'));issue(res,'sid',null,0);return json({})
 }
 if(path==='/api/session')return json({id:get('sid')})
 if(!get('sid'))fail('unauthorized',401)
 if(/^\/api\/player\/[1-9]\d{0,9}$/.test(path)&&/^\d{1,6}$/.test(q.get('offset')||'0'))return json(await profile(path.split('/').pop(),Number(q.get('offset')),dota,valve,key=>cache.get(key)?.end-60000||Date.now()))
 if(/^\/api\/match\/\d{1,12}$/.test(path)){
 const m=await dota('matches/'+path.split('/').pop(),300000)
 if(!ranked(m)||!m.players?.length)fail('pending',404)
 return json({players:m.players})
 }
 fail('missing',404)
 }catch(e){if(path==='/api/callback')return redirect(SITE_URL+'?auth=error')
 return json({error:e.status?e.message:'offline'},e.status||503)}
}
}
