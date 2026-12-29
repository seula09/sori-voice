const instructions = '너는 한국어로 대화하는 AI 음성 도우미 소리야. 상대방의 요청에 자연스러운 존댓말로 답해. 음성으로 듣기 좋게 짧고 구체적인 두세 문장으로 말해. 표, 이모지, 마크다운은 쓰지 마. 실시간 정보에 접근한 것처럼 말하지 마.';
const noStore = {'cache-control':'no-store'};
const json = (data,status=200)=>Response.json(data,{status,headers:noStore});
const fail = (error,status=400)=>json({error},status);
const configured = env => !!env.OPENAI_API_KEY?.trim() && (env.APP_PASSWORD?.trim().length || 0)>=12;

async function readLimited(req, limit) {
  if (!req.body || Number(req.headers.get('content-length')) > limit) return null;
  const reader=req.body.getReader(), parts=[];
  let length=0;
  for (;;) {
    const {value,done}=await reader.read();
    if(done) break;
    length+=value.length;
    if(length>limit){reader.cancel().catch(()=>{});return null;}
    parts.push(value);
  }
  return length ? new Blob(parts) : null;
}

export default {
  async fetch(req,env) {
    const {pathname,origin}=new URL(req.url);
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (pathname==='/api/status' && req.method==='GET') return json({ready:configured(env)});
    if (!['/api/check','/api/session','/api/transcribe','/api/chat'].includes(pathname)) return fail('요청 경로를 확인해 주세요.',404);
    if (req.method!=='POST') return fail('POST 요청이 필요해요.',405);
    if (req.headers.get('origin')!==origin) return fail('같은 사이트에서 요청해 주세요.',403);
    if (!configured(env)) return fail('서버에 API 키와 접속 암호를 설정해 주세요.',503);
    if (req.headers.get('authorization')!=='Bearer '+encodeURIComponent(env.APP_PASSWORD.trim())) return fail('접속 암호가 맞지 않아요. 설정에서 확인해 주세요.',401);
    if (pathname==='/api/check') return json({ok:true});
    const headers={Authorization:'Bearer '+env.OPENAI_API_KEY.trim()};
    const type=(req.headers.get('content-type')||'').split(';')[0].toLowerCase();
    let url,body;
    try {
      const raw=await readLimited(req,pathname==='/api/transcribe'?6*1024*1024:65536);
      if(!raw) return fail('입력이 비어 있거나 너무 길어요.',413);
      if(pathname==='/api/session'){
        const sdp=await raw.text();
        if(type!=='application/sdp'||!sdp.startsWith('v=0')||!sdp.includes('m=audio')) return fail('음성 연결 정보를 확인해 주세요.');
        url='realtime/calls';
        body=new FormData();
        body.set('sdp',sdp);
        body.set('session',JSON.stringify({
          type:'realtime',model:env.REALTIME_MODEL||'gpt-realtime-2.1-mini',instructions,
          audio:{
            input:{transcription:{model:env.CAPTION_MODEL||'gpt-live-transcribe'},
              turn_detection:{type:'server_vad',silence_duration_ms:650,create_response:true,interrupt_response:true}},
            output:{voice:'marin'}
          }
        }));
      } else if(pathname==='/api/transcribe'){
        const ext={'audio/webm':'webm','audio/mp4':'mp4','audio/ogg':'ogg','audio/wav':'wav'}[type];
        if(!ext) return fail('지원하지 않는 녹음 형식이에요.',415);
        url='audio/transcriptions';
        body=new FormData();
        body.set('model',env.STT_MODEL||'gpt-transcribe');
        body.set('file',raw.slice(0,raw.size,type),'input.'+ext);
      } else {
        if(type!=='application/json') return fail('JSON 요청이 필요해요.',415);
        const input=JSON.parse(await raw.text())?.messages;
        if(!Array.isArray(input)||input.length>12||input.at(-1)?.role!=='user'||
          input.some(x=>!['user','assistant'].includes(x?.role)||typeof x.content!=='string'||!x.content.trim()||x.content.length>1200)) return fail('대화 내용을 확인해 주세요.');
        url='responses';
        headers['Content-Type']='application/json';
        body=JSON.stringify({model:env.TEXT_MODEL||'gpt-6-luna',instructions,store:false,max_output_tokens:1200,
          input:input.map(({role,content})=>({role,content}))});
      }
    } catch {return fail('입력 형식을 확인해 주세요.');}
    try{
      const result=await fetch('https://api.openai.com/v1/'+url,{headers,body,method:'POST',signal:AbortSignal.timeout(45000)});
      if(!result.ok){
        if(result.status===429) return fail('API 사용량 한도 또는 결제 설정을 확인해 주세요.',429);
        if([401,403].includes(result.status)) return fail('서버 API 키와 모델 접근 권한을 확인해 주세요.',502);
        return fail('AI 요청에 실패했어요. 모델 설정과 입력을 확인해 주세요. ('+result.status+')',502);
      }
      if(url==='realtime/calls') return new Response(result.body,{headers:{...noStore,'content-type':'application/sdp'}});
      const data=await result.json();
      const text=url==='responses'?data.output?.flatMap(i=>i.content||[]).filter(c=>c.type==='output_text').map(c=>c.text).join(' ').trim():data.text?.trim();
      return text?json({text}):fail('소리나 응답이 없어요. 다시 시도해 주세요.',422);
    }catch{return fail('AI 서버와 연결이 지연되고 있어요. 잠시 후 다시 시도해 주세요.',502);}
  }
};
