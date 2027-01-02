import {useState} from 'react'
import {phase,migrateLibrary,validateLibrary,validateSemester,today} from './model'
import type {LegacyLibrary,Library,Module,Semester} from './model'
import {suggest} from './planner'
import {assign,download,previousBackup,persistentFolders,selectFiles,edgePdfEnabled} from './storage'

export function Data({lib,apply}:{lib:Library,apply:(lib:Library)=>void}){
  const [preview,setPreview]=useState<{lib:Library,description:string}|null>(null)
  const [status,setStatus]=useState('')
  const [refreshing,setRefreshing]=useState(false)
  const [reloadError,setReloadError]=useState('')
  const [edge,setEdge]=useState(edgePdfEnabled)
  const [folders,setFolders]=useState<Record<string,string>>({})
  const current=lib.phases.find(p=>p.semester.id===lib.active)
  const roots=new Set(['Moodle',...(current?.semester.modules.flatMap(m=>m.resources.map(r=>r.root))||[])])
  function prepare(input: LegacyLibrary|Library|Semester|{version:1,module:Module}){
    if('phases' in input){
      const imported=migrateLibrary(input)
      imported.metadata.release=lib.metadata.release
      setPreview({lib:imported,description:'Sicherung mit '+input.phases.length+' Phasen und '+input.phases.flatMap(p=>p.units).filter(u=>u.done).length+' erledigten Einheiten. Ersetzt alle lokalen Daten.'})
      return
    }
    if('module' in input&&!current)throw Error('Bitte zuerst eine vollständige Prüfungsphase importieren.')
    const s='module' in input?{...current!.semester,version:input.version,modules:[...current!.semester.modules.filter(m=>m.id!==input.module.id),input.module]}:input
    validateSemester(s)
    const old=lib.phases.find(p=>p.semester.id===s.id)
    const existing=old?.semester.modules.map(m=>m.id)||[]
    const removed=existing.filter(id=>!s.modules.some(m=>m.id===id))
    if(removed.length)throw Error('Die Phase enthält weitere Module. Für eine neue Phase eine eigene ID wählen.')
    const units=old?.units||[]
    for(const u of units){
      const m=s.modules.find(m=>m.id===u.module)!
      if(u.day>=m.date||u.day<s.start||u.topic&&!m.topics.some(t=>t.id===u.topic))throw Error('Konflikt mit '+u.title+'. Datum oder Themen-ID prüfen.')
    }
    const base=old?{...old,semester:s}:phase(s)
    const plan=suggest(base)
    if(plan.missing.length)throw Error('Für den Mindestplan fehlen '+plan.missing.reduce((sum,u)=>sum+u.minutes,0)+' Minuten. Startdatum oder Lernzeit anpassen.')
    const updated={...base,units:plan.units}
    const next={...lib,active:s.id,phases:[...lib.phases.filter(p=>p.semester.id!==s.id),updated]}
    validateLibrary(next)
    const names=s.modules.map(m=>m.id+(existing.includes(m.id)?' (vorhanden)':' (neu)')).join(', ')
    setPreview({lib:next,description:s.name+' · '+names+(old?' · Fortschritt bleibt zugeordnet. Offene Einheiten werden neu geplant.':' · Neuer Lernplan')})
  }
  async function reloadFiles(){
    setRefreshing(true)
    try{
      const files=[...document.querySelectorAll<HTMLScriptElement|HTMLLinkElement>('script[type=module][src],link[rel=stylesheet]')]
      await Promise.all(files.map(async file=>{
        const url=file instanceof HTMLScriptElement?file.src:file.href
        const response=await fetch(url,{cache:'reload'})
        if(!response.ok)throw Error()
        await response.arrayBuffer()
      }))
      const url=new URL(location.href)
      url.searchParams.set('refresh',Date.now().toString())
      location.replace(url)
    }catch{
      setReloadError('App-Dateien konnten nicht neu geladen werden. Bitte die Verbindung prüfen.')
      setRefreshing(false)
    }
  }
  const backup=()=>download('Lernplan-Sicherung.json',lib)
  return <>
    <h1>Daten und Ordner</h1>
    <section>
      <h2>Auf ein anderes Gerät wechseln</h2>
      <p>Die Sicherung enthält alle Phasen, Lernzeiten, Häkchen, Notizen und Dateipfade. Die Dateien selbst bleiben in deinen Ordnern.</p>
      <div className="row">{current&&<button className="primary" onClick={backup}>Sicherung exportieren</button>}
      <button onClick={async()=>{
        const previous=await previousBackup()
        if(previous)download('Lernplan-vor-Update-Sicherung.json',previous)
        else setStatus('Keine frühere Sicherung in diesem Browser.')
      }}>Sicherung vor dem Update</button>
      <label className="button">JSON importieren<input type="file" accept=".json" hidden onChange={async e=>{
        const file=e.target.files?.[0]
        e.target.value=''
        if(!file)return
        setPreview(null)
        setStatus('')
        try{prepare(JSON.parse(await file.text()))}catch(error){setStatus(error instanceof Error?error.message:'Ungültige Datei')}
      }}/></label></div>
      {preview&&<div className="notice"><h3>Vorschau</h3><p>{preview.description}</p>
        <div className="row">{current&&<button onClick={backup}>Vorher sichern</button>}<button onClick={()=>setPreview(null)}>Abbrechen</button>
        <button className="primary" onClick={()=>apply(preview.lib)}>Import übernehmen</button></div></div>}
      {status&&<p role="status">{status}</p>}
    </section>
    {current&&<section><h2>Module und Prüfungsphasen</h2>
      <details><summary>Eigene Prüfungsphase erstellen</summary>
        <form className="entry" onSubmit={e=>{
          e.preventDefault()
          const fields=new FormData(e.currentTarget)
          const name=String(fields.get('name')).trim()
          const start=String(fields.get('start'))
          if(!name)return
          const semester:Semester={version:1,id:crypto.randomUUID(),name,start,modules:[]}
          apply({...lib,active:semester.id,phases:[...lib.phases,phase(semester)]})
        }}>
          <div className="row">
            <label>Name <input required name="name" placeholder="FS 2027"/></label>
            <label>Start <input required type="date" name="start" defaultValue={today()}/></label>
            <button className="primary">Phase erstellen</button>
          </div>
          <p>Danach kannst du einzelne Module per JSON hinzufügen.</p>
        </form>
      </details>
      <p>Eine Phase enthält mehrere Module und ein Startdatum. Ein einzelnes Modul wird in die aktuelle Phase geladen. Für ein neues Semester eine neue Phasen-ID wählen.</p>
      <div className="row"><button onClick={()=>download(current!.semester.id+'.json',current!.semester)}>Phase als Vorlage</button>
        <select disabled={!current.semester.modules.length} aria-label="Modul exportieren" value="" onChange={e=>{
          const module=current!.semester.modules.find(m=>m.id===e.target.value)!
          download(module.id+'.json',{version:1,module})
        }}><option value="">Modul als Vorlage …</option>{current!.semester.modules.map(m=><option value={m.id} key={m.id}>{m.name}</option>)}</select>
      </div>
    </section>}
    <section><h2>App-Dateien</h2>
      <p>Die App lädt ihre Dateien frisch vom Server. Dein Lernstand, deine Einstellungen und die Sicherungen bleiben im Browser. {!persistentFolders&&'Die Ordnerauswahl für diesen Tab musst du danach erneut bestätigen.'}</p>
      <button disabled={refreshing} onClick={reloadFiles}>{refreshing?'Lädt …':'App-Dateien neu laden'}</button>
      {reloadError&&<p role="alert">{reloadError}</p>}
    </section>
    <section><h2>Lokale Ordner</h2>
      <label className="row"><input type="checkbox" checked={edge} onChange={e=>{
        localStorage.setItem('edgePdf',e.target.checked?'on':'off')
        setEdge(e.target.checked)
      }}/>Moodle-PDFs als Original in Edge öffnen</label>
      <p>In WSL im Ordner lernplan-app <code>npm run edge-pdf</code> starten. In Edge den lokalen Netzwerkzugriff erlauben. Mit Strg+S in der Originaldatei speichern. Die Verbindung gilt für die PDFs der öffentlichen Kursliste.</p>
      <p>{import.meta.env.DEV?'Moodle verwendet den Ordner materialien neben der App.':'Wähle für Moodle den entpackten Ordner materialien.'} Für eigene Notizen den jeweiligen Ordner zuordnen.</p>
      {!persistentFolders&&<p>Die Ordnerauswahl gilt für diesen Tab bis zum Neuladen. Die Dateien werden nur lokal geöffnet.</p>}
      {[...roots].map(root=><div key={root} className="row between file">
        <b>{root}{folders[root]&&' → '+folders[root]}</b>
        {persistentFolders?<button onClick={async()=>{
          try{
            const name=await assign(root)
            setFolders({...folders,[root]:name})
            setStatus('')
          }catch(e){setStatus(String(e))}
        }}>Ordner wählen</button>:<label className="button">Ordner wählen
          <input type="file" hidden multiple ref={input=>{if(input)input.webkitdirectory=true}} onChange={e=>{
            const files=e.target.files
            if(!files?.length)return
            const name=selectFiles(root,files)
            setFolders({...folders,[root]:name})
            setStatus('')
            e.target.value=''
          }}/>
        </label>}
      </div>)}{status&&<p>{status}</p>}
    </section>
  </>
}
