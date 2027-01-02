import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import defaultPlan from './default-plan.json'
import { capacity,createLibrary,migrateLibrary,dateText,last,minutes,phase,plus,studyDays,today,total,weekday } from './model'
import type { Library,Module,Phase,Semester,Theme,Unit } from './model'
import { newPhase,suggest } from './planner'
import { installUpdate,openStore,save } from './storage'
import { Link,ModulePage } from './Modules'
import { Data } from './Data'
import { UpdateBanner,approvedRelease,release } from './Updates'
import { originalSchedule,sequence } from './sequence'
import { Timer, TimerAction } from './Timer'
import { clock,elapsed,learned,stopTimer } from './time'
import './style.css'

const color=(id:string)=>({
  OOP1:'var(--purple)',CN1:'var(--teal)',An1I:'var(--red)',
  EnglScience:'var(--gold)',Dbs1:'var(--blue)',DMI:'var(--orange)'
}[id]||'var(--accent)')
const clamp=(d:string,s:Semester)=>d<s.start?s.start:d>last(s)?last(s):d
const weekStart=(d:string)=>plus(d,-((weekday(d)+6)%7))


function MoveUnit({u,m,start,move}:{u:Unit,m:Module,start:string,move:(day:string)=>void}){
  const [open,setOpen]=useState(false)
  const [target,setTarget]=useState(plus(u.day,1))
  const end=plus(m.date,-1)
  const valid=target>=start&&target<=end&&target!==u.day
  return <div className="move">
    <button onClick={()=>setOpen(!open)} aria-expanded={open}>Verschieben</button>
    {open&&<div className="row entry">
      <button disabled={u.day>=end} onClick={()=>move(plus(u.day,1))}>Auf den Folgetag · {dateText(plus(u.day,1))}</button>
      <label>Datum <input aria-label="Zieldatum" type="date" min={start} max={end} value={target} onChange={e=>setTarget(e.target.value)}/></label>
      <button className="primary" disabled={!valid} onClick={()=>move(target)}>Übernehmen</button>
      <small>Bis {dateText(end)} · Verschobene Blöcke werden fixiert.</small>
    </div>}
  </div>
}

function CatchUp({units,semester,day,move}:{
  units:Unit[],semester:Semester,day:string,move:(ids:string[],day:string)=>void
}){
  const [selected,setSelected]=useState<string[]>([])
  const [target,setTarget]=useState(day)
  const chosen=units.filter(u=>selected.includes(u.id))
  const deadline=(u:Unit)=>semester.modules.find(m=>m.id===u.module)!.date
  const end=plus((chosen.length?chosen:units).map(deadline).sort()[0],-1)
  const valid=target>=semester.start&&target<=end&&chosen.every(u=>u.day!==target)
  const allSelected=chosen.length===units.length
  const moveSelected=()=>{
    move(chosen.map(u=>u.id),target)
    setSelected([])
  }
  return <details className="notice catchup" open>
    <summary>Nachholen · {units.length} offen</summary>
    <div className="row between entry">
      <button onClick={()=>setSelected(allSelected?[]:units.map(u=>u.id))}>
        {allSelected?'Auswahl aufheben':'Alle auswählen'}
      </button>
      <label>Zieltag <input type="date" aria-label="Zieltag zum Nachholen" value={target}
        min={semester.start} max={end} onChange={e=>setTarget(e.target.value)}/></label>
      <button className="primary" disabled={!chosen.length||!valid} onClick={moveSelected}>
        {chosen.length?chosen.length+' '+(chosen.length===1?'Block':'Blöcke')+' verschieben':'Auswahl verschieben'}
      </button>
      <small>{chosen.length?minutes(total(chosen))+' ausgewählt · ':''}Bis {dateText(end)} · Blöcke werden fixiert.</small>
      {chosen.length>0&&!valid&&<p role="alert">Wähle einen anderen Tag innerhalb der Prüfungsphase vor der ersten betroffenen Prüfung.</p>}
    </div>
    {units.map(u=><label className="row file" key={u.id}>
      <input type="checkbox" checked={selected.includes(u.id)} onChange={e=>setSelected(e.target.checked
        ?[...selected,u.id]:selected.filter(id=>id!==u.id))}/>
      <span><b>{u.module}</b> · {u.title} · {minutes(u.minutes)}
        <small>Geplant für {dateText(u.day)}</small>
      </span>
    </label>)}
  </details>
}

function MoveInfo({text,priority}:{text:string,priority:boolean}){
  const [open,setOpen]=useState(false)
  return <span className="move-info">
    <button className={priority?'priority':'quiet'} aria-label={text} aria-expanded={open}
      onClick={()=>setOpen(!open)} onBlur={()=>setOpen(false)} onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}>
      {priority?'↺':'↔'}
    </button>
    <span className="move-tooltip" role="tooltip">{text}</span>
  </span>
}

function Task({u,m,start,edit,info,priority,now}:{
  u:Unit,m:Module,start:string,edit:(patch:Partial<Unit>)=>void,info?:string,priority:boolean,now:number
}){
  const [expanded,setExpanded]=useState(false)
  const solution=m.papers.find(a=>a.ref===u.ref)?.solution
  const exercise=m.topics.find(t=>t.id===u.topic)?.exercise
  return <article className={'task'+(u.done?' done':'')} style={{borderLeftColor:color(m.id)}}>
    <input type="checkbox" aria-label={u.title+' erledigt'} checked={!!u.done} onChange={e=>edit({done:e.target.checked})}/>
    <div>
      <div className="row"><b className="code" style={{color:color(m.id)}}>{m.id}</b><small>{minutes(u.minutes)}{u.fixed?' · Fixiert':''}</small>
        {info&&<MoveInfo text={info} priority={priority}/>}</div>
      <h3>{u.title}</h3>
      <p>{u.task}</p>
      <div className="row between"><Link m={m} id={u.ref}/>{solution&&<Link m={m} id={solution}/>}
        {exercise&&<Link m={m} id={exercise}/>}<button className="quiet" onClick={()=>setExpanded(!expanded)}>{expanded?'Schliessen':'Ergebnis & Notiz'}</button></div>
      <Timer unit={u} now={now} edit={edit}/>
      <MoveUnit u={u} m={m} start={start} move={day=>edit({day,fixed:true})}/>
      {expanded&&<div className="entry">
        <div className="row">
        <label>Minuten gesamt <input type="number" min="0" step="any" disabled={u.startedAt!==undefined}
          value={u.actual===undefined?'':Number(u.actual.toFixed(2))} placeholder={String(u.minutes)}
          onChange={e=>edit({actual:e.target.value===''?undefined:Math.max(0,+e.target.value)})}/></label>
        <label>Ergebnis % <input type="number" min="0" max="100" value={u.score??''} onChange={e=>edit({score:e.target.value===''?undefined:Math.max(0,Math.min(100,+e.target.value))})}/></label>
        <label><input type="checkbox" checked={!!u.fixed} onChange={e=>edit({fixed:e.target.checked})}/> Fixieren</label></div>
        <textarea placeholder="Fehler, offene Fragen, nächster Schritt" value={u.notes||''} onChange={e=>edit({notes:e.target.value})}/>
      </div>}
    </div>
  </article>
}
function Dashboard({p,change,showModule,day,select,now}:{p:Phase,change:(patch:Partial<Phase>)=>void,showModule:(m:string)=>void,day:string,select:(d:string)=>void,now:number}){
  const s=p.semester

  const [proposal,setProposal]=useState<ReturnType<typeof suggest>|null>(null)
  const [settings,setSettings]=useState(false)
  const [currentDay,setCurrentDay]=useState(today)
  useEffect(()=>{
    const refresh=()=>setCurrentDay(today())
    const timer=setInterval(refresh,30000)
    window.addEventListener('focus',refresh)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[])
  const original=useMemo(()=>originalSchedule(p),[p])
  const {info,priority,sorted}=useMemo(()=>sequence(p,original),[p,original])
  const [moved,setMoved]=useState<string>()
  const week=weekStart(day)
  const days=Array.from({length:7},(_,i)=>plus(week,i))
  const all=studyDays(p)
  const daily=(d:string)=>p.units.filter(u=>u.day===d)
  const tasks=sorted.filter(u=>u.day===day)
    .sort((a,b)=>Number(priority.has(b.id))-Number(priority.has(a.id)))
  const planStart=day<currentDay?day:clamp(currentDay,s)
  const deadline=(u:Unit)=>s.modules.find(m=>m.id===u.module)!.date
  const overdue=day===currentDay?sorted.filter(u=>!u.done&&u.day<day&&deadline(u)>day)
    .sort((a,b)=>deadline(a).localeCompare(deadline(b))):[]
  const moveBlocks=(ids:string[],target:string)=>{
    const selected=new Set(ids)
    const moving=p.units.filter(u=>selected.has(u.id))
    if(!moving.length||target<s.start||moving.some(u=>target>=deadline(u)||u.day===target))return
    setProposal(null)
    setMoved(target)
    change({units:p.units.map(u=>selected.has(u.id)?{...u,day:target,fixed:true,origin:original.get(u.id)}:u)})
  }
  const edit=(id:string,patch:Partial<Unit>)=>{
    if(patch.day)return moveBlocks([id],patch.day)
    setProposal(null)
    setMoved(undefined)
    change({units:p.units.map(u=>{
      if(u.id!==id)return u
      const stopped=patch.done&&u.startedAt!==undefined?stopTimer(u,Date.now()):undefined
      return {...u,...stopped,...patch}
    })})
  }
  const relevant=s.modules.filter(m=>m.date>=day).sort((a,b)=>a.date.localeCompare(b.date))
  const planned=total(tasks)
  const dayCapacity=capacity(p,day)
  const actual=learned(tasks,now)
  const exams=s.modules.filter(m=>m.date===day)
  const dayName=new Date(day+'T12:00:00').toLocaleDateString('de-CH',{weekday:'long',day:'numeric',month:'long'})
  const displayWeek=days.filter(d=>all.includes(d))
  const changed=proposal?.units.filter(u=>p.units.find(v=>v.id===u.id)?.day!==u.day)||[]
  const blocked=proposal?.missing||[]
  const unavailable=proposal?.units.filter(u=>u.day>=planStart&&!u.done&&weekday(u.day)!==6&&weekday(u.day)!==0&&total(proposal.units.filter(v=>v.day===u.day))>capacity(p,u.day))||[]
  return <>
    <div className="heading">
      <div><small>{s.name} · {day.slice(0,4)}</small><h1>{dayName}</h1></div>
      <div className="row"><button onClick={()=>setSettings(!settings)}>Lernzeit</button>
      <button className="primary" onClick={()=>setProposal(suggest(p,planStart))}>Neu planen</button></div>
    </div>
    {moved&&<div className="row notice" role="status">
      <span>Verschoben auf {dateText(moved)}</span>
      {moved!==day&&<button onClick={()=>{select(moved);setMoved(undefined)}}>Zum Zieltag</button>}
    </div>}
    {settings&&<section className="row">
      <label>Mo–Fr <select value={p.hours} onChange={e=>{change({hours:+e.target.value});setProposal(null)}}>{[4,5,6,7,8,9,10].map(h=><option key={h} value={h}>{h} h</option>)}</select></label>
      <label>Am {dateText(day)} <select value={p.days[day]??''} disabled={[0,6].includes(weekday(day))} onChange={e=>{
        const days={...p.days}
        if(e.target.value==='')delete days[day]
        else days[day]=+e.target.value
        change({days})
        setProposal(null)
      }}><option value="">Standard</option>{Array.from({length:11},(_,h)=><option key={h} value={h}>{h} h</option>)}</select></label>
      <small>Änderungen mit «Neu planen» verteilen. Wochenenden kannst du manuell belegen.</small>
    </section>}
    {proposal&&<section className="notice">
      <h2>Vorschlag ab {dateText(planStart)}</h2>
      <p>{changed.length} neue oder verschobene Einheiten · {minutes(total(proposal.units.filter(u=>u.day>=planStart)))} ab diesem Tag.</p>
      {blocked.length>0&&<p>Es fehlen mindestens {minutes(total(blocked))} für {blocked.map(u=>u.module+' '+u.title).join(', ')}. Lernzeit erhöhen oder früher beginnen.</p>}
      <details><summary>Tagesvergleich</summary>
        {all.filter(d=>d>=planStart&&weekday(d)>0&&weekday(d)<6).map(d=><div className="row between file" key={d}><b>{dateText(d)}</b><span>{minutes(total(daily(d)))} → {minutes(total(proposal.units.filter(u=>u.day===d)))}</span></div>)}
        {changed.map(u=><p key={u.id}>{dateText(u.day)} · {u.module} · {u.title}</p>)}
      </details>
      {unavailable.length>0&&<p>Fixierte Einheiten überschreiten die verfügbare Lernzeit am {dateText(unavailable[0].day)}. Fixierung oder Lernzeit anpassen.</p>}
      <div className="row"><button onClick={()=>setProposal(null)}>Verwerfen</button><button disabled={!!blocked.length||!!unavailable.length} className="primary" onClick={()=>{change({units:proposal.units});setProposal(null)}}>Übernehmen</button></div>
    </section>}
    <section className="calendar">
      <div className="row between">
        <button aria-label="Vorige Woche" disabled={week<=s.start} onClick={()=>select(clamp(plus(day,-7),s))}>←</button>
        <b>{dateText(displayWeek[0])} – {dateText(displayWeek.at(-1)!)}</b>
        <button onClick={()=>select(clamp(currentDay,s))}>Heute</button>
        <button aria-label="Nächste Woche" disabled={plus(week,7)>last(s)} onClick={()=>select(clamp(plus(day,7),s))}>→</button>
      </div>
      <div className="days">{days.map(d=>{
        const exam=s.modules.find(m=>m.date===d)
        const list=daily(d)
        return <button key={d} className={d===day?'chosen':''} disabled={!all.includes(d)} onClick={()=>select(d)}>
          <small>{dateText(d).split(',')[0]}</small><strong>{+d.slice(-2)}</strong>
          <span>{exam?.id||(!list.length?weekday(d)===6?'Puffer':'Frei':minutes(total(list)))}</span>
          {list.length>0&&<progress value={total(list.filter(u=>u.done))} max={total(list)}/>}
        </button>
      })}</div>
    </section>
    <div className="layout">
      <div>
        {exams.map(m=><div className="exam" key={m.id}><b>{m.id} · Prüfung</b><p>{m.start}–{m.end} · RJ {m.room}</p></div>)}
        <div className="row between daily"><h2>Dein Tag</h2><small>{tasks.filter(u=>u.done).length}/{tasks.length} erledigt</small></div>
        {tasks.length>0&&<div className="summary">
          <div className="row between"><b>{clock(actual)} gelernt</b><span>{minutes(planned)} geplant</span></div>
          <progress value={total(tasks.filter(u=>u.done))} max={planned}/>
          {weekday(day)!==6&&weekday(day)!==0&&<small>{dayCapacity>=planned?minutes(dayCapacity-planned)+' Puffer':minutes(planned-dayCapacity)+' über Budget · Neu planen'}</small>}
        </div>}
        {overdue.length>0&&<CatchUp key={day} units={overdue} semester={s} day={day} move={moveBlocks}/>}
        {tasks.map(u=><Task key={u.id} u={u} now={now} info={info.get(u.id)} priority={priority.has(u.id)} start={s.start} m={s.modules.find(m=>m.id===u.module)!} edit={patch=>edit(u.id,patch)}/>)}
        {!tasks.length&&<section>{weekday(day)===6?'Samstag ist frei. Bei Rückstand kannst du hier Aufgaben nachholen.':exams.length?'Heute steht nur die Prüfung an.':'Heute ist frei.'}</section>}
      </div>
      <aside>
        <section><h2>Diese Woche</h2>
          <div className="row between"><b>{clock(learned(p.units.filter(u=>days.includes(u.day)),now))}</b><small>von {minutes(total(p.units.filter(u=>days.includes(u.day))))}</small></div>
          <p className="muted">{minutes(days.reduce((sum,d)=>sum+capacity(p,d),0))} verfügbar</p>
          {s.modules.map(m=>{
            const planned=total(p.units.filter(u=>u.module===m.id&&days.includes(u.day)))
            return planned>0&&<div className="row between file" key={m.id}><b style={{color:color(m.id)}}>{m.id}</b>{minutes(planned)}</div>
          })}
        </section>
        <section><h2>Prüfungen</h2>
          {relevant.map(m=><div className="examline" key={m.id}>
            <button className="quiet" onClick={()=>showModule(m.id)}><b style={{color:color(m.id)}}>{m.id}</b></button>
            <button className="quiet" onClick={()=>select(m.date)}>{dateText(m.date)} · {m.start}–{m.end}</button>
            <small>RJ {m.room}</small>
          </div>)}
        </section>
        {s.modules.some(m=>!p.confirmed[m.id])&&<section><h2>Zulassung prüfen</h2>
          {s.modules.filter(m=>!p.confirmed[m.id]).map(m=><button key={m.id} className="link" onClick={()=>showModule(m.id)}>{m.id}{m.id==='CN1'?' · RIPE und Testate':''} ↗</button>)}
        </section>}
      </aside>
    </div>
  </>
}

function App({initial,pending}:{initial:Library,pending?:()=>Promise<void>}){
  const [lib,setLib]=useState(initial)
  const [showUpdate,setShowUpdate]=useState(false)
  const [screen,setScreen]=useState('Lernplan')
  const [selected,select]=useState(today())
  const [error,setError]=useState('')
  const p=lib.phases.find(x=>x.semester.id===lib.active)!
  const m=p.semester.modules.find(x=>x.id===screen)
  const runningPhase=lib.phases.find(x=>x.units.some(u=>u.startedAt!==undefined))
  const running=runningPhase?.units.find(u=>u.startedAt!==undefined)
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    if(!running)return
    const refresh=()=>setNow(Date.now())
    refresh()
    const timer=setInterval(refresh,1000)
    window.addEventListener('focus',refresh)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[running?.startedAt])
  useEffect(()=>{
    const system=window.matchMedia('(prefers-color-scheme: dark)')
    const apply=()=>{
      document.documentElement.dataset.theme=lib.theme==='system'?(system.matches?'dark':'light'):lib.theme
    }
    apply()
    system.addEventListener('change',apply)
    return ()=>system.removeEventListener('change',apply)
  },[lib.theme])
  const update=(next:Library)=>{
    const updated={...next,metadata:{...next.metadata,updatedAt:new Date(Math.max(Date.now(),Date.parse(lib.metadata.updatedAt)+1)).toISOString()}}
    setNow(Date.now())
    setLib(updated)
    save('library',updated,lib.metadata.updatedAt).catch(()=>setError('Speichern fehlgeschlagen. Prüfe andere offene Tabs und exportiere deine Änderungen unter Daten.'))
  }
  const change=(patch:Partial<Phase>)=>{
    const next=patch.units?.find(u=>u.startedAt!==undefined&&(runningPhase!==p||running?.id!==u.id))
    const phases=lib.phases.map(x=>{
      const updated=x===p?{...p,...patch}:x
      if(!next||!running||x!==runningPhase)return updated
      return {...updated,units:updated.units.map(u=>u.id===running.id?{...u,...stopTimer(u,next.startedAt!)}:u)}
    })
    update({...lib,phases})
  }
  function show(next:Library){
    update(next)
    select(today())
    setScreen('Lernplan')
  }
  return <>
    <header><div className="wrap row between">
      <div className="brand"><span>✓</span> Lernplan</div>
      <select aria-label="Prüfungsphase" value={lib.active} onChange={e=>show({...lib,active:e.target.value})}>{lib.phases.map(x=><option key={x.semester.id} value={x.semester.id}>{x.semester.name}</option>)}</select>
      <select aria-label="Farbschema" value={lib.theme} onChange={e=>update({...lib,theme:e.target.value as Theme})}>
        <option value="system">Nord · System</option>
        <option value="light">Nord · Hell</option>
        <option value="dark">Nord · Dunkel</option>
      </select>
      <button className={screen==='Daten'?'active':''} onClick={()=>setScreen('Daten')}>Daten</button>
    </div></header>
    <main className="wrap">
      {running&&runningPhase&&<div className="row active-timer">
        <button className="quiet" onClick={()=>{
          if(runningPhase!==p)update({...lib,active:runningPhase.semester.id})
          select(running.day)
          setScreen('Lernplan')
        }}>{running.module} · {running.title}</button>
        <b>{clock(elapsed(running,now))}</b>
        <TimerAction icon="stop" label="Timer stoppen" onClick={()=>{
          const stopped={...running,...stopTimer(running,Date.now())}
          update({...lib,phases:lib.phases.map(x=>x!==runningPhase?x:{...x,units:x.units.map(u=>u===running?stopped:u)})})
        }}/>
      </div>}
      {pending?showUpdate?<UpdateBanner data={lib} install={pending} defer={()=>setShowUpdate(false)}/>:
        <button onClick={()=>setShowUpdate(true)}>Update verfügbar</button>:<UpdateBanner data={lib}/>}
      <nav>{['Lernplan',...p.semester.modules.map(m=>m.id)].map(id=><button key={id} className={id===screen?'active':''} onClick={()=>setScreen(id)}>{id}</button>)}</nav>
      {error&&<p className="notice">{error}</p>}
      {screen==='Daten'?<Data lib={lib} apply={show}/>:m?<ModulePage key={m.id} m={m} p={p} change={change}/>:!p.semester.modules.length?<section>
        <h1>{p.semester.name}</h1>
        <p>Dein Lernplan ist leer. Importiere ein Modul, eine Prüfungsphase oder eine Sicherung, um zu beginnen.</p>
        <button className="primary" onClick={()=>setScreen('Daten')}>JSON importieren</button>
      </section>:<Dashboard key={lib.active} now={now} p={p} change={change} showModule={setScreen} day={clamp(selected,p.semester)} select={select}/>}
    </main>
    <footer className="wrap row between">
      <a href="https://github.com/Tekknoman/Lernplan-App" target="_blank" rel="noreferrer">Lernplan auf GitHub ↗</a>
      <small title={release}>App-Version {release==='local'?'Lokal':release.slice(0,7)}</small>
    </footer>
  </>
}
const root=createRoot(document.getElementById('root')!)
const pageUrl=new URL(location.href)
if(pageUrl.searchParams.has('refresh')){
  pageUrl.searchParams.delete('refresh')
  history.replaceState(history.state,'',pageUrl)
}
openStore().then(async stored=>{
  let seed:Semester=defaultPlan as Semester
  if(import.meta.env.DEV){
    const local=import.meta.glob<Semester>('./semester.json',{import:'default'})
    seed=await local['./semester.json']?.() ?? seed
  }
  const needsUpdate=stored&&(stored.version===1||stored.metadata.release!==release)
  const start=async()=>{
    let lib=stored?migrateLibrary(stored):createLibrary(seed.id,[newPhase(phase(seed))])
    const saved=lib.phases.find(p=>p.semester.id===seed.id)
    if(saved&&!saved.semester.modules.length&&saved.semester.start===seed.start&&saved.semester.name===seed.name){
      const initial=newPhase(phase(seed))
      lib={...lib,phases:lib.phases.map(p=>p===saved?initial:p)}
    }
    if(stored&&needsUpdate){
      lib={...lib,metadata:{...lib.metadata,release,updatedAt:new Date().toISOString()}}
      await installUpdate(stored,lib)
    }else if(!stored||lib!==stored){
      lib.metadata.release=release
      await save('library',lib)
    }
    sessionStorage.removeItem(approvedRelease)
    root.render(<App initial={lib}/>)
  }
  if(stored&&needsUpdate&&sessionStorage.getItem(approvedRelease)!==release){
    const defer=()=>{
      if(stored.version===1)return
      root.render(<App initial={stored} pending={async()=>{
        sessionStorage.setItem(approvedRelease,release)
        location.reload()
      }}/>)
    }
    root.render(<main className="wrap"><UpdateBanner data={stored} install={start} defer={stored.version===2?defer:undefined}/></main>)
    return
  }
  await start()
}).catch(()=>root.render(<p>Browser-Speicher konnte nicht geöffnet werden. IndexedDB für diese Adresse aktivieren.</p>))
