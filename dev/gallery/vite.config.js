import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

// 双击站内页面也能入廊。单独输出本地贴图包，HTTP 访客仍按需请求原来的图片。
const localImages={
  name:'ink-local-images',
  apply:'build',
  async generateBundle(){
    // 读取以站点根为基准：键名保留运行时的 '../assets/...' 相对路径，只改取文件的位置。
    const siteRoot=new URL('../../',import.meta.url);
    const read=path=>readFile(new URL(path,siteRoot));
    const context={window:{addEventListener(){}}};
    for(const file of ['ci-shelf','ink-collection']){
      runInNewContext((await read(`js/${file}.js`)).toString(),context);
    }
    const paths=context.window.inkCollection.map(work=>work.preview||work.src);
    for(const name of ['maple-pair.webp','column-grain.jpg','rough_plaster_broken-rough.webp',
      'courtyard-flagstone.jpg','hall-paper.jpg','hall-linen.jpg','hall-rock.jpg','hall-moonbeam.jpg',
      'hall-timber.jpg','hall-lattice.jpg'])paths.push(`../assets/image/${name}`);
    const entries=await Promise.all(paths.map(async key=>{
      const type=key.split('.').pop().replace('jpg','jpeg');
      const file='assets/'+key.replace(/^\.\.\/assets\//,'');
      return [key,`data:image/${type};base64,${(await read(file)).toString('base64')}`];
    }));
    this.emitFile({type:'asset',fileName:'hall-local.js',
      source:`window.InkLocalImages=${JSON.stringify(Object.fromEntries(entries))};`});
  }
};

export default defineConfig({
  publicDir:false,
  plugins:[localImages],
  define:{'process.env.NODE_ENV':JSON.stringify('production')},
  build:{
    target:'es2022',
    outDir:'../../js/ink-build',
    emptyOutDir:false,
    lib:{
      entry:fileURLToPath(new URL('./walk.jsx',import.meta.url)),
      name:'InkWalk',
      formats:['iife'],
      fileName:()=> 'hall.js'
    }
  }
});
