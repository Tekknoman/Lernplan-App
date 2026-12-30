import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile, realpath, stat } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const run = promisify(execFile)
const edge = '/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const host = '127.0.0.1'
const port = 4174
const origins = new Set(['https://tekknoman.github.io', 'http://127.0.0.1:5173'])
const root = await realpath(fileURLToPath(new URL('../materialien/', import.meta.url)))
const plan = JSON.parse(await readFile(new URL('./src/default-plan.json', import.meta.url), 'utf8'))
const allowed = new Set(plan.modules.flatMap(m => m.resources)
  .filter(r => r.root === 'Moodle' && /\.pdf$/i.test(r.path))
  .map(r => r.path))

async function openPdf(path) {
  if (!allowed.has(path)) return 403
  const file = await realpath(resolve(root, path))
  if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) return 403
  const {stdout} = await run('wslpath', ['-w', file])
  const windowsPath = stdout.trimEnd()
  if (!windowsPath.startsWith('\\\\wsl.localhost\\') && !windowsPath.startsWith('\\\\wsl$\\')) return 403
  const url = 'file://' + windowsPath.slice(2).split('\\').map(encodeURIComponent).join('/')
  await run(edge, [url], {timeout: 10000})
  return 204
}

const server = createServer(async (req, res) => {
  const origin = req.headers.origin
  if (req.headers.host !== host + ':' + port || !origins.has(origin) || req.url !== '/pdf') {
    res.writeHead(403).end()
    return
  }
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Vary', 'Origin')
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Allow-Private-Network', 'true')
    res.writeHead(204).end()
    return
  }
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') {
    res.writeHead(405).end()
    return
  }
  try {
    let data = ''
    req.setEncoding('utf8')
    for await (const part of req) {
      data += part
      if (data.length > 4096) {
        res.writeHead(413).end()
        return
      }
    }
    const {path} = JSON.parse(data)
    res.writeHead(await openPdf(path)).end()
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 500).end()
  }
})
server.listen(port, host, () => console.log('Edge-PDF-Verbindung läuft auf http://127.0.0.1:4174. Beenden mit Strg+C.'))
