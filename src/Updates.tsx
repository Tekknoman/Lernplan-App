import { useEffect, useState } from 'react'
import type { LegacyLibrary, Library } from './model'
import { download } from './storage'

declare const __RELEASE__: string
export const release=__RELEASE__
export const approvedRelease='lernplan-approved-release'

export function UpdateBanner({data,install}:{data:LegacyLibrary|Library,install?:()=>Promise<void>}){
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
      {!install&&<button onClick={()=>setAvailable(undefined)}>Später</button>}
    </div>
    {error&&<p>{error}</p>}
  </section>
}
