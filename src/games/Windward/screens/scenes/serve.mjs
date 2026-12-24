// A dev server that does not reload the page when somebody else saves a file, for the walk.
//   node src/games/Windward/screens/scenes/serve.mjs 5411 <folder for Vite's cache>
import process from 'node:process'
import { createServer } from 'vite'

const [, , port = '5411', cacheDir] = process.argv
const server = await createServer({ server: { port: Number(port), strictPort: true, hmr: false }, ...(cacheDir && { cacheDir }) })
await server.listen()
server.printUrls()
