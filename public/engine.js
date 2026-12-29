import {env,AutoProcessor,Gemma4ForConditionalGeneration,AutoTokenizer,AutoModelForCausalLM,pipeline} from './vendor/transformers.min.js';
import {transcriptOnly} from './audio.js';

env.allowLocalModels=false;
env.useBrowserCache=true;
env.useWasmCache=false;
env.backends.onnx.wasm.numThreads=1;
env.backends.onnx.wasm.wasmPaths={};
async function runtime(){
  const parts=await Promise.all([0,1,2].map(async i=>{
    const r=await fetch('./vendor/runtime-'+i+'.bin');
    if(!r.ok)throw Error('실행 파일을 불러올 수 없어요. 새로고침해 주세요.');
    return r.arrayBuffer()
  }));
  env.backends.onnx.wasm.wasmBinary=await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
const models={
  direct:['onnx-community/gemma-4-E2B-it-ONNX','6f21c99d7e18237f8d2ce92aadfdbfeba877f63a'],
  chain:['onnx-community/Qwen3-0.6B-ONNX','79346d370dfae34801d26993fda9ae2372900fd0'],
  stt:['onnx-community/whisper-tiny','ff4177021cc41f7db950912b73ea4fdf7d01d8e7']
};
let model,processor,asr,mode,device;
function opts(name){
  return {revision:models[name][1],progress_callback:info=>{
    if(info.status==='progress_total'||info.status==='initiate'||info.status==='ready'){
      postMessage({type:'progress',name,percent:info.status==='progress_total'?Math.round(info.progress):null})
    }
  }}
}
async function init(m,useCpu){
  mode=m;
  const adapter=useCpu?null:await navigator.gpu?.requestAdapter({powerPreference:'high-performance'}).catch(()=>null);
  const gpu=adapter?.features.has('shader-f16')&&!adapter.info?.isFallbackAdapter;
  device=gpu?'webgpu':'wasm';
  if(m==='direct'&&!gpu)throw Error('이 모드에는 WebGPU와 FP16이 필요해요. GPU 가속을 켜거나 STT + TTS를 선택하세요.');
  const card=gpu?(adapter.info?.description||adapter.info?.vendor||'그래픽 장치'):'CPU';
  postMessage({type:'device',device,card});
  await runtime();
  if(m==='chain'||m==='cuda'){
    asr=await pipeline('automatic-speech-recognition',models.stt[0],{...opts('stt'),device:'wasm',dtype:'q8'});
  }
  if(m!=='cuda'){
    const direct=m==='direct',id=models[m][0];
    processor=await (direct?AutoProcessor:AutoTokenizer).from_pretrained(id,opts(m));
    model=await (direct?Gemma4ForConditionalGeneration:AutoModelForCausalLM).from_pretrained(id,{...opts(m),device,dtype:gpu?'q4f16':'q8'});
  }
}
async function generate({history,text,audio}){
  const direct=mode==='direct';
  const rules='너는 한국어 음성 도우미 소리야. 질문에 한국어 존댓말로 간결하게 두 문장 이내로 답해. 기호나 마크다운을 쓰지 마.';
  const previous=history.slice(-6).map(x=>({role:x.role,content:x.content.slice(0,350)}));
  while(previous.length&&previous[0].role!=='user')previous.shift();
  let inputs;
  if(direct){
    const messages=previous.map(x=>({role:x.role,content:[{type:'text',text:x.content}]}));
    messages.push({role:'user',content:[...(audio?[{type:'audio'}]:[]),{type:'text',text:rules+'\n'+(audio?'녹음된 질문에 답해 주세요.':text)}]});
    const prompt=processor.apply_chat_template(messages,{enable_thinking:false,add_generation_prompt:true});
    inputs=await processor(prompt,null,audio||null,{add_special_tokens:false});
  }else{
    const messages=[{role:'system',content:rules},...previous,{role:'user',content:text}];
    const prompt=processor.apply_chat_template(messages,{tokenize:false,enable_thinking:false,add_generation_prompt:true});
    inputs=processor(prompt,{add_special_tokens:false})
  }
  const out=await model.generate({...inputs,max_new_tokens:128,do_sample:false,repetition_penalty:1.08});
  const answer=(direct?processor.tokenizer:processor).batch_decode(out.slice(null,[inputs.input_ids.dims[1],null]),{skip_special_tokens:true})[0];
  return transcriptOnly(answer)
}
self.onmessage=async({data})=>{
  try{
    let text='';
    if(data.type==='load')await init(data.mode,data.cpu);
    else if(data.type==='stt'){
      const out=await asr(data.audio,{language:'ko',task:'transcribe',max_new_tokens:95,no_repeat_ngram_size:4});
      text=out.text.trim()
    }else text=await generate(data);
    postMessage({type:'done',text})
  }catch(e){
    console.error('Local model:',e.message);
    postMessage({type:'error',error:e.message?.slice(0,230)||'모델 실행 실패'})
  }
};
