import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

// 站点不依赖开发服务器；打包为经典脚本，直接打开站内 HTML 也能看展。
export default defineConfig({
  plugins: [tailwindcss()],
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    target: 'es2020',
    outDir: '../../js/wenwu-build',
    emptyOutDir: false,
    lib: {
      entry: fileURLToPath(new URL('./main.jsx', import.meta.url)),
      name: 'LiyuAtelier',
      formats: ['iife'],
      fileName: () => 'atelier.js',
      cssFileName: 'atelier',
    },
  },
})
