// 在 gallery 目录执行 npm run export。所有代码、图片和书帖预览写入一个文件。
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';
import {runInNewContext} from 'node:vm';

const fromHere=name=>new URL(name,import.meta.url);
const read=name=>readFile(fromHere(name),'utf8');
const [collection,study,template]=await Promise.all([
  read('../js/ink-collection.js'),read('../js/study.js'),read('viewer.html')
]);
const sandbox={window:{}};
runInNewContext(collection,sandbox);
const works=sandbox.window.inkCollection.map(({title,style,edition,preview})=>({title,style,edition,src:preview}));
// 从书斋同一份有序数据取出其余习帖，避免单文件和漫游展位顺序分叉。
const entries=study.slice(study.indexOf('const studies ='),study.indexOf('const collection='));
for(const [,image,title] of entries.matchAll(/\['((?:flight|added)-\d+)','([^']+)'/g)){
  works.push({title,src:`../assets/image/calligraphy-${image}.png`});
}
if(works.length!==20)throw new Error('习帖清单变化，请核对展位数');
const sources=['column-grain.jpg','rough_plaster_broken-rough.webp','courtyard-flagstone.jpg',
  'hall-paper.jpg','hall-linen.jpg','hall-rock.jpg','hall-beam.jpg','hall-timber.jpg','hall-ebony.jpg','maple-pair.webp'];
const files=[...sources.map(n=>'../assets/image/'+n),...works.map(w=>w.src)];
const images=Object.fromEntries(await Promise.all(files.map(async path=>{
  const type=path.split('.').pop().replace('jpg','jpeg');
  return [path,`data:image/${type};base64,${(await readFile(fromHere(path))).toString('base64')}`];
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
await writeFile(fromHere('../墨迹回廊.html'),html);
console.log('墨迹回廊.html',works.length,'幅书帖，',files.length,'项内嵌资源，',(Buffer.byteLength(html)/1048576).toFixed(2),'MiB');
