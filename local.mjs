import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('dist/',import.meta.url));
const addr='127.0.0.1:8787',origin='http://'+addr;
const llama='http://127.0.0.1:8091';
const localTts=process.argv.includes('--tts');
const cuda=process.argv.includes('--cuda');
const headers=Object.fromEntries((await fs.readFile(root+'_headers','utf8')).trim().split('\n').slice(1).map(line=>{
 const i=line.indexOf(':');return [line.slice(0,i).trim(),line.slice(i+1).trim()]
}));
const types={'.html':'text/html; charset=UTF-8','.js':'text/javascript; charset=UTF-8','.txt':'text/plain; charset=UTF-8','.bin':'application/octet-stream'};
http.createServer(async(req,res)=>{
  function send(code,data,type='application/json'){
    res.writeHead(code,{...headers,'Content-Type':type,'Cache-Control':'no-store'});
    res.end(typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data))
  }
  try{
    if(req.headers.host!==addr)return send(403,{});
    const url=new URL(req.url,origin);
    if(url.pathname==='/local/status')return send(200,{cuda,localTts});
    if(req.method==='POST'&&url.pathname==='/local/tts'&&localTts){
      if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{});
      const chunks=[];let size=0;
      for await(const c of req){size+=c.length;if(size>8000)return send(413,{});chunks.push(c)}
      const text=JSON.parse(Buffer.concat(chunks).toString()).text;
      if(typeof text!=='string'||!text.trim())return send(400,{});
      const r=await fetch('http://127.0.0.1:8092/speak',{method:'POST',headers:{'X-Sori':'local'},body:text.slice(0,800),redirect:'error',signal:AbortSignal.timeout(90000)});
      if(!r.ok)return send(502,{});
      return send(200,Buffer.from(await r.arrayBuffer()),'audio/wav')
    }
    if(req.method==='POST'&&url.pathname==='/local/reply'&&cuda){
      if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{});
      const parts=[];let n=0;for await(const part of req){n+=part.length;if(n>1300000)return send(413,{});parts.push(part)}
      const {audio,text,history}=JSON.parse(Buffer.concat(parts).toString());
      if(!Array.isArray(history)||typeof text!=='string'||text.length>1200||
        (audio!==null&&(typeof audio!=='string'||!audio.startsWith('UklGR'))))return send(400,{});
      const previous=history.slice(-6).filter(m=>['user','assistant'].includes(m.role)).map(({role,content})=>({role,content:String(content).slice(0,350)}));
      while(previous.length&&previous[0].role!=='user')previous.shift();
      const prompt='한국어로 짧게 두 문장 이내로 대답하세요. '+(audio?'음성으로 받은 질문에 답하세요.':text);
      const content=audio?[{type:'input_audio',input_audio:{format:'wav',data:audio}},{type:'text',text:prompt}]:prompt;
      const result=await fetch(llama+'/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json'},redirect:'error',
        body:JSON.stringify({messages:[...previous,{role:'user',content}],max_tokens:200,temperature:.4,chat_template_kwargs:{enable_thinking:false}}),signal:AbortSignal.timeout(150000)});
      if(!result.ok)return send(502,{});
      const answer=(await result.json()).choices?.[0]?.message?.content;
      return send(answer?200:502,{text:answer});
    }
    if(req.method!=='GET')return send(405,{});
    const file=path.resolve(root,url.pathname==='/'?'index.html':url.pathname.slice(1)),type=types[path.extname(file)];
    if(!file.startsWith(root)||!type)return send(404,{});
    send(200,await fs.readFile(file),type)
  }catch{send(502,{})}
}).listen(8787,'127.0.0.1',()=>console.log('Sori → '+origin+'  '+(cuda?'llama.cpp':'WebGPU / CPU')));
