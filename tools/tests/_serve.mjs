// Tiny static server for browser tests (project root). .wasm is served as application/wasm.
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.css': 'text/css', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }

export function serve(port = 4804) {
  const server = http.createServer(async (req, res) => {
    try {
      const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '')
      if (path.includes('..')) { res.writeHead(403); return res.end() }
      const buf = await readFile(join(ROOT, path || 'index.html'))
      res.writeHead(200, { 'content-type': TYPES[extname(path || 'index.html')] || 'application/octet-stream', 'cache-control': 'no-store' })
      res.end(buf)
    } catch { res.writeHead(404); res.end('not found') }
  })
  return new Promise(r => server.listen(port, '127.0.0.1', () => r(server)))
}
