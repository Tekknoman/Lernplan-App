import { useEffect, useState } from 'react'
import type { LegacyLibrary, Library } from './model'
import { download } from './storage'

declare const __RELEASE__: string
declare const __PREVIOUS__: string
export const release=__RELEASE__
export const previousRelease=__PREVIOUS__
export const approvedRelease='lernplan-approved-release'

export function UpdateBanner({data,install,defer}:{data:LegacyLibrary|Library,install?:()=>Promise<void>,defer?:()=>void}){
  const [available,setAvailable]=useState<string>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    if(install||import.meta.env.DEV)return
    const check=async()=>{
      try{
        const response=await fetch(new URL('release.json',document.baseURI),{cache:'no-store'})
        if(!response.ok)return
        const next=await response.json()
        setAvailable(typeof next.release==='string'&&next.release!==release?next.release:undefined)
      }catch{
        // The current plan remains usable offline.
      }
    }
    const timer=setInterval(check,5*60*1000)
    window.addEventListener('focus',check)
    void check()
    return ()=>{
      clearInterval(timer)
      window.removeEventListener('focus',check)
    }
  },[install])
  if(!install&&!available)return null
  const previous=install&&data.version===2&&previousRelease&&data.metadata.release===previousRelease
  const legacy=install&&data.version===1&&previousRelease
  async function confirm(){
    setBusy(true)
    try{
      if(install)await install()
      else{
        sessionStorage.setItem(approvedRelease,available!)
        location.reload()
      }
    }catch{
      setError('Update konnte nicht abgeschlossen werden. Bitte die Seite neu laden und erneut versuchen.')
      setBusy(false)
    }
  }
  return <section className="notice" role="status">
    <h2>Update verfügbar</h2>
    <p>Du kannst vor dem Update eine Sicherung herunterladen. Nach deiner Bestätigung passt die App deine Daten automatisch an.</p>
    <div className="row">
      <button disabled={busy} onClick={()=>download('Lernplan-vor-Update-Sicherung.json',data)}>Sicherung vor Update exportieren</button>
      <button disabled={busy} className="primary" onClick={confirm}>{busy?'Update läuft …':'Update installieren'}</button>
      {previous||legacy?<a className="button" href={legacy?'./legacy/':'./previous/'}>Vorherige Version öffnen</a>:
        (!install||defer)&&<button disabled={busy} onClick={defer||(()=>setAvailable(undefined))}>Später</button>}
    </div>
    {(previous||legacy)&&<p>In der vorherigen Version kannst du weiterlernen und später zur Update-Auswahl zurückkehren.</p>}
    {error&&<p>{error}</p>}
  </section>
}
