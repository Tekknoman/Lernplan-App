import {useState} from 'react'
import {dateText,defaultGroup,minutes,topicKey,total,weights} from './model'
import type {Module,Phase,Resource} from './model'
import {openResource} from './storage'

export function Link({m,id}:{m:Module,id:string}){
  const r=m.resources.find(item=>item.id===id)
  if(!r)return null
  return <button className="link" title={r.path} onClick={()=>openResource(r).catch(e=>alert(e.message))}>{r.label} ↗</button>
}

export function Materials({m,update}:{m:Module,update:(m:Module)=>void}){
  const [query,setQuery]=useState('')
  const [role,setRole]=useState('')
  const [limit,setLimit]=useState(25)
  const results=m.resources.filter(r=>(!role||r.role===role)&&r.path.normalize('NFC').toLowerCase().includes(query.toLowerCase()))
  function add(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    const path=String(data.get('path')).trim()
    const r:Resource={id:crypto.randomUUID(),path,root:String(data.get('root')).trim(),label:path.split('/').at(-1)!,role:'Eigene Notizen'}
    if(!r.root||path.split('/').some(x=>!x||x==='..'||x==='.'||x.includes('\\')))return alert('Relativen Pfad mit / als Trenner eingeben.')
    update({...m,resources:[r,...m.resources]})
    e.currentTarget.reset()
    setRole(r.role)
    setQuery('')
  }
  return <section>
    <h2>Unterlagen <small>{results.length} Dateien</small></h2>
    <div className="row">
      <input type="search" placeholder="Dateien und Ordner durchsuchen" aria-label="Dateien suchen" value={query} onChange={e=>{setQuery(e.target.value);setLimit(25)}}/>
      <select aria-label="Dateityp" value={role} onChange={e=>{setRole(e.target.value);setLimit(25)}}><option value="">Alle Kategorien</option>{[...new Set(m.resources.map(r=>r.role))].map(r=><option key={r}>{r}</option>)}</select>
    </div>
    <details><summary>Eigene Datei verknüpfen</summary>
      <form className="row" onSubmit={add}>
        <input name="root" placeholder="Ordnerkennung, z. B. Notizen" required/>
        <input name="path" placeholder="Pfad, z. B. Java/Notizen.pdf" required/>
        <button>Hinzufügen</button>
      </form>
      <p>Den Ordner unter Daten freigeben. Der Pfad beginnt innerhalb des ausgewählten Ordners.</p>
    </details>
    {results.slice(0,limit).map(r=><div className="file" key={r.id}><Link m={m} id={r.id}/><small>{r.role} · {r.path}</small></div>)}
    {results.length>limit&&<button onClick={()=>setLimit(limit+50)}>Weitere Dateien</button>}
  </section>
}
export function ModulePage({m,p,change}:{m:Module,p:Phase,change:(patch:Partial<Phase>)=>void}){
  const [group,setGroup]=useState(defaultGroup(m))
  const [tab,setTab]=useState('Themen')
  const [filter,setFilter]=useState('')
  const papers=m.papers.filter(a=>a.group===group)
  const units=p.units.filter(u=>u.module===m.id)
  const topics=weights(m,group)
  const label=(id:string)=>topics.find(t=>t.id===id)?.title||'Sonstiges'
  return <>
    <div className="heading"><div><small>{m.id} · {dateText(m.date)} · {m.start}–{m.end} · {m.room}</small><h1>{m.name}</h1></div>
    <strong>{minutes(total(units.filter(u=>u.done)))} / {minutes(total(units))}</strong></div>
    <section>
      <p>{m.info}</p>
      <label className="row"><input type="checkbox" checked={p.confirmed[m.id]||false} onChange={e=>change({confirmed:{...p.confirmed,[m.id]:e.target.checked}})}/>Zulassung und Hilfsmittel geklärt</label>
      {m.excluded&&<p><b>Abgrenzung</b> · {m.excluded}</p>}
      <div className="row sources">{m.source&&<a href={m.source} target="_blank" rel="noreferrer">OST-Modulbeschreibung ↗</a>}{m.refs.map(id=><Link key={id} m={m} id={id}/>)}</div>
    </section>
    <div className="tabs">{['Themen','Prüfungen','Unterlagen','Notizen'].map(t=><button className={tab===t?'active':''} key={t} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {tab==='Unterlagen'&&<Materials m={m} update={updated=>change({semester:{...p.semester,modules:p.semester.modules.map(x=>x.id===m.id?updated:x)}})}/>}
    {tab==='Notizen'&&<section><h2>Fehler und Lernbeobachtungen</h2>
      <textarea rows={6} placeholder="Was hat geholfen? Was möchtest du erneut üben?" value={p.notes[m.id]||''} onChange={e=>change({notes:{...p.notes,[m.id]:e.target.value}})}/>
      {units.filter(u=>u.notes||u.score!==undefined).map(u=><p key={u.id}><b>{dateText(u.day)} · {u.title}</b> {u.score!==undefined&&u.score+' %'}<br/>{u.notes}</p>)}
    </section>}
    {['Themen','Prüfungen'].includes(tab)&&<section>
      <div className="row between"><h2>{tab==='Themen'?'Punkteanteile nach Thema':'Aufgaben und Punkte'} <small>{papers.length} von {m.papers.length}</small></h2>
      <select value={group} aria-label="Prüfungsformat" onChange={e=>setGroup(e.target.value)}>{[...new Set(m.papers.map(a=>a.group))].map(g=><option key={g}>{g}</option>)}</select></div>
      <p className="muted">Durchschnitt der Anteile pro Prüfung. Gemischte Aufgaben sind nach Teilpunkten aufgeteilt, soweit ausgewiesen. Sonst zählt das Hauptthema. 0 % bedeutet, dass in dieser Auswahl kein eigener Aufgabenblock erfasst ist.</p>
      {papers.some(a=>a.tasks.reduce((n,b)=>n+b.points,0)<a.total)&&<p className="notice">Die ausgewiesenen Punkte ergeben weniger als die Gesamtpunktzahl. Die Differenz bleibt offen.</p>}
      {tab==='Themen'&&<>
        <select aria-label="Themen filtern" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Alle Themen</option><option value="weak">Schwächen</option><option value="open">Noch offen</option></select>
        {topics.sort((a,b)=>b.share-a.share).map(t=>{
          const key=topicKey(m.id,t.id)
          const practice=units.filter(u=>u.topic===t.id)
          const done=practice.filter(u=>u.done).length
          if(filter==='weak'&&!p.weak[key]||filter==='open'&&done===practice.length&&done>0)return null
          return <article key={t.id} className="topic">
            <div className="row between"><b>{t.title}</b><strong>{t.n?(100*t.share).toFixed(1)+' %':'–'}</strong></div>
            <progress max={1} value={t.share}/>
            <div className="row between"><small>{t.count}/{t.n} Prüfungen · {done}/{practice.length} Einheiten</small>
            <select aria-label={'Lernbedarf '+t.title} value={p.weak[key]||0} onChange={e=>change({weak:{...p.weak,[key]:Number(e.target.value)}})}><option value="0">Normal</option><option value="1">Unsicher</option><option value="2">Schwach</option></select></div>
            <p>{t.task}</p><div className="row"><Link m={m} id={t.ref}/>{t.exercise&&<Link m={m} id={t.exercise}/>}</div>
          </article>
        })}
      </>}
      {tab==='Prüfungen'&&papers.map(a=><details key={a.ref+a.name}>
        <summary>{a.name} · {a.minutes} min · {a.total} Punkte</summary>
        <p>{a.note}</p><div className="row"><Link m={m} id={a.ref}/>{a.solution&&<Link m={m} id={a.solution}/>}</div>
        {a.tasks.map((b,i)=><div className="row between file" key={i}><span>{b.number}. {b.label||label(b.topic)}</span><b>{b.points} P.</b></div>)}
      </details>)}
    </section>}
  </>
}
