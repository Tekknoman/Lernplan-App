export type Topic = {id:string,title:string,task:string,ref:string,exercise?:string}
export type Resource = {id:string,path:string,label:string,role:string,root:string}
export type Paper = {
  name:string,ref:string,solution?:string,minutes:number,group:string,note:string,total:number,
  tasks:{topic:string,points:number,number:string,label?:string}[]
}
export type Module = {
  id:string,name:string,date:string,start:string,end:string,room:string,source:string,
  info:string,diagnosis:string,excluded:string,refs:string[],topics:Topic[],papers:Paper[],resources:Resource[]
}
export type Semester = {id:string,version:1,name:string,start:string,modules:Module[]}
export type Unit = {
  id:string,module:string,topic:string,day:string,minutes:number,title:string,task:string,ref:string,
  done?:boolean,fixed?:boolean,actual?:number,notes?:string,score?:number
  origin?:{day:string,order:number,estimated?:boolean}
  startedAt?:number
}
export type Phase = {
  semester:Semester,units:Unit[],hours:number,days:Record<string,number>,weak:Record<string,number>,
  notes:Record<string,string>,confirmed:Record<string,boolean>
}
export type Theme = 'light'|'dark'|'system'
export type LegacyLibrary = {version:1,active:string,phases:Phase[]}
export type Library = {
  version:2,active:string,phases:Phase[],theme:Theme,
  metadata:{createdAt:string,updatedAt:string,migratedFrom?:number,release?:string}
}

export function createLibrary(active:string,phases:Phase[]):Library{
  const now=new Date().toISOString()
  return {version:2,active,phases,theme:'system',metadata:{createdAt:now,updatedAt:now}}
}

export function migrateLibrary(input:LegacyLibrary|Library):Library{
  if(input.version===1){
    const migrated=createLibrary(input.active,input.phases)
    migrated.metadata.migratedFrom=1
    validateLibrary(migrated)
    return migrated
  }
  validateLibrary(input)
  return input
}
export const plus = (date:string,days:number) => new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10)
export const weekday = (date:string) => new Date(date).getUTCDay()
export const dateText = (day:string) => new Date(day+'T12:00:00').toLocaleDateString('de-CH',{weekday:'short',day:'2-digit',month:'2-digit'})
export const today = () => new Date().toLocaleDateString('sv-SE')
export const minutes = (n:number) => ((n>=60?Math.floor(n/60)+' h ':'')+(n%60?n%60+' min':n?'':'0 min')).trim()
export const total = (units:Unit[])=>units.reduce((sum,u)=>sum+u.minutes,0)
export const last = (s:Semester) => s.modules.map(m=>m.date).sort().at(-1)!
export function capacity(p:Phase,day:string) {
  if (day<p.semester.start || day>last(p.semester)) return 0
  if (weekday(day)===0 || weekday(day)===6) return 0
  if (p.days[day]!==undefined) return p.days[day]*60
  if (p.semester.modules.some(m=>m.date===day)) return 120
  return p.hours*60
}
export function weights(m:Module,group='Vergleichbar') {
  const papers=m.papers.filter(a=>a.group===group)
  return m.topics.map(t=>{
    const values=papers.map(a=>a.tasks.filter(b=>b.topic===t.id).reduce((sum,b)=>sum+b.points,0)/a.total)
    return {...t,share:values.reduce((s,n)=>s+n,0)/(papers.length||1),count:values.filter(Boolean).length,n:papers.length}
  })
}
export const defaultGroup = (m:Module)=>m.papers.find(a=>a.group==='Vergleichbar')?.group || m.papers[0]?.group || 'Vergleichbar'
export const phase = (semester:Semester):Phase=>({semester,hours:7,days:{},units:[],weak:{},notes:{},confirmed:{}})
export const topicKey=(m:string,t:string)=>m+'/'+t
export const studyDays=(p:Phase)=>{
  const days=[]
  for(let d=p.semester.start;d<=last(p.semester);d=plus(d,1)) days.push(d)
  return days
}
export function validateSemester(s:Semester) {
  const check=(condition:unknown)=>{if(!condition)throw Error('Ungültige Modul- oder Prüfungsdaten. Beispiel unter Daten prüfen.')}
  const validDate=(d:string)=>/^\d{4}-\d\d-\d\d$/.test(d)&&plus(d,0)===d
  const validId=(id:string)=>typeof id==='string' && /^[\w-]+$/.test(id) && !['__proto__','constructor','prototype'].includes(id)
  const unique=(items:{id:string}[])=>Array.isArray(items)&&items.every(x=>validId(x.id))&&new Set(items.map(x=>x.id)).size===items.length
  check(s.version===1&&validId(s.id)&&typeof s.name==='string'&&validDate(s.start)&&unique(s.modules))
  for(const m of s.modules){
    check(validDate(m.date)&&m.date>s.start&&Date.parse(m.date)-Date.parse(s.start)<366*86400000)
    check([m.name,m.room,m.info,m.excluded,m.diagnosis,m.source].every(x=>typeof x==='string')&&(!m.source||m.source.startsWith('https://')))
    check([m.start,m.end].every(x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x))&&m.start<m.end)
    check(unique(m.topics)&&m.topics.length&&unique(m.resources))
    const ref=(id:string)=>typeof id==='string'&&(!id||m.resources.some(r=>r.id===id))
    for(const r of m.resources)check([r.root,r.role,r.label,r.path].every(x=>typeof x==='string')&&r.path&&!r.path.split('/').some(x=>!x||x==='..'||x==='.'||x.includes('\\')))
    for(const t of m.topics)check(typeof t.task==='string'&&typeof t.title==='string'&&ref(t.ref)&&ref(t.exercise||''))
    check(Array.isArray(m.refs)&&m.refs.every(ref)&&Array.isArray(m.papers))
    for(const a of m.papers){
      check(ref(a.ref)&&ref(a.solution||"")&&Number.isFinite(a.total)&&a.total>0&&Number.isFinite(a.minutes)&&a.minutes>0&&[a.group,a.name,a.note].every(x=>typeof x==='string'))
      check(Array.isArray(a.tasks)&&a.tasks.every(b=>typeof b.number==='string'&&typeof (b.label||'')==='string'&&Number.isFinite(b.points)&&b.points>=0&&(b.topic==='-'||m.topics.some(t=>t.id===b.topic))))
      check(a.tasks.reduce((sum,b)=>sum+b.points,0)<=a.total)
    }
  }
}
export function validateLibrary(l:Library){
  if(l.version!==2)throw Error('Unbekannte Sicherungsversion. Bitte die App aktualisieren.')
  if(!['system','light','dark'].includes(l.theme)||!l.metadata||
    ![l.metadata.createdAt,l.metadata.updatedAt].every(d=>typeof d==='string'&&Number.isFinite(Date.parse(d))))throw Error('Ungültige Einstellungen oder Zeitstempel.')
  if(!Array.isArray(l.phases)||!l.phases.some(p=>p.semester.id===l.active)||new Set(l.phases.map(p=>p.semester.id)).size!==l.phases.length)throw Error('Ungültige Sicherung')
  let running=false
  for(const p of l.phases){
    validateSemester(p.semester)
    const invalid=()=>{throw Error('Ungültige Fortschrittsdaten')}
    if(!Number.isFinite(p.hours)||p.hours<1||p.hours>12||!Array.isArray(p.units)||new Set(p.units.map(u=>u.id)).size!==p.units.length)invalid()
    for(const [values,kind] of [[p.notes,'string'],[p.weak,'number'],[p.days,'number'],[p.confirmed,'boolean']] as const){
      if(!values||typeof values!=='object'||Array.isArray(values)||Object.values(values).some(x=>typeof x!==kind||typeof x==='number'&&(x<0||x>12)))invalid()
    }
    for(const u of p.units){
      const m=p.semester.modules.find(m=>m.id===u.module)
      if(!m||typeof u.id!=='string'||typeof u.topic!=='string'||typeof u.ref!=='string'||typeof u.title!=='string'||typeof u.task!=='string'||typeof (u.notes??'')!=='string'||!Number.isInteger(u.minutes)||u.minutes<=0||u.minutes>720||u.day<p.semester.start||u.day>=m.date||plus(u.day,0)!==u.day)invalid()
      if(u.origin!==undefined&&(!u.origin||typeof u.origin.day!=='string'||u.origin.day<p.semester.start||
        u.origin.day>=m!.date||plus(u.origin.day,0)!==u.origin.day||!Number.isSafeInteger(u.origin.order)||u.origin.order<0||
        (u.origin.estimated!==undefined&&typeof u.origin.estimated!=='boolean')))invalid()
      if(u.startedAt!==undefined){
        if(running||u.done||!Number.isSafeInteger(u.startedAt)||u.startedAt<0||u.startedAt>8640000000000000)invalid()
        running=true
      }
      if([u.done,u.fixed].some(x=>x!==undefined&&typeof x!=='boolean')||[u.actual,u.score].some(x=>x!==undefined&&(!Number.isFinite(x)||x<0)))invalid()
    }
  }
}
