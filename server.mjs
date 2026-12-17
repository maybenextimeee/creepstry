import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
import {ranked} from './public/stats.mjs'

const {PORT=4173, API_ORIGIN='http://localhost:'+PORT, SITE_URL=API_ORIGIN+'/', STEAM_KEY, OPENDOTA_KEY}=process.env
const origin=new URL(SITE_URL).origin, secure=API_ORIGIN.startsWith('https:')
const steam='https://steamcommunity.com/openid/login', ns='http://specs.openid.net/auth/2.0'
const sessions=new Map(), cache=new Map(), rates=new Map()
const token=()=>randomBytes(32).toString('hex')
const prefix=secure?'__Host-':''
function issue(res,key,user,ttl){
 const id=token()
 if(user) sessions.set(id,{key,user,end:Date.now()+ttl*1000})
 res.appendHeader('Set-Cookie',prefix+key+'='+id+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+ttl+(secure?'; Secure':''))
 return id
}
setInterval(()=>{for(const map of [sessions,cache,rates])for(const [id,v] of map)if(v.end<Date.now())map.delete(id)},60000).unref()
function fail(code,status=400){throw Object.assign(Error(code),{status})}
async function request(url,options={}){
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(12000)})
 if(r.status===429)fail('limited',429)
 if(!r.ok)fail(r.status===404?'pending':'offline',503)
 return r
}
const compactPlayer=p=>Object.fromEntries(Object.entries(p).filter(([k])=>['hero_id','personaname','player_slot','kills','deaths','assists','gold_per_min','xp_per_min','last_hits','denies','hero_damage','tower_damage','obs_placed','observer_kills','purchase_log','lh_t','lane_role'].includes(k)||/^item_[0-5]$/.test(k)))
function dota(path,ttl=60000){
 const old=cache.get(path)
 if(old?.end>Date.now())return old.value
 if(cache.size>=300||[...cache.values()].filter(c=>c.end-c.ttl>Date.now()-60000).length>=50)fail('limited',429)
 const url=new URL('https://api.opendota.com/api/'+path)
 if(OPENDOTA_KEY)url.searchParams.set('api_key',OPENDOTA_KEY)
 const value=request(url).then(r=>r.json()).then(data=>{if(!path.startsWith('matches/'))return data;return {game_mode:data.game_mode,lobby_type:data.lobby_type,players:data.players?.map(compactPlayer)}}).catch(e=>{cache.delete(path);throw e})
 cache.set(path,{value,end:Date.now()+ttl,ttl})
 return value
}
async function valve(path,params){
 if(!STEAM_KEY)return
 try{return await (await request('https://api.steampowered.com/'+path+'/?'+new URLSearchParams({...params,key:STEAM_KEY}))).json()}catch{return}
}
const fields='hero_id start_time kills deaths assists gold_per_min xp_per_min last_hits denies hero_damage tower_damage lane_role obs_placed observer_kills heroes lh_t'.split(' ').map(k=>'&project='+k).join('')
async function profile(id,offset){
 const base='players/'+id, steamid=String(BigInt(id)+76561197960265728n)
 const [p,rows,history,summary]=await Promise.all([
 dota(base),dota(base+'/matches?lobby_type=7&lobby_type=6&lobby_type=5&limit=101&offset='+offset+fields),
 !offset&&valve('IDOTA2Match_570/GetMatchHistory/v1',{account_id:id,matches_requested:'1'}),
 !offset&&valve('ISteamUser/GetPlayerSummaries/v2',{steamids:steamid})])
 if(!Array.isArray(rows))fail('offline',503)
 const info=summary?.response?.players?.[0]||p.profile||{}
 return {id,steamid,name:info.personaname||'Player '+id,avatar:info.avatarfull,rank:p.rank_tier,leader:p.leaderboard_rank,
 access:history?.result?.status===15?'private':!offset&&!rows.length?(history?.result?.status===1?(history.result.total_results?'unranked':'empty'):'unknown'):null,
 rows:rows.slice(0,100).filter(ranked),more:rows.length>100,time:cache.get(base+'/matches?lobby_type=7&lobby_type=6&lobby_type=5&limit=101&offset='+offset+fields)?.end-60000||Date.now()}
}
export const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 if(req.headers.origin===origin){
 res.setHeader('Access-Control-Allow-Origin',origin)
 res.setHeader('Access-Control-Allow-Credentials','true')}
 const json=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v))}
 const redirect=url=>{res.writeHead(302,{Location:String(url)});res.end()}
 try{
 const {pathname:path,searchParams:q}=new URL(req.url,API_ORIGIN)
 if(!path.startsWith('/api/')){
 const file=path==='/'?'index.html':path.slice(1)
 const type={html:'text/html',mjs:'text/javascript',css:'text/css',json:'application/json',png:'image/png',svg:'image/svg+xml'}[file.split('.').pop()]
 if(!type||!/^\w+\.\w+$/.test(file))fail('missing',404)
 const body=await readFile(new URL('./public/'+file,import.meta.url)).catch(()=>fail('missing',404))
 res.setHeader('Content-Type',type);return res.end(body)
 }
 const ip=req.socket.remoteAddress
 let rate=rates.get(ip)
 if(!rate||rate.end<Date.now())rates.set(ip,rate={end:Date.now()+60000,n:0})
 if(++rate.n>180)fail('limited',429)
 const cookie=key=>(req.headers.cookie||'').split(/; */).find(v=>v.startsWith(prefix+key+'='))?.split('=')[1]
 const get=key=>{const s=sessions.get(cookie(key));return s?.key===key&&s.end>Date.now()?s.user:null}
 const callback=state=>API_ORIGIN+'/api/callback?state='+state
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
 !(Math.abs(Date.now()-nonce)<600000)||[...q.keys()].some(k=>q.getAll(k).length!==1))return redirect(SITE_URL+'#auth-error')
 sessions.delete(state)
 q.delete('state');q.set('openid.mode','check_authentication')
 const check=await request(steam,{method:'POST',body:q})
 if(!/^is_valid:true\s*$/m.test(await check.text()))return redirect(SITE_URL+'#auth-error')
 sessions.delete(cookie('sid'))
 issue(res,'sid',String(BigInt(id)-76561197960265728n),86400)
 return redirect(SITE_URL)
 }
 if(path==='/api/logout'){
 if(req.method!=='POST'||req.headers.origin!==origin)fail('forbidden',403)
 sessions.delete(cookie('sid'));issue(res,'sid',null,0);return json({})
 }
 if(path==='/api/session')return json({id:get('sid')})
 if(/^\/api\/player\/[1-9]\d{0,9}$/.test(path)&&/^\d{1,6}$/.test(q.get('offset')||'0'))return json(await profile(path.split('/').pop(),Number(q.get('offset'))))
 if(/^\/api\/match\/\d{1,12}$/.test(path)){
 const m=await dota('matches/'+path.split('/').pop(),300000)
 if(!ranked(m)||!m.players?.length)fail('pending',404)
 return json({players:m.players})
 }
 fail('missing',404)
 }catch(e){if(req.url.startsWith('/api/callback'))return redirect(SITE_URL+'#auth-error')
 res.statusCode=e.status||503;json({error:e.status?e.message:'offline'})}
})
if(!process.env.TEST_MODE)server.listen(Number(PORT),process.env.HOST||'127.0.0.1',()=>console.log(API_ORIGIN))
