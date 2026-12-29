import {resample,localVoice} from './audio.js';
const $=id=>document.getElementById(id);
const icons={
logo:'M2 10v4M7 6v12M12 3v18M17 7v10M22 10v4',
wave:'M2 10v4M6 7v10M10 3v18M14 8v8M18 5v14M22 10v4',
text:'M4 5h16v4H4zM4 13h10m-10 5h7m6-5v7m-3-3h6',
gear:'M10 2h4l.7 2.5 2 .9 2.4-1.1 2 3.4-1.9 1.9.3 2.4 2 1.6-1 3.8h-2.7l-1.5 1.5-.3 2.6H9l-.5-2.6-1.6-1.2-2.5.4-1.8-3.5 1.8-2-.1-2.4-2-1.7 1.9-3.8 2.6.8 2.4-1z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
mic:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3',
vol:'M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
chat:'M3 6q0-3 3-3h12q3 0 3 3v9q0 3-3 3H9l-6 3zM7 8.5h10M7 12.5h6',
download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
bulb:'M9 18h6m-5 3h4M9 15c0-2-4-3-4-7a7 7 0 0 1 14 0c0 4-4 5-4 7z',
globe:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20',
up:'M12 20V4m-7 7 7-7 7 7',shield:'M12 2L4 5v6q0 7 8 11 8-4 8-11V5zM9 12l2 2 4-4',close:'M5 5l14 14M5 19 19 5',stop:'M6 6H18V18H6Z',check:'M4 12l5 5L20 6'
};
function icon(name){return '<svg aria-hidden="true" class="'+name+'" viewBox="0 0 24 24"><path '+(name==='stop'?'fill="currentColor" ':'')+'d="'+icons[name]+'"/></svg>'}
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));
let mode='chain',phase='idle',muted=false,speed=1,ready=false;
let stream,ctxAudio,analyser,level=0,session=0,worker,job,segment,position=0,timer;
let localTts=false,player=null,speechId=0,history=[],messages=new Map(),activeSpeech,speechTimer;
let label='',server=false,engineChoice='auto',pending,continuous=false;
const draft=$('draft'),log=$('log');
const greeting='안녕하세요! 저는 소리예요.\n오늘은 어떤 이야기를 나눠 볼까요?';

// The animated surface is generated locally. Its amplitude follows microphone volume.
const canvas=$('orb'),ctx=canvas.getContext('2d');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const tau=2*Math.PI, {sin,cos}=Math;
const data=new Uint8Array(256);
let last=-100,dirty=true;
new ResizeObserver(()=>dirty=true).observe(canvas);
function paint(ms){
  requestAnimationFrame(paint);
  if(!dirty&&(reduce.matches||ms-last<(phase==='idle'?65:33)))return;
  last=ms;dirty=false;
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  }
  if(!w||!h)return;
  if(analyser){analyser.getByteTimeDomainData(data);let peak=0;for(const v of data)peak=Math.max(peak,Math.abs(v-128));level=level*.75+.25*Math.min(1,peak/42)}
  else level*=.8;
  const t=reduce.matches?.7:ms*.00026,voice=phase==='speaking'?.55+.4*sin(13*t):level;
  const r=Math.min(w*.307,h*.374,184)*(1+.015*sin(t*2)+.048*voice);
  ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);ctx.translate(w/2,h/2);
  const haze=ctx.createRadialGradient(0,0,r*.3,0,0,r*1.43);
  haze.addColorStop(0,'#ffb68a55');haze.addColorStop(.65,'#ffb98126');haze.addColorStop(1,'#ffce9c00');
  ctx.fillStyle=haze;ctx.fillRect(-w/2,-h/2,w,h);
  ctx.lineCap='round';
  for(let sign of [-1,1]){
    for(let j=0;j<36;j++){
      let x=r*1.14+j*6;if(x>w*.49)break;
      const z=1-j/36;let y=1+Math.pow(z,1.7)*(4+voice*25)*(1+sin(j*.46+sign*t*4))*(.7+.3*cos(j*7));
      ctx.strokeStyle='rgba(241,124,72,'+z*.54+')';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(sign*x,-y);ctx.lineTo(sign*x,y);ctx.stroke();
    }
  }
  ctx.scale(r,r);
  const sheen=ctx.createLinearGradient(-.45,-.9,.36,1);
  sheen.addColorStop(0,'#ffbd5b');sheen.addColorStop(.35,'#ff8238');sheen.addColorStop(.69,'#fe4828');sheen.addColorStop(1,'#ef3153');
  const light=ctx.createRadialGradient(-.32,-.44,.04,0,0,1);
  light.addColorStop(0,'#fff6d5');light.addColorStop(.36,'#ffd59c');light.addColorStop(.68,'#ff9663');light.addColorStop(1,'#ff5632');
  ctx.globalAlpha=.58;ctx.fillStyle=light;ctx.beginPath();ctx.arc(0,0,.89,0,tau);ctx.fill();
  for(let layer=0;layer<2;layer++){
    ctx.strokeStyle=layer?'white':sheen;
    ctx.lineWidth=(layer?.64:1.02)/r;
    for(let i=0;i<=130;i++){
      let p=i/130,b=p*tau;
      ctx.globalAlpha=layer?.26:.59;
      ctx.beginPath();
      for(let k=0;k<=220;k++){
        const a=k*tau/220, f=a+sin(b+t)*.27;
        const rad=.71+.245*cos(b)+(.11+.045*voice)*sin(3*a+b+t)+.062*cos(2*a-b*2-t*.6)+.037*sin(5*a+2*b+t);
        const x=cos(f)*rad+.113*sin(2*b+t)+.035*cos(a+t);
        const y=sin(f)*rad+.156*cos(b+t*.8)+.063*sin(2*a+b*2+t);
        if(k===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.closePath();ctx.stroke();
    }
    ctx.rotate(.011);
  }
  ctx.globalAlpha=1;
}
requestAnimationFrame(paint);
function notify(text=''){$('notice').textContent=text}
function add(role,content,id,remember=true){
  let entry=id&&messages.get(id);
  if(!entry){
    const node=document.createElement('article'),who=document.createElement('div'),time=document.createElement('time'),bubble=document.createElement('div');
    node.className='msg '+role;who.className='who';
    who.innerHTML=role==='user'?'나':'<span class="avatar">'+icon('logo')+'</span>Sori';
    time.textContent=new Date().toTimeString().slice(0,5);
    who.append(time);bubble.className='bubble';node.append(who,bubble);log.append(node);
    entry={role,content,bubble,at:time.textContent};
    if(remember)history.push(entry);
    if(id)messages.set(id,entry);
  }
  entry.content=content;entry.bubble.textContent=content;
  $('suggestions').hidden=true;log.scrollTop=log.scrollHeight;return entry;
}
function setDraft(text){
  draft.value=text;draft.style.height='36px';draft.style.height=draft.scrollHeight+'px';refresh()
}
function reset(){
  stop();history=[];log.replaceChildren();add('assistant',greeting,null,false);setDraft('');notify()
}
$('direct').onclick=()=>switchTo('direct');$('chain').onclick=()=>switchTo('chain');
$('erase').onclick=()=>$('confirm').showModal();$('back').onclick=()=>$('confirm').close();
$('remove').onclick=()=>{$('confirm').close();reset()};
$('save').onclick=()=>{
  const lines=history.map(m=>'['+m.at+'] '+(m.role==='user'?'나':'Sori')+'  '+m.content);
  if(draft.value.trim())lines.push('[보내기 전] '+draft.value);
  if(!lines.length){notify('저장할 대화가 아직 없어요.');return}
  const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\n\n')],{type:'text/plain;charset=utf-8'}));
  link.download='Sori-'+new Date().toISOString().slice(0,10)+'.txt';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
};
const sizes={chain:'Whisper Tiny + Qwen3 0.6B · 약 0.7 GB',direct:'Gemma 4 E2B · 약 3.5 GB'};
const localName=()=>server?(mode==='direct'?'Gemma 4 · 로컬 서버':'Whisper Tiny + 로컬 서버'):sizes[mode];
function refresh(){
  dirty=true;
  const direct=mode==='direct';
  const states={
    idle: ready?[direct?'무엇이든 말해보세요':'말한 내용을 확인해 보세요',direct?'말을 마치면 자동으로 답변해요.':'인식된 문장을 고친 후 보낼 수 있어요.',direct?'대화 시작':'음성 입력']:
      ['내 기기에서 대화하기',localName(),'모델 불러오기'],
    loading:['모델을 준비하고 있어요',localName(),'취소'],
    opening:['마이크 연결 중','브라우저의 마이크 사용을 허용해 주세요.','취소'],
    listening:['듣고 있어요',direct?'말을 마치면 자동으로 답변해요.':'최대 25초까지 녹음해요. 마치면 입력 완료를 눌러 주세요.',direct?'대화 종료':'입력 완료'],
    transcribing:['글로 바꾸고 있어요','Whisper가 음성을 인식하고 있어요.','취소'],
    thinking:['생각하고 있어요','내 기기에서 답변을 만들고 있어요.','취소'],
    speaking:['답변 중이에요','기기에 설치된 합성 음성을 사용하고 있어요.',continuous?'대화 종료':'읽기 중지'],
    edit:['문장을 확인해 주세요','입력창에서 수정한 뒤 화살표를 눌러 보내세요.','다시 녹음']
  };
  const [title,hint,button]=states[phase],idle=['idle','edit'].includes(phase);
  $('state').textContent=title;$('hint').textContent=hint;
  $('start').innerHTML=icon(idle?(ready?'mic':'download'):phase==='listening'&&!direct?'check':'stop')+button;
  $('start').classList.toggle('stop',!idle);
  $('direct').setAttribute('aria-pressed',direct);$('chain').setAttribute('aria-pressed',!direct);
  $('badge').textContent=ready?label:'로컬 AI';$('badge').classList.toggle('live',ready);
  $('bar').hidden=phase!=='loading';
  draft.disabled=!idle;$('send').disabled=!idle||!draft.value.trim();
  $('suggestions').hidden=history.length>0||!idle||!!draft.value;
  $('erase').disabled=!history.length&&!draft.value&&idle;
  $('save').disabled=!history.length&&!draft.value;
}
function showPhase(p){phase=p;refresh()}
function release(){
  clearTimeout(timer);segment=null;
  stream?.getTracks().forEach(t=>t.stop());stream=null;analyser=null;
  ctxAudio?.close().catch(()=>{});ctxAudio=null
}
function unload(){
  worker?.terminate();worker=null;ready=false;job?.reject(Error('취소됨'));job=null;
}
function stop(){
  ++session;continuous=false;clearPlayer();release();pending?.abort();pending=null;
  clearTimeout(speechTimer);speechId++;window.speechSynthesis?.cancel();activeSpeech=null;
  if(job)unload();showPhase('idle')
}
function switchTo(m){
  if(m===mode)return;
  stop();unload();mode=m;notify();refresh()
}
function run(data){
  if(!worker){
    const current=worker=new Worker('./engine.js',{type:'module'});
    current.onerror=e=>{if(current===worker){job?.reject(Error(e.message||'실행 파일을 불러오지 못했어요.'));job=null}};
    current.onmessage=({data:r})=>{
      if(!job||current!==worker)return;
      if(r.type==='progress'){
        const name={stt:'Whisper Tiny',direct:'Gemma 4 E2B',chain:'Qwen3 0.6B'}[r.name];
        const progress=Number.isFinite(r.percent);
        if(progress)$('bar').value=r.percent;else $('bar').removeAttribute('value');
        $('hint').textContent=name+(progress?' · '+r.percent+'%':' · 불러오는 중');return
      }
      if(r.type==='device'){
        label=server?'로컬 서버':r.device==='webgpu'?'WebGPU · '+r.card.slice(0,14):'CPU · 로컬';return
      }
      const todo=job;job=null;
      if(r.type==='done')todo.resolve(r.text);else todo.reject(Error(r.error))
    }
  }
  return new Promise((resolve,reject)=>{job={resolve,reject};worker.postMessage(data)})
}
async function load(){
  const token=session;
  notify();$('bar').removeAttribute('value');showPhase('loading');
  try{
    if(server&&mode==='direct')label='로컬 서버';
    else await run({type:'load',mode:server?'cuda':mode,cpu:engineChoice==='cpu'});
    if(token!==session)return false;
    ready=true;showPhase('idle');voiceWarning();return true
  }catch(e){
    if(session===token){unload();showPhase('idle');notify('모델을 불러오지 못했어요. '+e.message.slice(0,160))}
    return false
  }
}
function clearPlayer(){
  if(player){player.pause();URL.revokeObjectURL(player.src);player=null}
}
function voice(){return localVoice(window.speechSynthesis?.getVoices()||[])}
function voiceWarning(){
  if(!voice()&&!muted&&!localTts)notify('기기에 설치된 한국어 음성이 없어 답변을 글로 표시해요. 설정에서 확인해 주세요.')
}
window.speechSynthesis?.getVoices();
$('sound').onclick=()=>{
  muted=!muted;$('sound').innerHTML=icon(muted?'mute':'vol');
  $('sound').title=muted?'소리 켜기':'소리 끄기';$('sound').setAttribute('aria-label',$('sound').title);
  if(muted&&phase==='speaking')stop();
  notify();if(!muted)voiceWarning()
};
async function say(text){
  const chosen=voice(),token=session;
  function done(){
    if(session!==token)return;
    clearTimeout(speechTimer);activeSpeech=null;showPhase('idle');
    if(continuous)timer=setTimeout(()=>{if(token===session&&phase==='idle')begin()},500)
  }
  if(!muted&&localTts){
    showPhase('speaking');pending=new AbortController();
    try{
      const r=await fetch('/local/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text}),signal:pending.signal});
      if(!r.ok)throw Error();
      const blob=await r.blob();
      if(token!==session)return;
      const a=player=new Audio(URL.createObjectURL(blob));a.playbackRate=speed;
      a.onended=()=>{if(token===session){clearPlayer();done()}};
      a.onerror=()=>{if(token===session){stop();notify('음성을 재생하지 못했어요.')}};
      await a.play()
    }catch{if(token===session){stop();notify('Supertonic을 실행해 주세요. 터미널에서 python tts.py를 확인하세요.')}}
    return
  }
  if(muted||!chosen){voiceWarning();done();return}
  const u=activeSpeech=new SpeechSynthesisUtterance(text);
  u.lang='ko-KR';u.rate=speed;u.voice=chosen;
  u.onend=done;u.onerror=()=>{if(token===session){stop();notify('기기의 한국어 음성을 재생하지 못했어요.')}};showPhase('speaking');
  speechTimer=setTimeout(()=>{if(token===session){stop();notify('읽기 시간이 초과됐어요.')}},90000);
  speechSynthesis.speak(u)
}
async function submit(text,audio=null){
  text=text.trim().slice(0,1200);if(!text&&!audio)return;
  clearTimeout(timer);notify();const token=session;
  if(!ready&&!(await load()))return;
  if(token!==session)return;
  const prev=history.filter(m=>!m.isAudio).slice(-6).map(({role,content})=>({role,content}));
  const input=add('user',audio?'음성 질문 · '+(audio.length/16000).toFixed(1)+'초':text);
  input.isAudio=!!audio;setDraft('');showPhase('thinking');
  try{
    let answer;
    if(server){
      pending=new AbortController();
      const res=await fetch('/local/reply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,history:prev,audio:audio?wav(audio):null}),signal:pending.signal});
      if(!res.ok)throw Error('로컬 llama-server 연결과 음성 모델 설정을 확인해 주세요.');
      answer=(await res.json()).text
    }else answer=await run({type:'reply',text,audio,history:prev});
    if(session!==token)return;
    if(!answer)throw Error('응답이 비어 있어요. 다시 질문해 주세요.');
    add('assistant',answer);say(answer)
  }catch(e){if(token===session){stop();notify(e.message.slice(0,160));setDraft(text)}}
}
function wav(samples){
  const buf=new ArrayBuffer(44+samples.length*2),v=new DataView(buf);
  const str=(p,s)=>[...s].forEach((c,i)=>v.setUint8(p+i,c.charCodeAt(0)));
  const u16=(p,n)=>v.setUint16(p,n,true),u32=(p,n)=>v.setUint32(p,n,true);
  str(0,'RIFF');u32(4,buf.byteLength-8);str(8,'WAVEfmt ');u32(16,16);u16(20,1);u16(22,1);
  u32(24,16000);u32(28,32000);u16(32,2);u16(34,16);str(36,'data');u32(40,buf.byteLength-44);
  samples.forEach((x,i)=>v.setInt16(i*2+44,Math.max(-1,Math.min(x,1))*32767,true));
  const bytes=new Uint8Array(buf);let raw='';
  for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(raw)
}
draft.oninput=()=>{continuous=false;clearTimeout(timer);if(phase==='edit'&&!draft.value)phase='idle';draft.style.height='36px';draft.style.height=draft.scrollHeight+'px';refresh()};
draft.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();$('composer').requestSubmit()}};
$('composer').onsubmit=e=>{e.preventDefault();if(!draft.disabled)submit(draft.value)};
document.querySelectorAll('#suggestions button').forEach(b=>b.onclick=()=>{setDraft(b.textContent);if(ready)submit(b.textContent);else notify('먼저 모델을 불러오고 전송 버튼을 눌러 주세요.')});
async function begin(){
  const token=++session;notify();release();showPhase('opening');
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error('HTTPS 또는 localhost에서 열어 주세요.');
    const audioCtx=ctxAudio=new AudioContext();
    await audioCtx.resume();
    if(token!==session)return;
    const local=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});
    if(token!==session){local.getTracks().forEach(t=>t.stop());return}
    stream=local;
    await audioCtx.audioWorklet.addModule('./capture.js');
    if(token!==session)return;
    const rate=audioCtx.sampleRate;
    segment=new Float32Array(rate*25);position=0;
    const source=audioCtx.createMediaStreamSource(stream),node=new AudioWorkletNode(audioCtx,'sori-mic');
    analyser=audioCtx.createAnalyser();analyser.fftSize=256;
    source.connect(analyser);source.connect(node);node.connect(audioCtx.destination);
    let speechSamples=0,lastSound=0;
    node.port.onmessage=({data})=>{
      if(token!==session||!segment||phase!=='listening')return;
      const n=Math.min(data.length,segment.length-position);
      segment.set(data.subarray(0,n),position);position+=n;
      let sum=0;for(const v of data)sum+=v*v;
      if(Math.sqrt(sum/data.length)>.013){speechSamples+=n;lastSound=position}
      if(position>=segment.length||(mode==='direct'&&speechSamples>rate*.16&&position-lastSound>rate*.95)){
        finish(speechSamples<rate*.05)
      }
    };
    showPhase('listening');
    timer=setTimeout(()=>{if(session===token&&segment)finish(speechSamples<rate*.05)},26000)
  }catch(e){
    if(token!==session)return;
    stop();notify(e.name==='NotAllowedError'?'브라우저에서 마이크 사용을 허용해 주세요.':e.message)
  }
}
async function finish(silent=false){
  if(!segment)return;
  const token=session,audio=resample(segment.subarray(0,position),ctxAudio.sampleRate);
  release();
  if(silent||audio.length<3200||!audio.some(x=>Math.abs(x)>.014)){
    stop();notify('말소리가 들리지 않아요. 마이크를 확인하고 다시 시도해 주세요.');return
  }
  if(mode==='direct'){await submit('',audio);return}
  showPhase('transcribing');
  try{
    const text=await run({type:'stt',audio});
    if(token!==session)return;
    if(!text)throw Error('말소리를 인식하지 못했어요.');
    showPhase('edit');setDraft(text.slice(0,1200));draft.focus()
  }catch(e){if(session===token){stop();notify(e.message.slice(0,200))}}
}
$('start').onclick=()=>{
  if(['idle','edit'].includes(phase)){
    if(!ready){load();return}
    continuous=mode==='direct';begin()
  }else if(phase==='listening'&&mode==='chain')finish();
  else stop()
};
$('settings').onclick=$('badge').onclick=()=>{
  if(!['idle','edit'].includes(phase)||continuous)stop();
  $('explain').textContent=localName()+' · '+(ready?label:'준비 전')+'. 음성 모델은 녹음한 질문을 직접 이해하고, STT + TTS는 인식한 글을 확인한 뒤 전송합니다.';
  $('voiceInfo').textContent='한국어 읽기 · '+(localTts?'Supertonic 3':voice()?.name||'로컬 음성이 없어요. OS에서 한국어 음성을 설치한 뒤 새로고침하세요.');
  $('speed').value=speed;$('speed').oninput();$('device').value=engineChoice;
  $('config').showModal()
};
$('close').onclick=()=>$('config').close();
$('speed').oninput=()=>{$('speedLabel').textContent=Number($('speed').value).toFixed(1)+'×'};
$('prefs').onsubmit=e=>{
  e.preventDefault();speed=Number($('speed').value);
  if(engineChoice!==$('device').value){
    stop();unload();engineChoice=$('device').value;
    server=engineChoice==='cuda';if(engineChoice==='cpu')mode='chain';notify();refresh()
  }
  $('config').close()
};
window.addEventListener('pagehide',()=>{stop();unload();refresh()});
reset();
if(['localhost','127.0.0.1'].includes(location.hostname)){
  fetch('/local/status').then(r=>r.json()).then(s=>{
    localTts=s.localTts===true;
    if(s.cuda){
      $('device').add(new Option('llama.cpp · 내 PC 서버','cuda'));
      if(!ready&&!job){engineChoice='cuda';server=true;refresh()}
    }
  }).catch(()=>{})
}
