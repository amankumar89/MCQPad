import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import banksHandler from './netlify/functions/banks.js'
import attemptsHandler from './netlify/functions/attempts.js'
import practiceCatalogHandler from './netlify/functions/practice-catalog.js'

const functionHandlers = {
  banks: banksHandler,
  attempts: attemptsHandler,
  'practice-catalog': practiceCatalogHandler,
}

const githubEnvKeys = [
  'GITHUB_TOKEN',
  'GITHUB_OWNER',
  'GITHUB_REPO',
  'GITHUB_BRANCH',
]

function localNetlifyFunctions() {
  return {
    name: 'local-netlify-functions',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = new URL(req.url || '/', 'http://localhost').pathname
        const match = pathname.match(/^\/\.netlify\/functions\/([a-z-]+)\/?$/)
        if (!match) {
          next()
          return
        }

        const handler = functionHandlers[match[1]]
        if (!handler) {
          res.statusCode = 404
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Function not found.' }))
          return
        }

        try {
          const method = req.method || 'GET'
          const init = { method, headers: req.headers }
          if (method !== 'GET' && method !== 'HEAD') {
            const chunks = []
            for await (const chunk of req) chunks.push(chunk)
            init.body = Buffer.concat(chunks)
          }
          const request = new Request(
            new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`),
            init,
          )
          const response = await handler(request)
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (error) {
          server.config.logger.error(`Local Netlify function "${match[1]}" failed`, { error })
          res.statusCode = 500
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Local function request failed.' }))
        }
      })
    },
  }
}

export default defineConfig(({ command, mode }) => {
  if (command === 'serve') {
    const env = loadEnv(mode, process.cwd(), '')
    for (const key of githubEnvKeys) {
      if (process.env[key] === undefined && env[key] !== undefined)
        process.env[key] = env[key]
    }
  }

  return {
    base: '/',
    plugins: [react(), tailwindcss(), localNetlifyFunctions()],
  }
})
