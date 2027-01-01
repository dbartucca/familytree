import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { photoPersonIds } from './src/mosaic.js'

function photoManifest() {
  const id = 'virtual:family-photos'
  const resolved = '\0' + id
  return {
    name: 'family-photos',
    resolveId(source) { if (source === id) return resolved },
    load(source) {
      if (source !== resolved) return
      const directories = ['photos', 'data/photos']
      const files = directories.flatMap((dir) => {
        try {
          return readdirSync(resolve('public', dir), { withFileTypes: true })
            .filter((entry) => entry.isFile() && photoPersonIds(entry.name).length)
            .map((entry) => ({ ids: photoPersonIds(entry.name), path: `${dir}/${entry.name}` }))
        } catch (error) {
          if (error.code === 'ENOENT') return []
          throw error
        }
      })
      return `export default ${JSON.stringify(files)}`
    },
  }
}

// pdf.js fetches these by file name at runtime (scanned-image decoders and fallback fonts).
function pdfAssets() {
  const prefix = 'pdfjs/'
  const source = (path) => resolve('node_modules/pdfjs-dist', path)
  const list = () => ['wasm', 'standard_fonts'].flatMap((dir) => (
    readdirSync(source(dir)).map((name) => `${dir}/${name}`)
  ))
  return {
    name: 'pdf-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url.split('?')[0].split(prefix)[1]
        if (!path || !list().includes(path)) return next()
        if (path.endsWith('.wasm')) response.setHeader('Content-Type', 'application/wasm')
        if (path.endsWith('.js')) response.setHeader('Content-Type', 'text/javascript')
        response.end(readFileSync(source(path)))
      })
    },
    generateBundle() {
      for (const path of list()) {
        this.emitFile({ type: 'asset', fileName: prefix + path, source: readFileSync(source(path)) })
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), photoManifest(), pdfAssets()],
  base: '/familytree/',
})
