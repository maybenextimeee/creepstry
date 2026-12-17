import {routePath,currentPage} from './routes.mjs'
import {publicStats} from './opendota.mjs'
import {ru,locale,t,games,toggleLanguage} from './i18n.mjs'
import {average,won,rate,kda,group,opponents,role,advice} from './stats.mjs'
import {medal} from './ranks.mjs'
import heroes from './heroes.json' with {type:'json'}
import items from './items.json' with {type:'json'}
const $=s=>document.querySelector(s), api=$('meta[name=api]').content+'/api'
const esc=x=>String(x??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const cdn='https://cdn.cloudflare.steamstatic.com'
const name=id=>esc(heroes[id]?.[0]||t('Hero')+' '+id)
const portrait=id=>heroes[id]?`<img class="portrait" src="${cdn+heroes[id][1]}" alt="">`:''
const num=(n,d=0)=>Number.isFinite(n)?n.toLocaleString(locale,{minimumFractionDigits:d,maximumFractionDigits:d}):'—'
const date=(m,time=false)=>new Date(m.start_time*1000).toLocaleString(locale,{month:'short',day:'numeric',...(time?{year:'numeric',hour:'2-digit',minute:'2-digit'}:{})})
const lengthOf=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0')
const icons={
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
 moon:'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11',
 settings:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 arrow:'M9 6l6 6-6 6',trend:'M2 18l7-7 4 4 9-10m-7 0h7v7',
 trophy:'M6 4h12v5a6 6 0 0 1-12 0zM6 6H2q0 7 5 6m11-6h4q0 7-5 6M12 15v5m-4 1h8',
 swords:'M3 3l4 1 13 13-3 3L4 7zM14 20l6-6M4 17l5-5m3 3-5 5-3-3m11-8 5-5 1-1-1 4-3 4M4 14l6 6',
 target:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 1v4m0 14v4M1 12h4m14 0h4',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 refresh:'M20 10a8 8 0 1 0-1 7m1-13v6h-6',
 calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18'}
const icon=k=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`
const steam=()=>`<a class="steam" href="${api}/login"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M.2 13.8A12 12 0 1 0 0 11l6 2.5a4 4 0 0 1 2-.4l3-4a5 5 0 1 1 5 5l-4.4 3.2a4 4 0 0 1-7.9-.9zM8 14a3 3 0 1 1-3 3l2.4 1a2 2 0 1 0 1.5-3.5L8 14M13 9a3 3 0 1 0 6 0 3 3 0 0 0-6 0"/></svg>${t('Sign in with Steam')}</a>`
let loginState='checking'
let data={rows:[]},session,days=30,metric='rate',page,sub,filter='',limit=20,offset=0,busy=false,error='',ticket=0
const titles=['Overview','Matches','Analytics','Heroes','Profile']
const messages={unranked:'No ranked games returned yet. Recent matches may still be processing.',offline:'The data source is unavailable. Try again shortly.',limited:'Request limit reached. Wait a minute before retrying.',pending:'Match data is still being processed.',private:'Match history is private. In Dota 2 open Settings → Social → Expose Public Match Data, then check again.',empty:'No matches played yet.',unknown:'No ranked history returned. There may be no qualifying games yet. Check Settings → Social → Expose Public Match Data in Dota 2. New games may take time to appear.',failed:'Could not retrieve this profile.'}
async function request(path,method='GET'){
 const r=await fetch(api+path,{method,credentials:'include',signal:AbortSignal.timeout(18000)})
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('offline')
 const v=await r.json()
 if(r.status===401)signOut('expired')
 if(session && method==='GET' && r.status===429 && v.error==='opendota_limit')return publicStats(path)
 if(!r.ok)throw Error(v.error)
 return v
}
let timeout
function toast(s){$('#toast').textContent=t(s);clearTimeout(timeout);timeout=setTimeout(()=>$('#toast').textContent='',4500)}
function nav(){
 const controls=`<button id="language" title="${ru?'Switch to English':'Переключить на русский'}" aria-label="${ru?'Switch to English':'Переключить на русский'}">${ru?'ENG':'RU'}</button><button title="${t('Switch theme')}" id="theme">${icon(document.documentElement.dataset.theme==='dark'?'sun':'moon')}</button>`
 const brand='<a class="brand" href="/overview"><img src="logo.svg" alt="">Creepstry</a>'
 document.body.classList.toggle('guest',!session)
 if(!session){
   $('header').innerHTML=`<div class="wrap">${brand}<div class="tools">${controls}</div></div>`
   return
 }
 $('header').innerHTML=`<div class="wrap">${brand}<nav>${titles.map(label=>`<a href="/${label.toLowerCase()}" class="${page===label.toLowerCase()||page==='match'&&label==='Matches'?'active':''}">${t(label)}</a>`).join('')}</nav><div class="tools"><a title="${t('Find player')}" aria-label="${t('Find player')}" href="/profile">${icon('search')}</a>${controls}<a class="settings-link" title="${t('Settings')}" aria-label="${t('Settings')}" href="/settings">${icon('settings')}</a><button id="account">${t('My profile')}</button></div></div>`
}
function signOut(state){
 session=null
 data={rows:[]}
 analysisRows=[]
 chartPoints=[]
 loginState=state
 error=''
 offset=0
 $('#toast').textContent=''
 history.replaceState(null,'','/')
 render()
}
function welcome(){
 const status={
   offline:ru?'Не удалось подключиться к серверу. Проверьте соединение и повторите попытку.':'Could not reach the server. Check your connection and try again.',
   expired:ru?'Сессия истекла. Войдите снова.':'Your session expired. Please sign in again.',
   cancelled:t('Steam sign-in was cancelled or failed.')
 }
 const action=loginState==='checking'
   ? `<span role="status">${ru?'Проверяем сессию…':'Checking session…'}</span>`
   : loginState==='offline'?`<button id="reconnect">${t('Check again')}</button>`:steam()
 const features=ru?[
   ['swords','Разбор матчей','Сравнивайте показатели обеих команд.'],
   ['target','Статистика героев','Узнайте, против кого вы чаще побеждаете.'],
   ['trend','Рекомендации','Выберите, что отработать в следующей игре.']
 ]:[
   ['swords','Match breakdowns','Compare both teams side by side.'],
   ['target','Hero stats','See which opponents you beat most often.'],
   ['trend','Personal insights','Find a focus for your next game.']
 ]
 $('main').innerHTML=`<section class="welcome">
   <div class="intro">
   <div class="eyebrow"><span aria-hidden="true"></span>Dota 2</div>
   <h1>${ru?'Твоя игра<br>в деталях':'Your game<br>in detail'}<span>.</span></h1>
   <p>${ru?'Войдите через Steam, чтобы увидеть свои рейтинговые матчи и личную аналитику.':'Sign in through Steam to see your ranked matches and personal analytics.'}</p>
   ${status[loginState]?`<p class="problem" role="alert">${status[loginState]}</p>`:''}
   ${action}
   <small>${ru?'Пароль вводится только на сайте Steam.':'You enter your password only on Steam.'}</small>
   </div>
 </section>
 <div class="features">${features.map(([ic,title,body])=>`<div>${icon(ic)}<div><h2>${title}</h2><p>${body}</p></div></div>`).join('')}</div>`
}
function banner(){
 const rank=medal(data.rank,data.leader)
 return `<section class="banner"><a class="avatar" href="/profile" aria-label="${t('Player profile')}">${data.avatar?.startsWith('https://')?`<img src="${esc(data.avatar)}" alt="">`:''}</a><div><div class="line"><h1>${esc(data.name)}</h1></div>
 <div class="rank"><span class="medal" aria-hidden="true"><img src="${rank.icon}" alt="">${rank.stars?`<img src="${rank.stars}" alt="">`:''}</span>
 ${t(rank.name)} ${rank.division||''} ${rank.place?'#'+num(rank.place):''}<i></i>ID ${esc(data.id)}</div></div>
 <button id="refresh">${icon('refresh')} ${t('Refresh')}</button></section>`
}
const metrics={rate:'Win rate',kda:'KDA ratio',gold_per_min:'GPM',xp_per_min:'XPM',last_hits:'Last hits',deaths:'Deaths',observer_kills:'Observers killed',hero_damage:'Hero damage'}
function series(a,key){
 const b=a.slice().reverse()
 return b.map((m,i)=>({m,v:key==='rate'?rate(b.slice(Math.max(0,i-19),i+1)):key==='kda'?kda(m):m[key]})).filter(p=>Number.isFinite(p.v))
}
let chartPoints=[],analysisRows=[]
function graph(points,mini=false,id='main'){
 if(points.length<2)return mini?'':'<p>' + t('At least two recorded values are needed.') + '</p>'
 const values=points.map(p=>p.v),min=Math.min(...values),max=Math.max(...values)
 const step=mini?(max-min||1)/4:Math.max(1,Math.ceil((max-min)/4/5)*5)
 const low=mini?min:Math.max(0,Math.min(min,Math.max(max-step*4,Math.round((min+max)/2-step*2))))
 const coords=values.map((v,i)=>[1000*i/(values.length-1),184-168*(v-low)/(step*4)])
 const line=coords.map(p=>p.join(',')).join(' ')
 if(!mini)chartPoints=points
 return `<div class="${mini?'spark':'plot'}" ${mini?'':'tabindex="0" role="group" aria-label="'+t("Use arrows to inspect data")+'"'}><svg viewBox="0 0 1000 200" preserveAspectRatio="none"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".21"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
 ${mini?'':[0,1,2,3,4].map(i=>`<path d="M0 ${16+i*42}H1000" stroke="var(--line)" stroke-dasharray="5 6"/>`).join('')}
 <polygon points="0,200 ${line} 1000,200" fill="url(#${id})"/><polyline points="${line}" vector-effect="non-scaling-stroke" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="${mini?1.5:2.2}"/></svg>
 ${mini?'':`${[0,1,2,3,4].map(i=>`<small style="top:${8+i*21}%">${num(low+(4-i)*step)}</small>`).join('')}<div class="ticks">${Array.from({length:Math.min(6,values.length)},(_,i)=>`<span>${date(points[Math.round(i*(values.length-1)/Math.min(5,values.length-1))].m)}</span>`).join('')}</div><output></output><b style="top:${coords.at(-1)[1]/2}%"></b>`}</div>`
}
function cards(a){
 const wins=a.filter(won).length
 const blocks=[
 ['trophy',ru?'Матчи':'Matches',num(a.length),t('Ranked only'),'matches'],
 ['target','Win rate',num(rate(a),1)+'%',`${wins} ${ru?'поб.':'W'} &nbsp; ${a.length-wins} ${ru?'пор.':'L'}`,'rate'],
 ['swords','Avg. KDA',num(average(a,kda),2),['kills','deaths','assists'].map(k=>num(average(a,k),1)).join(' / '),'kda'],
 ['trend','Avg. GPM',num(average(a,'gold_per_min')),num(average(a,'xp_per_min'))+' XPM','gold_per_min']]
 return `<div class="cards">${blocks.map(([ic,label,v,n,k])=>`<section title="${t(({gold_per_min:'Gold and experience per minute',kda:'Mean of (kills + assists) / max(1, deaths)',matches:'Ranked matches',rate:'Ranked victories / matches'})[k])}"><div class="muted">${icon(ic)}${t(label)}</div><strong>${v}</strong><small>${n}</small>${k==='matches'?'':graph(series(a.slice(0,20),k),true,k)}</section>`).join('')}</div>`
}
function chart(a){
 return `<section class="chart"><div class="line"><h2>${ru?'Динамика · '+t(metrics[metric]):metrics[metric]+' history'}</h2><select aria-label="${t('Chart metric')}" id="metric">${Object.entries(metrics).map(([k,label])=>`<option value="${k}" ${k===metric?'selected':''}>${t(label)}</option>`).join('')}</select></div>${metric==='rate'?'<small>' + t('Rolling win rate · up to 20 matches') + '</small>':''}${graph(series(a,metric))}</section>`
}
const more=(to,label='View all')=>`<a class="muted" href="/${to}">${t(label)} ${icon('arrow')}</a>`
const panel=(title,body,link='')=>`<section><div class="line"><h2>${t(title)}</h2>${link}</div>${body}</section>`
function top(a){
 return panel('Top heroes',group(a,'hero_id').slice(0,5).map(([id,b])=>`<a class="hero" href="/heroes/${id}">${portrait(id)}<div><em>${name(id)}</em><small>${games(b.length)}</small></div><div><em>${num(rate(b),1)}%</em><div class="bar"><div style="width:${rate(b)}%"></div></div></div></a>`).join(''),more('heroes'))
}
const table=(heads,rows)=>`<div class="scroll"><table><thead><tr>${heads.split('|').map(h=>`<th>${t(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
const row=(values,href='')=>`<tr ${href?`data-href="${href}"`:''}>${values.map(v=>`<td>${v}</td>`).join('')}</tr>`
const unit=(m,href)=>`<a class="unit" href="${href}">${portrait(m.hero_id)}<div>${name(m.hero_id)}<small>${esc(m.personaname||t(role(m)))}</small></div></a>`
const result=m=>`<span class="${won(m)?'good':'bad'}">${t(won(m)?'Victory':'Defeat')}</span>`
const stats=m=>[['kills','deaths','assists'].map(k=>num(m[k])).join(' / '),num(m.gold_per_min),num(m.xp_per_min),num(m.last_hits)+' / '+num(m.denies),num(m.hero_damage),num(m.tower_damage)]
const columns='K / D / A|GPM|XPM|LH / DN|Hero DMG|Tower DMG'
function matches(a,short){
 const b=short?a.slice(0,5):a.slice(0,limit)
 return panel(short?'Recent matches':'Ranked matches',table('Hero|Result|Duration|'+columns+'|Played',b.map(m=>row([unit(m,'/matches/'+m.match_id),result(m),lengthOf(m.duration),...stats(m),date(m,true)],'/matches/'+m.match_id)))+(!short&&b.length<a.length?'<button id="next">' + t('Show more matches') + '</button>':''),short?more('matches'):'')
}
function summaries(groups,mode='hero'){
 return table((mode==='role'?'Position / lane':'Hero')+'|Games|W / L|Win rate|Avg. KDA|GPM|XPM|Last hits|Deaths|Assists|Hero DMG|Wards placed / killed',groups.map(([id,b])=>{
 const w=b.filter(won).length
 return row([mode==='role'?t(id):mode==='hero'?unit(b[0],'/heroes/'+id):`<div class="unit">${portrait(id)}${name(id)}</div>`,b.length,w+' / '+(b.length-w),num(rate(b),1)+'%',num(average(b,kda),2),...['gold_per_min','xp_per_min','last_hits','deaths','assists','hero_damage'].map(k=>num(average(b,k),1)),num(average(b,'obs_placed'),1)+' / '+num(average(b,'observer_kills'),1)],mode==='hero'?'/heroes/'+id:'')
 }))
}
function analytics(a){
 analysisRows=a
 const notes=advice(a,{ru,t,locale})
 return chart(a)+panel('Personal insights',`${'<button id="analyze">' + t('Check up to 10 replay records') + '</button><p>'+(ru?'Проверено повторов за сеанс':'Replay records checked this session')+' · '+a.filter(m=>m.reviewed).length+' / '+a.length+(ru?'. Данные об обзоре и событиях на линии доступны только в обработанных повторах.':'. Only parsed replays may contain vision and lane timing data.')+'</p>'}<p>${t('Patterns in this selection do not prove causation. Comparisons require at least five wins and five losses.')}</p>${notes.map(([h,body])=>`<article><em>${t(h)}</em><p>${body}</p></article>`).join('')||'<p>' + t('No clear differences yet. Try a larger sample.') + '</p>'}`)+panel('Roles and lanes','<p>' + t('Lane information alone cannot distinguish cores from supports. Missing values are excluded from averages.') + '</p>'+summaries(group(a,role),'role'))
}
function heroPage(a){
 const b=a.filter(m=>String(m.hero_id)===sub)
 if(!sub)return panel('Hero performance',summaries(group(a,'hero_id')))
 const versus=opponents(b)
 return panel(name(sub),b.length?summaries(group(b,'hero_id')):'<p>' + t('No games during this period.') + '</p>',more('heroes','All heroes'))+(b.length?chart(b)+panel('Matchups','<p>' + t('Your results against each opponent. Small samples are unreliable. Averages refer to your own performance.') + '</p>'+(versus.length?summaries(versus,'enemy'):'<p>' + t('Opponent data unavailable.') + '</p>'))+matches(b,false):'')
}
function inventory(p){
 const imgs=Array.from({length:6},(_,i)=>items[p['item_'+i]]).filter(Boolean).map(([label,url])=>`<img width="29" src="${cdn+url}" title="${esc(label)}" alt="${esc(label)}">`).join('')
 return (imgs||'—')+(p.purchase_log?.length?`<details><summary>${t('Purchases')}</summary>${p.purchase_log.map(x=>`<small>${Math.floor(x.time/60)}${ru?' мин':'m'} · ${esc(x.key)}</small>`).join('')}</details>`:'')
}
function enrich(m,players){
 const p=players.find(p=>p.player_slot===m.player_slot)
 if(!p||p.hero_id!==m.hero_id)return
 for(const k of ['obs_placed','observer_kills','lane_role'])if(Number.isFinite(p[k]))m[k]=p[k]
 if(Number.isFinite(p.lh_t?.[10]))m.lh10=p.lh_t[10]
 m.reviewed=true
}
async function details(m,revision){
 try{
 const players=(await request('/match/'+m.match_id)).players
 if(ticket!==revision)return
 enrich(m,players)
 $('#teams').innerHTML=['Radiant','Dire'].map((side,i)=>panel(t(side)+' · '+t((i===0)===m.radiant_win?'Victory':'Defeat'),table('Player|'+columns+'|Wards placed / killed|Items',players.filter(p=>(p.player_slot<128)===(i===0)).map(p=>row([unit(p,'/heroes/'+p.hero_id),...stats(p),num(p.obs_placed)+' / '+num(p.observer_kills),inventory(p)]))))).join('')
 }catch(e){if(ticket===revision)$('#teams').innerHTML=notice(e.message)}
}
const notice=k=>`<section><p>${t(messages[k]||messages.failed)}</p><button id="retry">${t('Check again')}</button></section>`
function profile(){
 return more('settings','Settings')+panel('Player profile',`<p>${'SteamID '+esc(data.steamid)+' · Dota ID '+esc(data.id)}</p><button id="logout">${t('Sign out')}</button>`)+panel('Find a public player',`<form><input aria-label="${t('Player ID')}" placeholder="${t('Dota ID or SteamID64')}" required pattern="[0-9]{1,17}"><button>${t('Search')}</button></form><p>${t('Only publicly available data is displayed.')}</p>`)
}
function render(){
 const revision=++ticket
 ;[page,sub]=currentPage(location.pathname)
 nav()
 if(!session){welcome();return}
 let a=data.rows.filter(m=>!days||m.start_time*1000>Date.now()-days*86400000)
 const periods=`<label>${icon('calendar')}<select id="days" aria-label="${t('Period')}">${[7,30,90,0].map(n=>`<option value="${n}" ${n===days?'selected':''}>${n?(ru?'За '+n+' дней':'Last '+n+' days'):t('All loaded')}</option>`).join('')}</select></label>`
 const head=`<div class="line heading"><h2>${t(page==='overview'?'Performance':titles.find(x=>x.toLowerCase()===page)||'Matches')}</h2><small>${games(a.length,true)}</small>${periods}</div>`
 let html=page==='overview'||page==='profile'?banner():`<div class="context"><a href="/profile">${esc(data.name)}</a><button id="refresh">${t("Refresh")}</button></div>`
 html+=`<small>${ru?'Проверено':'Last checked'} ${data.time?new Date(data.time).toLocaleString(locale):'—'} · ${ru?'Новые матчи могут появляться в OpenDota с задержкой. Лимит загрузки — '+games(offset+100,true)+'.':'OpenDota may delay new matches. Showing up to '+(offset+100)+' recent ranked games.'}</small>`
 if(error||data.access)html+=notice(error||data.access)
 if(page==='profile')html+=profile()
 else if(page==='settings')html+=panel('Settings',`<p>${t('Appearance')}</p><select id="appearance">${['dark','light','system'].map(x=>`<option value="${x}" ${(localStorage.theme||'dark')===x?'selected':''}>${t(x)}</option>`).join('')}</select><p><input id="auto" type="checkbox" ${localStorage.auto==='off'?'':'checked'}> <label for="auto">${t('Refresh live profiles every two minutes')}</label></p><p>${t('Theme and refresh preferences are saved in this browser.')}</p><button id="logout">${t('Sign out')}</button>`)
 else if(page==='match'){
 const m=data.rows.find(m=>String(m.match_id)===sub)
 html+=m?panel((ru?'Матч №':'Match #')+String(m.match_id),`<p>${result(m)} · ${date(m,true)} · ${lengthOf(m.duration)} · ${t('Ranked')}</p>`,more('matches','Matches'))+'<div id="teams"><div class="skeleton"></div></div>':'<a href="/matches">' + t('Match outside loaded history. Return to matches →') + '</a>'
 if(m)queueMicrotask(()=>details(m,revision))
 }else{
 html+=head
 if(a.length){
 if(page==='matches')html+=matches(a,false)
 else if(page==='heroes')html+=heroPage(a)
 else if(page==='analytics'){
 const roles=group(a,role)
 if(!roles.some(([r])=>r===filter))filter=''
 html+=`<select aria-label="${t('Role')}" id="role"><option value="">${t('All roles and lanes')}</option>${roles.map(([r])=>`<option value="${r}" ${r===filter?'selected':''}>${t(r)}</option>`).join('')}</select>`+analytics(filter?a.filter(m=>role(m)===filter):a)
 }else html+=cards(a)+`<div class="grid">${chart(a)}${top(a)}</div>`+matches(a,true)
 }else if(!data.access&&!error)html+=panel('No ranked games','<p>' + t('Try a longer period or load older records.') + '</p>')
 if(data.more)html+='<button id="older">' + t('Load older records') + '</button>'
 }
 $('main').innerHTML=html
 const plot=$('.plot')
 if(plot){
 let index=chartPoints.length-1
 const show=i=>{index=Math.max(0,Math.min(chartPoints.length-1,i));const p=chartPoints[index],o=$('output');o.textContent=date(p.m)+' · '+num(p.v,metric==='kda'||metric==='rate'?1:0);o.style.left=Math.min(85,Math.max(15,index*100/(chartPoints.length-1)))+'%';o.hidden=false}
 plot.onpointermove=e=>show(Math.round((e.clientX-plot.getBoundingClientRect().left)/plot.clientWidth*(chartPoints.length-1)))
 plot.onpointerleave=()=>{$('output').hidden=true}
 plot.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key))show(index+(e.key==='ArrowRight'?1:-1))}
 }
}
async function load(id,older=false,silent=false,restore=false){
 if(!session||busy)return
 busy=true
 const changed=data.id!==id
 if(changed){filter='';data={id,rows:[],name:t('Player')+' '+id};metric='rate';days=30;offset=0}
 if(!silent)$('main').innerHTML='<div class="skeleton"></div>'
 try{
 const start=older?offset+100:0
 const v=await request('/player/'+id+'?offset='+start)
 if(!session)return
 if(!older&&offset&&!changed&&data.rows.length){
 const common=data.rows.findIndex(m=>m.match_id===v.rows.at(-1)?.match_id)
 if(common>=0&&v.more){v.rows.push(...data.rows.slice(common+1));v.more=data.more}
 else offset=0
 }
 const saved=new Map(data.rows.filter(m=>m.reviewed).map(m=>[m.match_id,m]))
 const rows=[...new Map((older?[...data.rows,...v.rows]:v.rows).map(m=>[m.match_id,saved.get(m.match_id)||{...m,lh10:m.lh_t?.[10]}])).values()]
 if(older)offset=start
 data={...(older?{...data,more:v.more}:v),rows}
 error=''
 if(changed){if(!rows.some(m=>m.start_time*1000>Date.now()-30*86400000))days=0;if(!restore)navigate('/overview',false)}
 if(!silent)toast(ru?'Загружено матчей: '+rows.length:'Loaded '+games(rows.length,true))
 }catch(e){error=e.message; if(changed&&!restore)navigate('/profile',false)}
 finally{busy=false;render()}
}
const sys=matchMedia('(prefers-color-scheme: light)')
function theme(v){
 localStorage.theme=v
 document.documentElement.dataset.theme=v==='system'?(sys.matches?'light':'dark'):v
 nav()
}
sys.onchange=()=>{if(localStorage.theme==='system')theme('system')}
document.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.hidden=true},true)
document.onclick=async e=>{
 const link=e.target.closest('a[href]')
 if(link){
   if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||link.target||link.hasAttribute('download'))return
   if(link.origin!==location.origin||!routePath(link.pathname))return
   e.preventDefault()
   navigate(session?link.pathname:'/')
   return
 }
 const id=e.target.closest('button')?.id
 if(id==='reconnect')return start()
 if(id==='language'){
   const query=$('form input')?.value
   toggleLanguage()
   $('#toast').textContent=''
   render()
   if(query&&$('form input'))$('form input').value=query
   $('#language').focus({preventScroll:true})
   return
 }
 if(id==='theme'){theme(document.documentElement.dataset.theme==='dark'?'light':'dark');render()}
 if(id==='analyze'&&!busy){
 busy=true
 const btn=e.target.closest('button')
 btn.disabled=true
 let done=0
 try{
 for(const m of analysisRows.filter(m=>!m.reviewed).slice(0,10)){
 if(page!=='analytics')break
 btn.textContent=(ru?'Проверяем матч ':'Checking match ')+(done+1)+'…'
 const v=await request('/match/'+m.match_id)
 enrich(m,v.players);done++
 }
 toast(done?(ru?'Проверено матчей: '+done:done+' matches checked'):'No more records to check')
 }catch(e){toast(messages[e.message]||messages.failed)}
 finally{busy=false;render()}
 }
 if(id==='account'){if(data.id===session)navigate('/overview');else load(session)}
 if(id==='refresh'||id==='retry'){if(page==='match'&&!error)render();else if(data.id)load(data.id);else location.reload()}
 if(id==='older')load(data.id,true)
 if(id==='next'){limit+=20;render()}
 if(id==='logout'){
   try{await request('/logout','POST')}catch{return toast('Sign out failed. Please retry.')}
   signOut('guest')
 }
 const tr=e.target.closest('tr[data-href]')
 if(tr)navigate(tr.dataset.href)
}
document.onchange=e=>{
 const {id,value,checked}=e.target
 if(!id)return
 if(id==='days')days=+value
 if(id==='metric')metric=value
 if(id==='role')filter=value
 if(id==='appearance')theme(value)
 if(id==='auto')localStorage.auto=checked?'on':'off'
 render()
}
document.onsubmit=e=>{
 e.preventDefault()
 let n=BigInt($('form input').value)
 if(n>76561197960265728n)n-=76561197960265728n
 if(n<=0||n>=4294967295n)return toast('Invalid player ID')
 load(String(n))
}
function navigate(path,redraw=true){
 if(!routePath(path)||path===location.pathname)return
 history.pushState(null,'',path)
 limit=20
 if(redraw)render()
 window.scrollTo(0,0)
}
function normalizeAddress(){
 const path=routePath(location.pathname,location.hash)||routePath(location.pathname)||'/'
 const target=session&&path==='/'?'/overview':path
 if(location.pathname!==target||location.hash||location.search)history.replaceState(null,'',target)
}
window.onpopstate=()=>{normalizeAddress();limit=20;render()}
setInterval(()=>{if(!document.hidden&&data.id&&localStorage.auto!=='off'&&!['profile','settings','match'].includes(page))load(data.id,false,true)},120000)
theme(localStorage.theme||'dark')
async function start(){
 const cancelled=location.hash==='#auth-error'||new URLSearchParams(location.search).get('auth')==='error'
 normalizeAddress()
 render()
 try{
   session=(await request('/session')).id
   normalizeAddress()
   loginState=cancelled?'cancelled':'guest'
 }catch{loginState='offline'}
 if(session)await load(session,false,false,true)
 else render()
}
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
await start()
