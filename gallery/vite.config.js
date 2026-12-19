import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';

export default defineConfig({
  publicDir:false,
  define:{'process.env.NODE_ENV':JSON.stringify('production')},
  build:{
    target:'es2022',
    outDir:'../js/ink-build',
    emptyOutDir:false,
    lib:{
      entry:fileURLToPath(new URL('./walk.jsx',import.meta.url)),
      name:'InkWalk',
      formats:['iife'],
      fileName:()=> 'hall.js'
    }
  }
});
