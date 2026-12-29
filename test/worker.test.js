import {test} from 'node:test';
import assert from 'node:assert/strict';
import app from '../worker.js';

const base='https://demo.example';
const env={OPENAI_API_KEY:'test-only',APP_PASSWORD:'sample-password'};
const headers={origin:base,authorization:'Bearer '+env.APP_PASSWORD};
function post(path,body='{}',type='application/json',h=headers,settings=env) {
  return app.fetch(new Request(base+'/api/'+path,{method:'POST',headers:{...h,'Content-Type':type},body}),settings);
}
test('status only discloses readiness',async()=>{
  const req=new Request(base+'/api/status');
  assert.deepEqual(await (await app.fetch(req,{})).json(),{ready:false});
  assert.deepEqual(await (await app.fetch(req,env)).json(),{ready:true});
});
test('requests require configuration, origin and password', async()=>{
  assert.equal((await post('check','','text/plain',headers,{})).status,503);
  assert.equal((await post('check','','text/plain',{origin:base})).status,401);
  assert.equal((await post('check','','text/plain',{...headers,origin:'https://example.org'})).status,403);
  assert.equal((await post('check')).status,200);
});
test('invalid content is rejected before upstream call',async()=>{
  assert.equal((await post('chat','x'.repeat(66000))).status,413);
  assert.equal((await post('chat','{"messages":[{"role":"system","content":"test"}]}')).status,400);
  assert.equal((await post('transcribe','text','text/plain')).status,415);
  assert.equal((await post('session','bad','application/sdp')).status,400);
});
test('WebRTC session, file STT and text response use only server-side credentials',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls.push({url,...init});
    if(url.endsWith('/calls'))return new Response('mock-sdp');
    if(url.endsWith('/transcriptions'))return Response.json({text:'안녕'});
    return Response.json({output:[{type:'message',content:[{type:'output_text',text:'반가워요'}]}]});
  });
  assert.equal(await (await post('session','v=0\r\nm=audio 9','application/sdp')).text(),'mock-sdp');
  assert.equal(JSON.parse(calls[0].body.get('session')).type,'realtime');
  assert.equal((await (await post('transcribe','fake','audio/webm;codecs=opus')).json()).text,'안녕');
  assert.equal(calls[1].body.get('file').name,'input.webm');
  assert.equal((await (await post('chat',JSON.stringify({messages:[{role:'user',content:'안녕'}]}))).json()).text,'반가워요');
  assert.equal(JSON.parse(calls[2].body).store,false);
  for(const call of calls)assert.equal(call.headers.Authorization,'Bearer test-only');
});
test('upstream failure does not forward sensitive error details',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('private upstream error',{status:401}));
  const r=await post('session','v=0\r\nm=audio 9','application/sdp');
  assert.equal(r.status,502);assert.doesNotMatch(await r.text(),/private/);
});
