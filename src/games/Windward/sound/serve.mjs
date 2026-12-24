// A few lines of file server for the sound checks, so they need no dev server. It hands
// out this repo's src/ and public/ to this machine only, and any extra folders given.

import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url))
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.mp3': 'audio/mpeg' }

export async function serve(port, extra = []) {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[\\/]+/, '')
    if (path === 'blank') { res.setHeader('content-type', 'text/html'); res.end('<!doctype html><title>sound</title><button>press</button>'); return }
    const places = [...extra, ...(/^src[\\/]/.test(path) ? [ROOT] : []), join(ROOT, 'public')]
    for (const base of path.includes('..') ? [] : places) {
      try {
        const body = await readFile(join(base, path))
        res.setHeader('content-type', TYPES[extname(path)] ?? 'application/octet-stream')
        res.end(body)
        return
      } catch { /* try the next place */ }
    }
    res.statusCode = 404
    res.end()
  })
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', ok) })
  return { url: `http://127.0.0.1:${port}`, close: () => server.close() }
}
