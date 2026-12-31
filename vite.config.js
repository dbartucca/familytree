import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'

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
            .filter((entry) => entry.isFile() && /^\d+(?:[-_ ].*)?\.(?:jpe?g|png|gif|webp|pdf)$/i.test(entry.name))
            .map((entry) => ({ id: entry.name.match(/^\d+/)[0], path: `${dir}/${entry.name}` }))
        } catch (error) {
          if (error.code === 'ENOENT') return []
          throw error
        }
      })
      return `export default ${JSON.stringify(files)}`
    },
  }
}

export default defineConfig({
  plugins: [react(), photoManifest()],
  base: '/familytree/',
})
