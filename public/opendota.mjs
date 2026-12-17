import {ranked} from './stats.mjs'

const compactPlayer=p=>Object.fromEntries(Object.entries(p).filter(([k])=>['hero_id','personaname','player_slot','kills','deaths','assists','gold_per_min','xp_per_min','last_hits','denies','hero_damage','tower_damage','obs_placed','observer_kills','purchase_log','lh_t','lane_role'].includes(k)||/^item_[0-5]$/.test(k)))

export function compactMatch(data){
 return {game_mode:data.game_mode,lobby_type:data.lobby_type,players:data.players?.map(compactPlayer)}
}

const fields='hero_id start_time kills deaths assists gold_per_min xp_per_min last_hits denies hero_damage tower_damage lane_role obs_placed observer_kills heroes lh_t'.split(' ').map(k=>'&project='+k).join('')
export async function profile(id,offset,dota,valve=async()=>undefined,updated=()=>Date.now()){
 const base='players/'+id, steamid=String(BigInt(id)+76561197960265728n)
 const matches=base+'/matches?lobby_type=7&lobby_type=6&lobby_type=5&limit=101&offset='+offset+fields
 const [p,rows,history,summary]=await Promise.all([
 dota(base),dota(matches),
 !offset&&valve('IDOTA2Match_570/GetMatchHistory/v1',{account_id:id,matches_requested:'1'}),
 !offset&&valve('ISteamUser/GetPlayerSummaries/v2',{steamids:steamid})])
 if(!Array.isArray(rows))throw Object.assign(Error('offline'),{status:503})
 const info=summary?.response?.players?.[0]||p.profile||{}
 return {id,steamid,name:info.personaname||'Player '+id,avatar:info.avatarfull,rank:p.rank_tier,leader:p.leaderboard_rank,
 access:history?.result?.status===15?'private':!offset&&!rows.length?(history?.result?.status===1?(history.result.total_results?'unranked':'empty'):'unknown'):null,
 rows:rows.slice(0,100).filter(ranked),more:rows.length>100,time:updated(matches)}
}


export async function publicStats(path){
 const signal=AbortSignal.timeout(15000)
 async function read(resource){
   const response=await fetch('https://api.opendota.com/api/'+resource,{
     credentials:'omit',referrerPolicy:'no-referrer',signal
   })
   if(response.status===429)throw Error('limited')
   if(!response.ok)throw Error(response.status===404?'pending':'offline')
   return response.json()
 }
 const player=/^\/player\/([1-9]\d{0,9})\?offset=(\d{1,6})$/.exec(path)
 if(player)return profile(player[1],Number(player[2]),read)
 const match=/^\/match\/(\d{1,12})$/.exec(path)
 if(!match)throw Error('offline')
 const data=compactMatch(await read('matches/'+match[1]))
 if(!ranked(data)||!data.players?.length)throw Error('pending')
 return {players:data.players}
}
