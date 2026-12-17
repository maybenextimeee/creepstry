export function demo(){
 let seed=31
 const rand=n=>Math.floor(((seed=seed*16807%2147483647)/2147483647)*n)
 const pool=[8,8,8,8,44,44,44,11,11,1,1,10,6,74,5,2,7]
 let mmr=4820
 const rows=Array.from({length:180},(_,i)=>{
 const hero_id=[8,44,11,1,8][i]||pool[rand(pool.length)]
 const position=({11:2,74:2,5:5,2:3,7:4})[hero_id]||1
 const win=i<5?[true,true,false,true,false][i]:rand(100)<55
 const heroes={0:{hero_id}},used=new Set([hero_id])
 for(const slot of [1,2,3,4,128,129,130,131,132]){
 let h
 do{h=rand(95)+1}while(used.has(h)||h===24)
 heroes[slot]={hero_id:h};used.add(h)
 }
 const delta=win?25:-25
 const row={hero_id,position,heroes,match_id:9000000000-i,player_slot:0,lobby_type:7,game_mode:22,radiant_win:win,start_time:Math.floor(Date.now()/1000)-3600-i*28700,
 duration:1550+rand(1600),kills:rand(14)+(win?5:1),deaths:rand(8)+(win?2:5),assists:rand(19)+2,
 gold_per_min:395+rand(265)+(win?95:0),xp_per_min:480+rand(380),last_hits:120+rand(295),denies:rand(24),hero_damage:11000+rand(39000),tower_damage:rand(9000),obs_placed:rand(9),observer_kills:rand(5),lh10:rand(30)+(win?49:35),mmr,delta}
 mmr-=delta
 return row
 })
 return {name:'Revenant',rank:71,rows,demo:true}
}
export function lineup(m){
 return Object.entries(m.heroes).map(([slot,h],i)=>i?{...h,player_slot:+slot,kills:i+2,deaths:10-i,assists:5+i,last_hits:i*31,denies:i,gold_per_min:300+i*45,xp_per_min:365+i*50,hero_damage:3400*i,tower_damage:i*420,obs_placed:i,observer_kills:i%4,item_0:1,item_1:63}:{...m,item_0:63,item_1:145,item_2:147})
}
