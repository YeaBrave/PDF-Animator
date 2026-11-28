import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';

const here = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  plugins: [vue(), react()],
  resolve: {alias: {'@': here('./web')}},
  server: {host: '127.0.0.1', port: 5198, strictPort: true},
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {input: {main: here('./index.html')}},
  },
});
