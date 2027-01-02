import {readFile,writeFile} from 'node:fs/promises'

// The schema 1 build predates the write guard. Reject writes from an old tab
// if the user has already migrated its data in another tab.
if(process.argv[2]==='guard-legacy'){
  const path=process.argv[3]+'/src/storage.ts'
  const original=await readFile(path,'utf8')
  const write="    tx.objectStore('data').put(data,key)"
  if(!original.includes(write))throw Error('Unexpected legacy storage implementation')
  await writeFile(path,original.replace(write,`    const store=tx.objectStore('data')
    if(key==='library'){
      const request=store.get(key)
      request.onsuccess=()=>{
        if(request.result?.version!==1)return tx.abort()
        store.put(data,key)
      }
    }else store.put(data,key)`))
  process.exit(0)
}

for(const name of ['previous','legacy']){
  const directory='dist/'+name
  const release=name==='previous'?JSON.parse(await readFile(directory+'/release.json','utf8')).release:null
  const index=await readFile(directory+'/index.html','utf8')
  const script=index.match(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/)
  if(!script || (name==='previous'&&release!==process.env.PREVIOUS_RELEASE))throw Error('Previous release does not match the build')

  // Load the previous bundle only for a browser still using its data format and release.
  const entry=`
const request=indexedDB.open('lernplan')
request.onsuccess=()=>{
  const db=request.result
  if(!db.objectStoreNames.contains('data'))return location.replace('../')
  const read=db.transaction('data').objectStore('data').get('library')
  read.onsuccess=()=>{
    db.close()
    const compatible=${release?'read.result?.version===2 && read.result.metadata?.release==='+JSON.stringify(release):'read.result?.version===1'}
    if(!compatible)return location.replace('../')
    import(${JSON.stringify(script[1])})
  }
}
`
  await writeFile(directory+'/previous.js',entry)
  await writeFile(directory+'/index.html',index.replace(script[0],'<script type="module" src="./previous.js"></script>')
    .replace('<body>','<body><div class="wrap" style="padding:12px 0"><a href="../">Vorherige Version · Zur Update-Auswahl ↗</a></div>'))
}
