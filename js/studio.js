// 三种练习共享批笺。编辑后取消旧请求，防止上一份批语落在新习作上。
const $ = id => document.getElementById(id);
const courses = {
  brush:['笔画、结体、章法','请将纸面放平，借窗边的光拍下墨迹。留出四边，让我看看字与字之间的呼应。'],
  write:['意象、措辞、章法','选眼前一件小物入词。若写离别，试着不说愁，只写人走后留下的景象。'],
  voice:['时长、停连、强弱','先将词句轻读一遍。在换意处留一口气，录下第二遍，听听句尾有没有收住。']
};
let kind='brush', request, recording, report='', trackURL, recordTimer, soundVersion=0;
const previous=new Map();
function add(tag,text){const el=document.createElement(tag); el.textContent=text; $('feedback').append(el);return el;}
function reset(){
  request?.abort(); request=null; $('review').disabled=false; $('notice').textContent='';
  $('feedback').replaceChildren(); add('h3','斋中小引');add('p',courses[kind][1]);add('small','评阅三项　'+courses[kind][0]);
}
function choose(name){
  if(kind==='voice' && name!==kind){stopRecording();window.speechSynthesis?.cancel();$('playback').pause()}
  kind=name;
  document.querySelectorAll('[data-kind]').forEach(b=>{const on=b.dataset.kind===kind;b.setAttribute('aria-pressed',on);$(b.dataset.kind).hidden=!on});reset();
}
document.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>choose(b.dataset.kind));
// 只预览本地重编码的图片，剥离相机元数据。点击评阅才会发送。
let photo='',version=0;
function clearPhoto(){
  version++;photo='';$('preview').hidden=$('remove').hidden=true;$('preview').removeAttribute('src');$('photo').value=''; reset();
}
async function loadPhoto(file){
  if(!file)return;
  clearPhoto();const id=version;
  try{
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('请选用 20 MB 以内的 JPG、PNG 或 WebP 照片。');
    const img=await createImageBitmap(file);
    if(id!==version){img.close();return}
    const scale=Math.min(1,1200/Math.max(img.width,img.height)), canvas=document.createElement('canvas');
    canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
    const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(img,0,0,canvas.width,canvas.height);img.close();
    photo=canvas.toDataURL('image/jpeg',.84);if(photo.length>1600000)photo=canvas.toDataURL('image/jpeg',.66);
    $('preview').src=photo;$('preview').hidden=$('remove').hidden=false;
  }catch(e){$('notice').textContent=e.name==='Error'?e.message:'照片无法打开，请换一张。'}
}
$('photo').onchange=e=>loadPhoto(e.target.files[0]);$('remove').onclick=clearPhoto;
$('drop').ondragover=e=>e.preventDefault();$('drop').ondrop=e=>{e.preventDefault();loadPhoto(e.dataTransfer.files[0])};
const patterns=['七、五、七、九字','六、三、九字','不限字数'];
function count(){reset();$('prompt').textContent=patterns[$('form').selectedIndex]+'　·　以标点或换行分句';$('count').textContent='各句字数　'+($('draft').value.split(/[，。！？、；,.!?;\n]+/).map(x=>x.match(/\p{Script=Han}/gu)?.length).filter(Boolean).join(' · ')||'待落笔');}
$('draft').oninput=$('form').onchange=count;count();
const verses={'虞美人':'春花秋月何时了？往事知多少。\n小楼昨夜又东风，\n故国不堪回首月明中。','相见欢':'无言独上西楼，月如钩。\n寂寞梧桐深院锁清秋。','浪淘沙令':'帘外雨潺潺，春意阑珊。\n罗衾不耐五更寒。\n梦里不知身是客，一晌贪欢。','清平乐':'别来春半，触目柔肠断。\n砌下落梅如雪乱，拂了一身还满。'};
for(const name of Object.keys(verses))$('poem').add(new Option(name));
function discard(){soundVersion++;report='';reset();$('playback').pause();$('playback').hidden=true;URL.revokeObjectURL(trackURL);window.speechSynthesis?.cancel()}
$('poem').onchange=()=>{discard();$('lines').textContent=verses[$('poem').value];$('meter').textContent='录制或导入 2 至 90 秒的朗读。'};$('poem').onchange();
$('listen').onclick=()=>{
  if(!window.speechSynthesis){$('meter').textContent='本机暂不支持语音示范。';return}
  speechSynthesis.cancel();$('playback').pause();const u=new SpeechSynthesisUtterance($('lines').textContent);u.lang='zh-CN';u.rate=.78;u.onerror=e=>{if(e.error!=='canceled'&&e.error!=='interrupted')$('meter').textContent='本机未能播放中文语音。'};speechSynthesis.speak(u);
};
// 用 50 毫秒音量窗估计气口，剔除录音前后空白，不上传音频。
async function analyze(blob){
  discard();const version=soundVersion;$('meter').textContent='正在分析停连…';
  try{
    if(blob.size>16*1024*1024)throw Error('请选用小于 16 MB 的录音。');
    const ctx=new OfflineAudioContext(1,1,16000),buf=await ctx.decodeAudioData(await blob.arrayBuffer());
    if(version!==soundVersion)return;
    if(buf.duration<2||buf.duration>90.5)throw Error('录音需在 2 至 90 秒之间。');
    const a=buf.getChannelData(0), levels=[];
    for(let i=0;i+800<=a.length;i+=800){let sum=0;for(let k=i;k<i+800;k++)sum+=a[k]*a[k];levels.push(Math.sqrt(sum/800))}
    const peak=Math.max(...levels), voiced=levels.map(v=>v>Math.max(.006,peak*.085));
    const start=voiced.indexOf(true),end=voiced.lastIndexOf(true),spoken=voiced.filter(Boolean).length;
    if(spoken<20)throw Error('有效声音太短，请靠近麦克风再读一次。');
    const pauses=[];let gap=0;
    for(let i=start;i<=end;i++){if(!voiced[i])gap++;else{if(gap>=5)pauses.push(((i-gap-start)/20).toFixed(2)+'秒处停'+gap/20+'秒');gap=0}}
    const duration=(end-start+1)/20;
    const envelope=Array.from({length:8},(_,i)=>{const step=(end-start+1)/8,part=levels.slice(Math.floor(start+i*step),Math.floor(start+(i+1)*step));return Math.round(part.reduce((s,v)=>s+v,0)/part.length/peak*100)});
    report=`篇目《${$('poem').value}》节选：${$('lines').textContent}。首尾去静音后${duration}秒，有声${spoken/20}秒，停顿${pauses.length}次：${pauses.slice(0,12).join('，')}。前后八段相对音量${envelope.join('、')}。`;
    $('meter').textContent=`朗读 ${duration} 秒　·　停顿 ${pauses.length} 次`;
    trackURL=URL.createObjectURL(blob);$('playback').src=trackURL;$('playback').hidden=false;
  }catch(e){if(version===soundVersion)$('meter').textContent=e.name==='Error'?e.message:'无法解码，请换用 WAV 或 MP3 录音。'}
}
$('audioFile').onchange=e=>{if(e.target.files[0])analyze(e.target.files[0]);e.target.value=''};
function stopRecording(){clearTimeout(recordTimer);if(recording?.state==='recording')recording.stop();recording?.stream.getTracks().forEach(t=>t.stop())}
$('record').onclick=async()=>{
  if(recording?.state==='recording'){stopRecording();return}
  let stream;$('record').disabled=true;
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:true});if(kind!=='voice'){stream.getTracks().forEach(t=>t.stop());return}
    const rec=new MediaRecorder(stream),chunks=[];recording=rec;discard();rec.ondataavailable=e=>chunks.push(e.data);
    rec.onstop=()=>{stream.getTracks().forEach(t=>t.stop());clearTimeout(recordTimer);$('record').textContent='重新录音';for(const id of ['poem','audioFile','listen'])$(id).disabled=false;analyze(new Blob(chunks,{type:rec.mimeType}))};
    rec.start();for(const id of ['poem','audioFile','listen'])$(id).disabled=true;$('record').textContent='结束录音';$('meter').textContent='正在录音 · 90 秒后自动结束';recordTimer=setTimeout(stopRecording,90000);
  }catch{stream?.getTracks().forEach(t=>t.stop());$('meter').textContent='麦克风不可用，请允许录音或导入音频。'}finally{$('record').disabled=false}
};
window.addEventListener('pagehide',()=>{stopRecording();window.speechSynthesis?.cancel()});
choose(location.hash==='#作词'||location.hash==='#write'?'write':location.hash==='#voice'?'voice':'brush');
$('review').onclick=async()=>{
  const controller=new AbortController();request=controller;const timer=setTimeout(()=>controller.abort(),48000);
  try{
    let message=report;
    if(kind==='brush'){if(!photo)throw Error('请先上传书法照片。');message='请评阅照片里的书法。'}
    if(kind==='write'){
      if(($('draft').value.match(/\p{Script=Han}/gu)||[]).length<4)throw Error('请先写下至少四个汉字。');
      message=`${$('form').value}，${$('prompt').textContent}。${$('count').textContent}。习作：${$('draft').value}`;
    }
    if(!message)throw Error('请先完成录音或导入一段朗读。');
    $('review').disabled=true;$('notice').textContent='李煜正在细读这份练习…';
    const response=await fetch('/api/guide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'studio',kind,message,image:kind==='brush'?photo:undefined,page:'learn'}),signal:controller.signal});
    const data=await response.json();if(request!==controller)return;
    if(!response.ok||data.action!=='studio'||!data.scores)throw Error(data.error||'未获得有效评阅，请调整习作后重试。');
    const score=Math.round(data.scores.reduce((a,b)=>a+b)/3),key=kind+({brush:{value:'墨迹'},write:$('form'),voice:$('poem')})[kind].value;
    $('feedback').replaceChildren();add('strong',score+' 分');if(previous.has(key))add('small','　上次 '+previous.get(key)+' 分');previous.set(key,score);
    add('h3',courses[kind][0].split('、').map((s,i)=>s+' '+data.scores[i]).join('　'));add('p',data.comment);add('h3','再练一遍');add('p',data.next);
    $('notice').textContent='已收到 AI 批笺';if(innerWidth<800)$('feedback').scrollIntoView({block:'center'});
  }catch(e){if(request===controller)$('notice').textContent=e.name==='Error'?e.message:'AI 评阅暂时不可用，练习仍在，请稍后重试。'}finally{clearTimeout(timer);if(request===controller){$('review').disabled=false;request=null}}
};
