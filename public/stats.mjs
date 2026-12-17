export const ranked=m=>[5,6,7].includes(m.lobby_type)&&[1,2,3,4,5,16,22].includes(m.game_mode)
export const won=m=>(m.player_slot<128)===m.radiant_win
export const rate=a=>a.length?100*a.filter(won).length/a.length:null
export function average(a,k){
 const b=a.map(m=>typeof k==='function'?k(m):m[k]).filter(Number.isFinite)
 return b.length?b.reduce((x,y)=>x+y,0)/b.length:null
}
export const kda=m=>[m.kills,m.assists,m.deaths].every(Number.isFinite)?(m.kills+m.assists)/Math.max(1,m.deaths):null
export function group(a,key){
 const groups=new Map()
 for(const m of a){
 const id=typeof key==='function'?key(m):m[key]
 if(!groups.has(id))groups.set(id,[])
 groups.get(id).push(m)
 }
 return [...groups].sort((a,b)=>b[1].length-a[1].length)
}
export function role(m){
 if(m.position)return ['','Carry','Mid','Offlane','Soft support','Hard support'][m.position]
 return ['Unknown','Safe lane','Mid','Off lane','Jungle'][m.lane_role]||'Unknown'
}
export function opponents(a){
 return group(a.flatMap(m=>Object.entries(m.heroes||{}).filter(([slot,p])=>(Number(slot)<128)!==(m.player_slot<128)&&p.hero_id).map(([,p])=>({...m,enemy:p.hero_id}))),'enemy')
}
export function advice(a,{ru=false,t=x=>x,locale='en-US'}={}){
 const notes=[]
 const split=(field,label,action,direction=1)=>{
 const valid=a.filter(m=>Number.isFinite(m[field]))
 const win=valid.filter(won),loss=valid.filter(m=>!won(m))
 const x=average(win,field),y=average(loss,field)
 if(Math.min(win.length,loss.length)>=5&&(x-y)*direction>Math.max(.4,x*.08))
 notes.push([label,ru ? t(action)+' Среднее в победах ('+win.length+') — '+x.toLocaleString(locale,{minimumFractionDigits:1,maximumFractionDigits:1})+', в поражениях ('+loss.length+') — '+y.toLocaleString(locale,{minimumFractionDigits:1,maximumFractionDigits:1})+'.' : action+' In '+win.length+' wins you averaged '+x.toFixed(1)+' vs '+y.toFixed(1)+' in '+loss.length+' losses.'])
 }
 split('deaths','Deaths','Review the minute before your first two deaths. Check enemy visibility and nearby allies.',-1)
 split(missingLH,'Last hits at 10 min','Practise securing the first waves and compare your next five lane phases.')
 split('gold_per_min','Gold per minute','Check for idle time between waves and camps.')
 split('observer_kills','Observers destroyed','Review enemy vision around contested objectives.')
 const recent=a.slice(0,10),prev=a.slice(10,20)
 if(prev.length===10&&a.slice(0,20).every(m=>Number.isFinite(m.gold_per_min))&&average(recent,'gold_per_min')<average(prev,'gold_per_min')*.9)
 notes.push(['Farm trend',ru ? 'За последние 10 матчей средний GPM снизился с '+Math.round(average(prev,'gold_per_min'))+' до '+Math.round(average(recent,'gold_per_min'))+' по сравнению с предыдущими десятью. Сравните маршруты фарма на одной роли.' : 'GPM dropped from '+Math.round(average(prev,'gold_per_min'))+' to '+Math.round(average(recent,'gold_per_min'))+' over two sets of ten games. Compare farming routes on the same role.'])
 return notes
}
const missingLH='lh10'
