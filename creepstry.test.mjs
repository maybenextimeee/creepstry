import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {ranked,won,opponents,kda,average,advice} from './public/stats.mjs'
import {demo} from './public/demo.mjs'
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
 const {rows}=demo()
 assert.equal(opponents(rows).reduce((n,[,b])=>n+b.length,0),rows.length*5)
 assert.deepEqual(advice(rows.slice(0,2)),[])
 assert.ok(advice(rows).length)
})
test('OpenID verified once, session and origin-checked logout',async t=>{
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
 assert.match((await get(path)).headers.get('location'),/auth-error/)
 const ok=await get(path,{cookie})
 const sid=ok.headers.get('set-cookie')
 assert.match(sid,/HttpOnly.*SameSite=Lax.*Secure/)
 assert.match((await get(path,{cookie})).headers.get('location'),/auth-error/)
 const headers={cookie:sid.split(';')[0]}
 assert.equal((await (await get('session',headers)).json()).id,'106573901')
 assert.equal((await get('logout',headers,'POST')).status,403)
 await get('logout',{...headers,origin:'https://example.org'},'POST')
 assert.equal((await (await get('session',headers)).json()).id,null)
})
test('server filters upstream results, handles privacy and throttling',async t=>{
 t.mock.method(global,'fetch',async url=>{
 const s=String(url)
 if(s.includes('GetMatchHistory'))return Response.json({result:{status:15}})
 if(s.includes('players/99'))return new Response('',{status:429})
 if(s.includes('/matches?'))return Response.json([{lobby_type:7,game_mode:22},{lobby_type:7,game_mode:23}])
 return Response.json({})
 })
 const data=await (await get('player/42')).json()
 assert.equal(data.access,'private')
 assert.equal(data.rows.length,1)
 assert.equal((await get('player/99')).status,429)
 assert.equal((await real(base+'../server.mjs')).status,404)
})
