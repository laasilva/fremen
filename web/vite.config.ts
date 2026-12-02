import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // React Flow's "use no memo" directive means nothing here: the React compiler isn't used.
  // One page, served from this machine, has no use for smaller pieces.
  build: { chunkSizeWarningLimit: 800, rolldownOptions: { checks: { moduleLevelDirective: false } } },
})
