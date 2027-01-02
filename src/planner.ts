import { capacity, defaultGroup, plus, studyDays, topicKey, total, weekday, weights } from './model'
import type { Module, Phase, Unit } from './model'

export function suggest(p:Phase,from=p.semester.start){
  const units=p.units.filter(u=>u.done||u.fixed||u.startedAt!==undefined||weekday(u.day)===6||weekday(u.day)===0||
    p.semester.modules.some(m=>m.id===u.module&&m.date<=from))
  const slots=studyDays(p).filter(day=>day>=from&&weekday(day)>0&&weekday(day)<6)
    .map(day=>({day,free:Math.max(0,Math.round(capacity(p,day)*.85/15)*15-total(units.filter(u=>u.day===day)))}))
  const missing:Unit[]=[]
  const modules=p.semester.modules.filter(m=>m.date>from).sort((a,b)=>a.date.localeCompare(b.date))
  const prior=new Map(p.units.map(u=>[u.id,u]))
  const used=new Set(units.map(u=>u.id))
  function place(u:Unit,slot?:typeof slots[number]){
    if(used.has(u.id))return
    if(!slot){missing.push(u);return}
    units.push({...prior.get(u.id),...u,day:slot.day})
    used.add(u.id)
    slot.free-=u.minutes
  }
  const base=(m:Module,id:string,title:string,task:string,minutes:number,ref:string,topic=''):Unit=>({
    id:m.id+'/'+id,day:'',module:m.id,title,task,minutes,ref,topic
  })
  const available=(m:Module,minutes:number)=>slots.filter(s=>s.day<m.date&&s.free>=minutes)
  const topics=new Map(modules.map(m=>[m.id,weights(m,defaultGroup(m))]))
  for(const m of modules){
    const sample=m.papers.find(a=>a.group===defaultGroup(m))
    const first=sample?.ref||m.refs[0]||''
    const task=m.id==='CN1'?'Zuerst Zulassung prüfen und bei Unklarheit sofort beim Modulteam nachfragen. '+m.diagnosis:m.diagnosis
    const diagnosis=base(m,'diagnosis','Standortbestimmung',task,60,first)
    place(diagnosis,available(m,60).find(s=>units.filter(u=>u.day===s.day&&u.id.endsWith('/diagnosis')).length<3) || available(m,60)[0])
    const check=base(m,'check','Prüfung und Hilfsmittel',m.info+' Zulassung abhaken, Hilfsmittel vorbereiten und offene Fragen notieren.',30,m.refs[0]||'')
    const diagnosticDay=units.find(u=>u.id===diagnosis.id)?.day||from
    place(check,available(m,30).find(s=>s.day>=diagnosticDay)||available(m,30)[0])
  }
  for(const m of modules){
    const sample=m.papers.find(a=>a.group===defaultGroup(m))
    const time=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3))
    const duration=time(m.end)-time(m.start)
    const limit=plus(m.date,m.id==='DMI'?-2:-1)
    const practice=base(m,'simulation','Prüfungssimulation',
      m.id==='CN1'?'Probe mit Zeitzuschlag lösen und mit weiteren Aufgaben zu IPv6, Routing, TCP und DNS ergänzen. Die Kombination ist eine eigene Simulation.':
      'Unter Prüfungsbedingungen bearbeiten. Zeit pro Aufgabe protokollieren, offene Stellen markieren und anschliessend mit der Lösung oder dem Skript vergleichen.',
      Math.ceil(duration/15)*15,sample?.ref||m.refs[0]||'')
    const candidates=available(m,practice.minutes).filter(s=>s.day<=limit)
    const scheduled=units.find(u=>u.id===practice.id)
    const slot=scheduled?undefined:candidates.filter(s=>s.day<limit).at(-1)||candidates.at(-1)
    place(practice,slot)
    const review=base(m,'review','Fehler aus der Simulation', 'Lösung kontrollieren, verlorene Punkte nach Ursache ordnen und die beiden schwierigsten Aufgaben nochmals ohne Vorlage lösen.',60,sample?.ref||'')
    const reviewStart=scheduled?.day||slot?.day||from
    const reviewSlots=available(m,60).filter(s=>s.day>=reviewStart)
    place(review,reviewSlots.find(s=>s.day<=limit)||reviewSlots[0])
    const final=base(m,'final','Letzte Wiederholung','Fehlerliste aus dem Kopf durchgehen. Hilfsmittel und Material bereitlegen. Zwei kurze Aufgaben lösen.',45,m.refs[0]||'')
    place(final,available(m,45).filter(s=>s.day<=limit).at(-1))
  }
  const ordered=modules.flatMap(m=>topics.get(m.id)!.map(t=>({m,t})))
    .sort((a,b)=>a.m.date.localeCompare(b.m.date)||b.t.share-a.t.share)
  for(const {m,t} of ordered){
    const id='topic/'+t.id
    if(used.has(m.id+'/'+id))continue
    const size=t.share>=.15?60:t.share>=.05?45:30
    const unit=base(m,id,t.title,t.task,size,t.ref,t.id)
    const options=available(m,size).filter(s=>s.day<=plus(m.date,m.id==='DMI'?-2:-1))
    const target=plus(m.date,-6)
    const start=plus(p.semester.start,4)
    const before=options.filter(s=>s.day<=target && s.day>=start)
    const first=before.length?before:options
    const slot=first.find(s=>!units.some(u=>u.day===s.day&&u.module===m.id&&u.topic))
      ||first.find(s=>units.filter(u=>u.day===s.day&&u.module===m.id).length<2)
      ||first.at(-1)
    place(unit,slot)
  }
  // Keep recorded work and carry missed practice forward before optional repetitions.
  for(const u of p.units.filter(u=>!used.has(u.id)&&u.id.includes('/practice/')&&(u.day<from||u.notes||u.actual!==undefined||u.score!==undefined))){
    const m=modules.find(m=>m.id===u.module)
    if(m)place(u,available(m,u.minutes)[0])
  }
  for(const slot of slots){
    while(slot.free>=15){
      const eligible=modules.filter(m=>slot.day<m.date)
      if(!eligible.length)break
      const recent=units.filter(u=>u.day>=plus(slot.day,-6)&&u.day<=slot.day)
      const priority=(m:Module)=>{
        const days=(Date.parse(m.date)-Date.parse(slot.day))/86400000
        const time=total(recent.filter(u=>u.module===m.id))
        const diagnosis=units.find(u=>u.id===m.id+'/diagnosis')?.score
        const difficulty=diagnosis===undefined?1:1.5-diagnosis/100
        return difficulty/(Math.max(4,days)**1.6*(90+time))
      }
      const m=eligible.sort((a,b)=>priority(b)-priority(a))[0]
      const history=units.filter(u=>u.module===m.id&&u.day<=slot.day)
      const focus=topics.get(m.id)!
      const need=(id:string,share:number)=>{
        const key=topicKey(m.id,id)
        const previous=history.filter(u=>u.topic===id)
        const last=previous.map(u=>u.day).sort().at(-1)
        const gap=last?Math.min(7,(Date.parse(slot.day)-Date.parse(last))/86400000):7
        return (1+share*7)*(1+(p.weak[key]||0))*(1+gap/7)/(1+previous.length)
      }
      const t=[...focus].sort((a,b)=>need(b.id,b.share)-need(a.id,a.share))[0]
      const count=history.filter(u=>u.topic===t.id).length
      const size=slot.free>=75?75:slot.free>=60?60:slot.free>=45?45:slot.free
      const choices=m.papers.filter(a=>a.group===defaultGroup(m)&&a.tasks.some(b=>b.topic===t.id))
      const sample=choices[Math.floor(count/2)%choices.length]
      const numbers=sample?.tasks.filter(b=>b.topic===t.id).map(b=>b.number).join(', ')
      const task=count%2===1&&sample?'Übe an '+sample.name+', Aufgabe '+numbers+'. Löse ohne Vorlage, korrigiere und notiere die Fehlerursache.':
        'Zuerst aus dem Gedächtnis lösen, dann mit der Quelle abgleichen. '+t.task
      let id='practice/'+t.id+'/'+slot.day+'/'+slot.free
      while(used.has(m.id+'/'+id))id+='_'
      place(base(m,id,(size<30?'Kurztest · ':'Vertiefung · ')+t.title,size<30?'Aus dem Kopf erklären und eine offene Frage notieren. '+t.title:task,size,count%2===1&&sample?sample.ref:t.ref,t.id),slot)
    }
  }
  return {units:units.sort((a,b)=>a.day.localeCompare(b.day)),missing}
}
export function newPhase(p:Phase){
  return {...p,units:suggest(p).units}
}
