import type { Unit } from './model'

export function elapsed(u:Unit,now:number){
  const recorded=Math.round((u.actual??0)*60000)
  return recorded+(u.startedAt===undefined?0:Math.max(0,now-u.startedAt))
}

export function stopTimer(u:Unit,now:number){
  return {actual:elapsed(u,now)/60000,startedAt:undefined}
}

export function adjustTime(u:Unit,minutes:number,now:number){
  const total=Math.max(0,elapsed(u,now)+minutes*60000)
  return {actual:total/60000,startedAt:u.startedAt===undefined?undefined:now}
}

export function learned(items:Unit[],now:number){
  return items.reduce((sum,u)=>sum+(u.done&&u.actual===undefined&&u.startedAt===undefined
    ?u.minutes*60000:elapsed(u,now)),0)
}

export function clock(duration:number){
  const seconds=Math.floor(duration/1000)
  const pad=(value:number)=>String(value).padStart(2,'0')
  return pad(Math.floor(seconds/3600))+':'+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60)
}
