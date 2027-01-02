import type {Phase, Unit} from './model'
import {dateText, phase} from './model'
import {newPhase} from './planner'

export function originalSchedule(p:Phase){
  const original=new Map<string,NonNullable<Unit['origin']>>()
  // Older saves only carry the destination. Match the initial schedule by ID and content.
  if(p.units.some(u=>u.fixed&&!u.origin)){
    const initial=newPhase(phase(p.semester)).units
    const savedById=new Map(p.units.map(u=>[u.id,u]))
    for(const [order,u] of initial.entries()){
      const saved=savedById.get(u.id)
      if(saved?.fixed&&!saved.origin&&saved.day!==u.day&&saved.title===u.title&&saved.task===u.task){
        original.set(u.id,{day:u.day,order,estimated:true})
      }
    }
  }
  for(const [order,u] of p.units.entries()){
    if(u.origin)original.set(u.id,u.origin)
    else if(!original.has(u.id))original.set(u.id,{day:u.day,order})
  }
  return original
}

export function sequence(p:Phase,original:ReturnType<typeof originalSchedule>){
  const info=new Map<string,string>()
  const priority=new Set<string>()
  const sorted=[...p.units].sort((a,b)=>{
    const first=original.get(a.id)!
    const second=original.get(b.id)!
    return first.day.localeCompare(second.day)||first.order-second.order
  })
  for(const module of p.semester.modules){
    const blocks=sorted.filter(u=>u.module===module.id)
    for(const [i,u] of blocks.entries()){
      const origin=original.get(u.id)!
      if(origin.day===u.day)continue
      const catchup=origin.day<u.day&&!u.done
      if(catchup)priority.add(u.id)
      const label=catchup?'Nachholen · Priorität':u.done?'Erledigt · Verschoben':'Verschoben'
      const date=new Date(origin.day+'T12:00:00').toLocaleDateString('de-CH',{day:'2-digit',month:'2-digit',year:'numeric'})
      const lines=[label,'Ursprünglich '+date+(origin.estimated?' laut Startplan':''),'Reihenfolge in '+u.module+' · '+(i+1)+' von '+blocks.length]
      const preceding=blocks[i-1]
      const following=blocks[i+1]
      if(preceding)lines.push('Davor · '+preceding.title+' · '+dateText(preceding.day)+(preceding.done?' ✓':' · offen'))
      if(following)lines.push('Danach · '+following.title+' · '+dateText(following.day))
      const prerequisite=u.id.endsWith('/review')?blocks.find(b=>b.id===u.module+'/simulation'):
        u.id.includes('/practice/')?blocks.find(b=>b.id===u.module+'/topic/'+u.topic):undefined
      if(prerequisite&&!prerequisite.done){
        lines.push('Voraussetzung · '+prerequisite.title+' · '+dateText(prerequisite.day))
      }
      info.set(u.id,lines.join('\n'))
    }
  }
  return {info,priority,sorted}
}
