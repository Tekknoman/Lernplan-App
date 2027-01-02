import type { LegacyLibrary, Library, Resource } from './model'
let db:IDBDatabase
export async function openStore(){
  db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('lernplan',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('data')
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
  return get<Library|LegacyLibrary>('library')
}

export async function installUpdate(previous:Library|LegacyLibrary,next:Library){
  const tx=db.transaction('data','readwrite')
  const store=tx.objectStore('data')
  const check=store.get('library')
  check.onsuccess=()=>{
    const current=check.result
    const changed=previous.version===1
      ? JSON.stringify(current)!==JSON.stringify(previous)
      : current?.metadata?.updatedAt!==previous.metadata.updatedAt||current?.metadata?.release!==previous.metadata.release
    if(current?.version!==previous.version||changed){
      tx.abort()
      return
    }
    store.put(current,'before-update')
    store.put(next,'library')
  }
  await completed(tx)
}

export function previousBackup(){
  return get<Library|LegacyLibrary>('before-update')
}

function get<T>(key:string){
  return new Promise<T|undefined>((resolve,reject)=>{
    const r=db.transaction('data').objectStore('data').get(key)
    r.onsuccess=()=>resolve(r.result)
    r.onerror=()=>reject(r.error)
  })
}
export function save(key:string,data:unknown,expectedUpdatedAt?:string){
  const tx=db.transaction('data','readwrite')
  const store=tx.objectStore('data')
  if(key==='library'){
    const read=store.get(key)
    read.onsuccess=()=>{
      const current=read.result
      const next=data as Library
      if(current&&(current.version>next.version||current.metadata?.release!==next.metadata.release||
        (expectedUpdatedAt!==undefined&&current.metadata?.updatedAt!==expectedUpdatedAt))){
        tx.abort()
        return
      }
      store.put(data,key)
    }
  }else store.put(data,key)
  return completed(tx)
}
function completed(tx:IDBTransaction){
  return new Promise<void>((resolve,reject)=>{
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error)
  })
}
const sessionFolders=new Map<string,Map<string,File>>()
export const persistentFolders='showDirectoryPicker' in window

export function selectFiles(root:string,files:FileList){
  const folder=new Map<string,File>()
  for(const file of files){
    const path=file.webkitRelativePath.split('/').slice(1).join('/')
    folder.set(path.normalize('NFC'),file)
  }
  sessionFolders.set(root,folder)
  return files[0].webkitRelativePath.split('/')[0]
}

export async function assign(root:string){
  const picker=(window as Window & {showDirectoryPicker?:()=>Promise<FileSystemDirectoryHandle>}).showDirectoryPicker
  if(!picker)throw Error('Wähle den Ordner über die Dateiauswahl.')
  const folder=await picker.call(window)
  await save('folder:'+root,folder)
  return folder.name
}
export const edgePdfEnabled=()=>localStorage.getItem('edgePdf')==='on'

async function openInEdge(path:string){
  let response:Response
  try{
    response=await fetch('http://127.0.0.1:4174/pdf',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({path}),signal:AbortSignal.timeout(12000)
    })
  }catch{
    throw Error('Edge-Verbindung nicht erreichbar. In WSL im Ordner lernplan-app npm run edge-pdf starten und in Edge den Zugriff auf das lokale Netzwerk erlauben.')
  }
  if(response.status===403)throw Error('Diese PDF ist nicht in der lokalen Kursliste. Öffne sie über die normale Dateiansicht unter Daten.')
  if(!response.ok)throw Error('Originaldatei konnte nicht geöffnet werden. Prüfe den Ordner materialien und die Edge-Installation.')
}

export async function openResource(r:Resource){
  if(edgePdfEnabled()&&r.root==='Moodle'&&/\.pdf$/i.test(r.path)){
    return openInEdge(r.path)
  }
  const tab=window.open('about:blank','_blank')
  if(!tab)throw Error('Bitte Pop-ups für die lokale App erlauben.')
  tab.opener=null
  try{
    const selected=sessionFolders.get(r.root)
    let file=selected?.get(r.path.normalize('NFC'))
    if(selected&&!file)throw Error('Datei fehlt. Wähle unter Daten den Ordner, der '+r.path.split('/')[0]+' enthält.')
    if(!file){
      let folder=await get<FileSystemDirectoryHandle>('folder:'+r.root)
      if(!folder&&r.root==='Moodle'&&import.meta.env.DEV){
        tab.location.href='/material?path='+encodeURIComponent(r.path)
        return
      }
      if(!folder)throw Error('Unter Daten den Ordner '+r.root+' zuordnen.')
      const handle=folder as FileSystemDirectoryHandle & {requestPermission:()=>Promise<string>}
      if(await handle.requestPermission()!=='granted')throw Error('Lesefreigabe fehlt.')
      const parts=r.path.split('/')
      const name=parts.pop()!
      for(const dir of parts)folder=await folder.getDirectoryHandle(dir)
      file=await (await folder.getFileHandle(name)).getFile()
    }
    const html=/\.html?$/i.test(file.name)
    const url=URL.createObjectURL(html?new Blob([file],{type:'text/plain'}):file)
    tab.location.href=url
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  }catch(error){tab.close();throw error}
}
export function download(name:string,data:unknown){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const link=document.createElement('a')
  link.download=name
  link.href=url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
