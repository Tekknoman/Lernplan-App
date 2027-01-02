import { defineConfig } from 'vite'
import { createReadStream, realpathSync, statSync } from 'node:fs'
import { resolve, sep, extname } from 'node:path'
import { fileURLToPath } from 'node:url'

const release = process.env.GITHUB_SHA || 'local'
const root = fileURLToPath(new URL('../materialien/', import.meta.url))
const types = {'.pdf':'application/pdf','.png':'image/png','.jpg':'image/jpeg','.mp4':'video/mp4','.html':'text/html; charset=utf-8'}
export default defineConfig({
  base:'./',
  define:{
    __RELEASE__:JSON.stringify(release),
    __PREVIOUS__:JSON.stringify(process.env.PREVIOUS_RELEASE || '')
  },
  server: {host:'127.0.0.1', port:5173, strictPort:true, cors:false, fs:{allow:['.']}},
  plugins: [{
    name:'release',
    apply:'build',
    generateBundle(){
      this.emitFile({type:'asset',fileName:'release.json',source:JSON.stringify({release})})
    }
  }, {
    name:'moodle',
    configureServer(server) {
      server.middlewares.use('/material', (req,res) => {
        try {
          const value = new URL(req.url,'http://localhost').searchParams.get('path')
          if (!value || req.method !== 'GET') throw Error()
          const directory = realpathSync(root)
          const file = realpathSync(resolve(directory,value))
          if (!file.startsWith(directory+sep) || !statSync(file).isFile()) throw Error()
          const type = types[extname(file).toLowerCase()]
          res.setHeader('Content-Type',type || 'application/octet-stream')
          res.setHeader('X-Content-Type-Options','nosniff')
          res.setHeader('Content-Security-Policy',"sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:")
          if (!type) res.setHeader('Content-Disposition','attachment')
          createReadStream(file).on('error',()=>res.destroy()).pipe(res)
        } catch {
          res.statusCode=404
          res.end('Datei fehlt. Unter Daten den lokalen Ordner neu zuordnen.')
        }
      })
    }
  }]
})
