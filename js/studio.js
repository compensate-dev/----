// 三种练习共享批笺。编辑后取消旧请求，防止上一份批语落在新习作上。
const $ = id => document.getElementById(id);
const courses = {
  brush:['笔画、结体、章法','请将纸面放平，借窗边的光拍下墨迹。留出四边，让我看看字与字之间的呼应。'],
  write:['意象、措辞、章法','选眼前一件小物入词。若写离别，试着不说愁，只写人走后留下的景象。'],
  voice:['时长、停连、强弱','先将词句轻读一遍。在换意处留一口气，录下第二遍，听听句尾有没有收住。']
};
let kind='brush', request, recording, take, demo, recordTimer, clockTimer, soundVersion=0;
const books=window.ciBooks;
const previous=new Map();
function add(tag,text){const el=document.createElement(tag); el.textContent=text; $('feedback').append(el);return el;}
function cancelReview(){
  request?.abort();
  request=null;
  $('review').disabled=false;
  $('notice').textContent='';
}
function reset(){
  cancelReview();
  $('feedback').classList.remove('cw-local');
  if(kind==='voice' && take?.result){showReview(take.result);return}
  $('feedback').replaceChildren(); add('h3','斋中小引');add('p',courses[kind][1]);add('small','评阅三项　'+courses[kind][0]);
}
function choose(name){
  if(kind==='voice' && name!==kind)closeVoice();
  kind=name;
  $('review').textContent=kind==='voice'?(location.protocol==='file:'?'查看节奏分析':'AI 评分'):
    kind==='brush'?'AI 评鉴临作　⟶':'请李煜评分　⟶';
  for(const section of Object.keys(courses))$(section==='write'?'composition':section).hidden=section!==kind;
  reset();
}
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
    if(id!==version || kind!=='brush'){img.close();return}
    const scale=Math.min(1,1200/Math.max(img.width,img.height)), canvas=document.createElement('canvas');
    canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
    const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(img,0,0,canvas.width,canvas.height);img.close();
    photo=canvas.toDataURL('image/jpeg',.84);if(photo.length>1600000)photo=canvas.toDataURL('image/jpeg',.66);
    $('preview').src=photo;$('preview').hidden=$('remove').hidden=false;
  }catch(e){if(id===version && kind==='brush')$('notice').textContent=e.name==='Error'?e.message:'照片无法打开，请换一张。'}
}
$('photo').onchange=e=>loadPhoto(e.target.files[0]);$('remove').onclick=clearPhoto;
$('drop').ondragover=e=>e.preventDefault();$('drop').ondrop=e=>{e.preventDefault();loadPhoto(e.dataTransfer.files[0])};
window.ciCompose.onEdit = reset;
// 以书架下标区别同一词牌下的不同作品，整阕共用一份正文。
books.forEach(({tune,name},i)=>$('poem').add(new Option(`${tune}·${name}`,String(i))));
const clock=seconds=>[Math.floor(seconds/60),Math.floor(seconds%60)].map(n=>String(n).padStart(2,'0')).join(':');
function stopDemo(){
  if(!demo)return;
  demo=null;
  window.speechSynthesis?.cancel();
  $('listen').textContent='听范读';
}
function setPhase(phase){
  $('voice').dataset.phase=phase;
  $('record').disabled=phase==='permission'||phase==='analyzing';
  $('record').textContent=phase==='recording'?'结束录音':take?'重新录音':'开始录音';
  for(const id of ['poem','audioFile','listen'])$(id).disabled=phase!=='idle';
  $('review').disabled=phase!=='idle'||!!request;
  $('playback').hidden=phase!=='idle'||!take;
}
function idle(message){
  setPhase('idle');
  $('voiceClock').textContent=clock(take?.length||0);
  $('meter').textContent=message||take?.summary||'录制或导入 2 至 90 秒的吟诵。';
}
function stopRecording(){
  clearTimeout(recordTimer);
  clearInterval(clockTimer);
  const active=recording;
  recording=null;
  active?.stop();
}
function closeVoice(){
  // 在用户允许麦克风、解码或提交期间离开时，旧回调均不能修改新练习。
  soundVersion++;
  stopRecording();
  stopDemo();
  $('playback').pause();
  cancelReview();
  idle();
}
function changeBook(index){
  closeVoice();
  if(take)URL.revokeObjectURL(take.url);
  take=null;
  $('playback').removeAttribute('src');
  $('voiceBars').replaceChildren();
  $('poem').value=String(index);
  $('lines').textContent=books[index].text;
  idle();
  reset();
}
$('poem').onchange=()=>changeBook($('poem').value);
changeBook(Math.max(0,books.findIndex(book=>book.name==='春花秋月何时了')));
window.ciStudio={
  choose,
  leave(){
    version++;
    if(kind==='voice')closeVoice();
    else cancelReview();
  },
  open(index){
    if(!books[index])return;
    if(kind!=='voice')choose('voice');
    if($('poem').value!==String(index))changeBook(index);
  },
  close(){if(kind==='voice')closeVoice()}
};
$('playback').onplay=stopDemo;
$('listen').onclick=()=>{
  if(demo){stopDemo();return}
  if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){$('meter').textContent='本机暂不支持语音示范。';return}
  $('playback').pause();
  const utterance=new SpeechSynthesisUtterance($('lines').textContent);
  utterance.lang='zh-CN';
  utterance.rate=.78;
  utterance.onend=utterance.onerror=e=>{
    if(demo!==utterance)return;
    demo=null;
    $('listen').textContent='听范读';
    if(e.error&&!['canceled','interrupted'].includes(e.error))$('meter').textContent='本机未能播放中文语音。';
  };
  demo=utterance;
  $('listen').textContent='停止范读';
  speechSynthesis.speak(utterance);
};
// 用 50 毫秒音量窗估计气口，剔除录音前后空白，不上传音频。
async function analyze(blob){
  closeVoice();
  const id=soundVersion;
  setPhase('analyzing');
  $('meter').textContent='正在分析停连…';
  try{
    if(blob.size>16*1024*1024)throw Error('请选用小于 16 MB 的录音。');
    const ctx=new OfflineAudioContext(1,1,16000),buf=await ctx.decodeAudioData(await blob.arrayBuffer());
    if(id!==soundVersion)return;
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
    const report=`篇目《${$('poem').selectedOptions[0].text}》全文：${$('lines').textContent}。首尾去静音后${duration}秒，有声${spoken/20}秒，停顿${pauses.length}次：${pauses.slice(0,12).join('，')}。前后八段相对音量（峰值为100）${envelope.join('、')}。`;
    const bars=Array.from({length:48},(_,i)=>{
      const step=levels.length/48;
      const values=levels.slice(Math.floor(i*step),Math.ceil((i+1)*step));
      const bar=document.createElement('i');
      bar.style.height=`${Math.max(3,Math.round(Math.max(...values)/peak*100))}%`;
      return bar;
    });
    const url=URL.createObjectURL(blob);
    if(take)URL.revokeObjectURL(take.url);
    take={url,report,length:buf.duration,duration,spoken:spoken/20,pauses:pauses.length,
      range:Math.max(...envelope)-Math.min(...envelope),
      summary:`吟诵 ${duration} 秒　·　停顿 ${pauses.length} 次`};
    $('voiceBars').replaceChildren(...bars);
    $('playback').src=url;
    idle();
    reset();
  }catch(e){
    if(id!==soundVersion)return;
    idle((e.name==='Error'?e.message:'无法解码，请换用 WAV 或 MP3 录音。')+(take?' 已保留上次录音。':''));
  }
}
$('audioFile').onchange=e=>{if(e.target.files[0])analyze(e.target.files[0]);e.target.value=''};
// 直接保存单声道 PCM，避免部分浏览器能录 WebM，却不能解码同一段录音。
function wave(chunks,rate){
  const size=chunks.reduce((n,part)=>n+part.byteLength,0);
  const header=new DataView(new ArrayBuffer(44));
  const text=(offset,s)=>[...s].forEach((c,i)=>header.setUint8(offset+i,c.charCodeAt(0)));
  text(0,'RIFF');text(8,'WAVEfmt ');text(36,'data');
  for(const [offset,n] of [[4,size+36],[16,16],[24,rate],[28,rate*2],[40,size]])header.setUint32(offset,n,true);
  for(const [offset,n] of [[20,1],[22,1],[32,2],[34,16]])header.setUint16(offset,n,true);
  return new Blob([header,...chunks],{type:'audio/wav'});
}
$('record').onclick=async()=>{
  if(recording){setPhase('analyzing');stopRecording();return}
  closeVoice();
  const id=soundVersion;
  let stream,ctx;
  setPhase('permission');
  $('meter').textContent='请允许使用麦克风，或导入已有录音。';
  try{
    ctx=new AudioContext({sampleRate:16000});
    const started=ctx.resume();
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    await started;
    if(id!==soundVersion){stream.getTracks().forEach(t=>t.stop());ctx.close();return}
    const input=ctx.createMediaStreamSource(stream);
    const processor=ctx.createScriptProcessor(2048,1,1);
    const chunks=[], bars=$('voiceBars'), oldBars=[...bars.children];
    bars.replaceChildren(...Array.from({length:48},()=>document.createElement('i')));
    processor.onaudioprocess=e=>{
      if(id!==soundVersion)return;
      const samples=e.inputBuffer.getChannelData(0);
      const pcm=new Int16Array(samples.length);
      let peak=0;
      for(let i=0;i<samples.length;i++){
        peak=Math.max(peak,Math.abs(samples[i]));
        pcm[i]=Math.round(Math.min(1,Math.max(-1,samples[i]))*32767);
      }
      chunks.push(pcm);
      const next=bars.firstElementChild;
      next.style.height=`${Math.min(100,Math.round(peak*165))}%`;
      bars.append(next);
    };
    input.connect(processor);
    // 输出缓冲区保持静音，避免麦克风回授。
    processor.connect(ctx.destination);
    recording={stop(){
      processor.onaudioprocess=null;
      input.disconnect();processor.disconnect();
      stream.getTracks().forEach(t=>t.stop());
      ctx.close();
      bars.replaceChildren(...oldBars);
      if(id===soundVersion)analyze(wave(chunks,ctx.sampleRate));
    }};
    stream.getAudioTracks()[0].onended=()=>{if(id===soundVersion)stopRecording()};
    setPhase('recording');
    $('meter').textContent='正在录音 · 90 秒后自动结束';
    $('voiceClock').textContent='00:00';
    const start=performance.now();
    clockTimer=setInterval(()=>$('voiceClock').textContent=clock((performance.now()-start)/1000),250);
    recordTimer=setTimeout(stopRecording,90000);
  }catch{
    stream?.getTracks().forEach(t=>t.stop());
    if(ctx && ctx.state!=='closed')ctx.close();
    if(id===soundVersion)idle('麦克风不可用，请允许录音或导入音频。');
  }
};
window.addEventListener('pagehide',()=>{if(kind==='voice')closeVoice()});

function showReview(result){
  const {scores,comment,next,prior,local}=result;
  const localWriting=local && kind==='write';
  $('feedback').replaceChildren();
  $('feedback').classList.toggle('cw-local',localWriting);
  if(local)add('h3',`${localWriting?result.summary:'本地节奏参考'} · 非 AI 评分`);
  else{
    add('strong',Math.round(scores.reduce((a,b)=>a+b)/3)+' 分');
    if(prior!==undefined)add('small',`　上次 ${prior} 分`);
  }
  const marks=add('div','');
  marks.className='ci-marks';
  const labels=localWriting?result.labels:local?['时长','停顿','音量差']:courses[kind][0].split('、');
  labels.forEach((label,i)=>{
    const item=document.createElement('span'),value=document.createElement('b');
    value.textContent=scores[i];
    item.append(label,value);
    marks.append(item);
  });
  add('p',comment);
  add('h3',localWriting?'自查建议':kind==='write'?'改写建议':'再练一遍');
  add('p',next);
  if(kind==='write')window.ciCompose.showReview(localWriting);
}

// 离线只列实测值；本地指标不参与历史 AI 分数比较。
function localReview(){
  const {duration,pauses,range,spoken}=take;
  const first=$('lines').textContent.split(/[，。！？；\n]+/).slice(0,2).join(' / ');
  return {
    local:true,scores:[`${duration}秒`,`${pauses}次`,`${range}%`],
    comment:`去掉首尾静音后，有声约 ${spoken} 秒。停顿按至少 0.25 秒计；音量差是八段平均音量的最大差值占峰值的比例。`,
    next:`试读「${first}」，在斜线处${pauses?'换一口气，再让后半句自然收轻。':'稍停半拍，再续下句。'}`
  };
}

$('review').onclick=async()=>{
  // 本地模型评分可能要等首轮加载；放宽到两分半，云端响应速度不变。
  const controller=new AbortController();request=controller;const timer=setTimeout(()=>controller.abort(),150000);
  try{
    let message=take?.report;
    if(kind==='brush'){
      if(!photo)throw Error('请先上传书法照片。');
      message=`请评阅照片里的书法。选帖的练习重点是${$('brush').dataset.focus || '笔画与结构'}，请以照片中可辨认的实际笔迹为准。`;
    }
    if(kind==='write'){
      if(($('draft').value.match(/\p{Script=Han}/gu)||[]).length<4)throw Error('请先写下至少四个汉字。');
      message=window.ciCompose.message();
    }
    if(!message)throw Error('请先完成录音或导入一段朗读。');
    if(kind==='voice' && location.protocol==='file:'){
      take.result=localReview();
      showReview(take.result);
      return;
    }
    $('review').disabled=true;$('notice').textContent='梦客正在细读这份练习…';
    if(kind==='write')window.ciCompose.syncContinue();
    // 另传当前习作与词谱键，模型不可用时仍可按真实字位核对，不靠截取提示语还原原稿。
    const payload={action:'studio',kind,message,image:kind==='brush'?photo:undefined,page:'learn',
      ...(kind==='write' && window.ciCompose.fields())};
    const endpoint=kind==='write' && window.LIYU_AI_ENDPOINT || '/api/guide';
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
    const data=await response.json();if(request!==controller)return;
    if(kind==='write' && response.ok && data.action==='studio' && data.local===true){
      // 计数和声调初校不能折算为文学分数，也不能写入与 AI 分数比较的上次记录。
      if(![data.labels,data.scores].every(values=>Array.isArray(values)&&values.length===3&&values.every(value=>typeof value==='string')) ||
        ![data.comment,data.next].every(value=>typeof value==='string'&&value.trim()))throw Error('校谱结果不完整，请重新评分。');
      const summary=payload.patternId?'本地校谱':'本地统计';
      showReview({...data,summary});
      $('notice').textContent=`${data.reason || 'AI 评分暂不可用'}，已显示${summary}，可稍后重新评分。`;
      return;
    }
    if(!response.ok||data.action!=='studio'||!Array.isArray(data.scores)||data.scores.length!==3||
      !data.scores.every(n=>Number.isInteger(n)&&n>=0&&n<=100)||![data.comment,data.next].every(s=>typeof s==='string'&&s.trim()))
      throw Error(data.error||'未获得有效评阅，请调整习作后重试。');
    const key=kind+(kind==='brush'?$('brush').dataset.focus:kind==='voice'?$('poem').value:window.ciCompose.key());
    const result={scores:data.scores,comment:data.comment,next:data.next,prior:previous.get(key)};
    previous.set(key,Math.round(data.scores.reduce((a,b)=>a+b)/3));
    if(kind==='voice')take.result=result;
    showReview(result);
    $('notice').textContent='已收到 AI 批笺';
  }catch(e){
    if(request!==controller)return;
    if(kind==='voice' && take){
      if(!take.result)take.result=localReview();
      showReview(take.result);
      $('notice').textContent=take.result.local?'AI 评分暂不可用，已显示本地实测数据，可稍后重试。':'AI 评分暂不可用，已保留上次批笺。';
    }else $('notice').textContent=e.name==='Error'?e.message:'AI 评阅暂时不可用，练习仍在，请稍后重试。';
  }finally{
    clearTimeout(timer);
    if(request===controller){
      $('review').disabled=false;
      request=null;
      if(kind==='write')window.ciCompose.syncContinue();
      if(innerWidth<800 && $('feedback').querySelector('.ci-marks'))$('feedback').scrollIntoView({block:'center'});
    }
  }
};
