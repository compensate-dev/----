// 在 dev/gallery 目录执行 npm run export。所有代码、图片和书帖预览写入一个文件。
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';
import {runInNewContext} from 'node:vm';

const fromHere=name=>new URL(name,import.meta.url);
const siteRoot=new URL('../../',import.meta.url);
const read=name=>readFile(fromHere(name),'utf8');
const [shelf,collection,template]=await Promise.all([
  read('../../js/ci-shelf.js'),read('../../js/ink-collection.js'),read('viewer.html')
]);
// 只初始化词库与展签，不启动书架界面。离线版无须解析页面脚本或另存一份词题。
const sandbox={window:{addEventListener(){}}};
runInNewContext(shelf,sandbox);
runInNewContext(collection,sandbox);
const works=sandbox.window.inkCollection.map(({poemTitle,style,preview,src})=>({
  poemTitle,style,preview,src:preview||src
}));
if(works.length!==20 || works.some(w=>!w.poemTitle || !w.style))throw new Error('请核对展位与书帖题签');
const sources=['column-grain.jpg','rough_plaster_broken-rough.webp','courtyard-flagstone.jpg',
  'hall-paper.jpg','hall-linen.jpg','hall-rock.jpg','hall-moonbeam.jpg','hall-timber.jpg','hall-lattice.jpg','maple-pair.webp'];
const files=[...sources.map(n=>'../../assets/image/'+n),...works.map(w=>w.src)];
const images=Object.fromEntries(await Promise.all(files.map(async path=>{
  const type=path.split('.').pop().replace('jpg','jpeg');
  return [path,`data:image/${type};base64,${(await readFile(new URL(path.replace(/^\.\.\//,''),siteRoot))).toString('base64')}`];
})));
const result=await build({
  configFile:false,publicDir:false,build:{target:'es2022',write:false,minify:false,
    lib:{entry:fileURLToPath(fromHere('viewer.js')),formats:['iife'],name:'InkArchitecture'}}
});
const chunks=(Array.isArray(result)?result:[result]).flatMap(r=>r.output).filter(item=>item.type==='chunk');
if(chunks.length!==1)throw new Error('离线版应为单一脚本');
const data=JSON.stringify({works,images}).replaceAll('<','\\u003c');
const html=template.replace('/*__DATA__*/',()=>data)
  .replace('/*__CODE__*/',()=>chunks[0].code.replace(/<\/script/gi,'<\\/script'));
await writeFile(fromHere('../../墨迹回廊.html'),html);
console.log('墨迹回廊.html',works.length,'幅书帖，',files.length,'项内嵌资源，',(Buffer.byteLength(html)/1048576).toFixed(2),'MiB');
