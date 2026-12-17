import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {ranked,won,opponents,kda,average,advice} from './public/stats.mjs'
import {medal} from './public/ranks.mjs'
import {sections,routePath,currentPage} from './public/routes.mjs'
process.env.TEST_MODE='1'
process.env.API_ORIGIN='https://api.example.org'
process.env.SITE_URL='https://example.org/'
process.env.STEAM_KEY='test'
const {server}=await import('./server.mjs')
const real=global.fetch
let base
before(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 base='http://127.0.0.1:'+server.address().port+'/api/'
})
after(()=>server.close())
test('old bookmarks and clean page paths resolve to the same section',()=>{
 for(const section of sections){
   assert.equal(routePath('/index.html','#'+section),'/'+section)
   assert.equal(routePath('/'+section+'/'),'/'+section)
   assert.deepEqual(currentPage('/'+section),[section,undefined])
 }
 assert.equal(routePath('/index.html','#match/123'),'/matches/123')
 assert.deepEqual(currentPage('/matches/123'),['match','123'])
 assert.deepEqual(currentPage('/heroes/12'),['heroes','12'])
 assert.equal(routePath('/api/login'),null)
 assert.equal(routePath('/matches/invalid'),null)
})
test('direct navigation and reloads serve the app on local routes',async()=>{
 for(const path of [...sections,'overview/','matches/123','heroes/12']){
   const response=await real(base+'../'+path)
   assert.equal(response.status,200)
   assert.match(await response.text(),/import\('\.\/app\.mjs'\)/)
 }
 assert.equal((await real(base+'../unknown')).status,404)
})
const get=(path,headers={},method='GET')=>real(base+path,{redirect:'manual',headers,method})
test('only ranked modes and lobbies pass',()=>{
 for(const id of [5,6,7])assert.ok(ranked({lobby_type:id,game_mode:22}))
 for(const id of [0,1,2,9,12,undefined])assert.ok(!ranked({lobby_type:id,game_mode:22}))
 for(const id of [23,15,19,undefined])assert.ok(!ranked({lobby_type:7,game_mode:id}))
})
test('Dire and Radiant, missing values and zero deaths',()=>{
 assert.ok(won({player_slot:128,radiant_win:false}))
 assert.ok(!won({player_slot:1,radiant_win:false}))
 assert.equal(kda({kills:3,deaths:0,assists:2}),5)
 assert.equal(average([{}, {n:null},{n:0},{n:4}],'n'),2)
 assert.equal(average([],'n'),null)
})
test('matchups count five enemies, small samples generate no advice',()=>{
 const rows=Array.from({length:10},(_,i)=>({
   player_slot:0,radiant_win:i<5,deaths:i<5?2:9,
   heroes:Object.fromEntries([128,129,130,131,132].map(slot=>[slot,{hero_id:slot-127}]))
 }))
 assert.equal(opponents(rows).reduce((n,[,b])=>n+b.length,0),rows.length*5)
 assert.deepEqual(advice(rows.slice(0,2)),[])
 assert.ok(advice(rows).length)
})
test('rank icons and divisions',async ()=>{
 for(let tier=1;tier<=7;tier++)for(let star=1;star<=5;star++){
   const rank=medal(tier*10+star)
   assert.equal(rank.icon,'rank_icon_'+tier+'.png')
   assert.equal(rank.stars,'rank_star_'+star+'.png')
 }
 assert.equal(medal(null).name,'Rank unavailable')
 assert.equal(medal(80).name,'Immortal')
 assert.equal(medal(80,8).icon,'rank_icon_8c.png')
 assert.equal(medal(80,88).icon,'rank_icon_8b.png')
 for(const name of ['rank_icon_0','rank_icon_1','rank_icon_2','rank_icon_3','rank_icon_4','rank_icon_5','rank_icon_6','rank_icon_7','rank_icon_8','rank_icon_8b','rank_icon_8c','rank_star_1','rank_star_2','rank_star_3','rank_star_4','rank_star_5']){
   const response=await real(base+'../'+name+'.png')
   assert.equal(response.headers.get('content-type'),'image/png')
 }
})
test('anonymous visitors get no match or player data',async()=>{
 assert.deepEqual(await (await get('session')).json(),{id:null})
 for(const path of ['player/42','match/123'])assert.equal((await get(path)).status,401)
})
async function signIn(t){
 const start=await get('login')
 const cookie=start.headers.get('set-cookie').split(';')[0]
 const url=new URL(start.headers.get('location'))
 assert.equal(url.origin,'https://steamcommunity.com')
 const callback=new URL(url.searchParams.get('openid.return_to'))
 const q=callback.searchParams
 for(const [k,v] of Object.entries({ns:'http://specs.openid.net/auth/2.0',op_endpoint:'https://steamcommunity.com/openid/login',mode:'id_res',identity:'https://steamcommunity.com/openid/id/76561198066839629',claimed_id:'https://steamcommunity.com/openid/id/76561198066839629',return_to:url.searchParams.get('openid.return_to'),response_nonce:new Date().toISOString().slice(0,19)+'Zabc',signed:'claimed_id,identity,op_endpoint,return_to,response_nonce,assoc_handle',assoc_handle:'handle',sig:'test'}))q.set('openid.'+k,v)
 t.mock.method(global,'fetch',async (u,o)=>{
 assert.equal(u,'https://steamcommunity.com/openid/login')
 assert.equal(o.body.get('openid.mode'),'check_authentication')
 return new Response('is_valid:true\n')
 })
 const path='callback?'+q
 assert.match((await get(path)).headers.get('location'),/auth=error/)
 const ok=await get(path,{cookie})
 const sid=ok.headers.get('set-cookie')
 assert.match(sid,/HttpOnly.*SameSite=Lax.*Secure/)
 assert.match((await get(path,{cookie})).headers.get('location'),/auth=error/)
 t.mock.restoreAll()
 return {cookie:sid.split(';')[0]}
}
test('OpenID verified once, session and origin-checked logout',async t=>{
 const headers=await signIn(t)
 assert.equal((await (await get('session',headers)).json()).id,'106573901')
 assert.equal((await get('logout',headers,'POST')).status,403)
 await get('logout',{...headers,origin:'https://example.org'},'POST')
 assert.equal((await (await get('session',headers)).json()).id,null)
})
test('server filters upstream results, handles privacy and throttling',async t=>{
 const headers=await signIn(t)
 t.mock.method(global,'fetch',async url=>{
 const s=String(url)
 if(s.includes('GetMatchHistory'))return Response.json({result:{status:15}})
 if(s.includes('players/99'))return new Response('',{status:429})
 if(s.includes('/matches?'))return Response.json([{lobby_type:7,game_mode:22},{lobby_type:7,game_mode:23}])
 return Response.json({})
 })
 const data=await (await get('player/42',headers)).json()
 assert.equal(data.access,'private')
 assert.equal(data.rows.length,1)
 const limited=await get('player/99',headers)
 assert.equal(limited.status,429)
 assert.equal((await limited.json()).error,'opendota_limit')
 assert.equal((await real(base+'../server.mjs')).status,404)
})
test('public stats include only ranked games and omit credentials',async t=>{
 const {publicStats}=await import('./public/opendota.mjs')
 const rankedGame={lobby_type:7,game_mode:22,match_id:123}
 t.mock.method(global,'fetch',async (url,options)=>{
   assert.equal(options.credentials,'omit')
   assert.equal(options.referrerPolicy,'no-referrer')
   assert.equal(new URL(url).origin,'https://api.opendota.com')
   assert.ok(!url.includes('api_key'))
   if(url.includes('/matches?')){
     assert.equal(new URL(url).searchParams.get('offset'),'100')
     return Response.json([rankedGame,{...rankedGame,lobby_type:0}])
   }
   if(url.endsWith('/matches/123'))return Response.json({...rankedGame,players:[{hero_id:1,account_id:99}]})
   return Response.json({rank_tier:80})
 })
 const data=await publicStats('/player/42?offset=100')
 assert.equal(data.rank,80)
 assert.deepEqual(data.rows,[rankedGame])
 assert.deepEqual(await publicStats('/match/123'),{players:[{hero_id:1}]})
 await assert.rejects(publicStats('/session'),/offline/)
})
test('public stats stop on a direct rate limit',async t=>{
 const {publicStats}=await import('./public/opendota.mjs')
 const mock=t.mock.method(global,'fetch',async()=>new Response(null,{status:429}))
 await assert.rejects(publicStats('/match/123'),/limited/)
 assert.equal(mock.mock.callCount(),1)
})
test('production endpoints, Steam callback and allowed browser origins',async()=>{
 const {createApi}=await import('./api.mjs')
 const config=JSON.parse(await (await import('node:fs/promises')).readFile('wrangler.jsonc','utf8'))
 const {API_ORIGIN,SITE_URL}=config.vars
 assert.equal('https://'+config.routes[0].pattern,API_ORIGIN)
 const api=createApi(config.vars)
 const call=(path,origin)=>api(new Request(API_ORIGIN+'/api/'+path,{headers:{origin}}))
 for(const origin of [new URL(SITE_URL).origin,'https://www.maybenextime.online']){
   const res=await call('session',origin)
   assert.equal(res.headers.get('access-control-allow-origin'),origin)
   assert.equal(res.headers.get('access-control-allow-credentials'),'true')
 }
 assert.equal((await call('session','https://example.org')).headers.get('access-control-allow-origin'),null)
 const login=await call('login',new URL(SITE_URL).origin)
 const callback=new URL(new URL(login.headers.get('location')).searchParams.get('openid.return_to'))
 assert.equal(callback.origin,API_ORIGIN)
 assert.equal(callback.pathname,'/api/callback')
 assert.match(login.headers.get('set-cookie'),/^__Host-flow=.*HttpOnly.*Secure/)
 assert.equal((await call('callback?openid.mode=cancel','https://steamcommunity.com')).headers.get('location'),SITE_URL+'?auth=error')
})
