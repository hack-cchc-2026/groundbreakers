import {fileURLToPath} from 'node:url'
import {defineConfig} from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        oneDriveRedirect: fileURLToPath(new URL('./onedrive-redirect.html', import.meta.url)),
      },
    },
  },
})
