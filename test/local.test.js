import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resample,localVoice,transcriptOnly} from '../public/audio.js';
test('48 kHz microphone converts to 16 kHz mono',()=>{
  const out=resample(Float32Array.from([0,1,-1,0.5,0.5,0.5]),48000);
  assert.deepEqual([...out],[0,0.5]);
});
test('44.1 kHz duration stays fixed',()=>{
  assert.equal(resample(new Float32Array(44100),44100).length,16000);
});
test('only installed Korean voices are eligible',()=>{
  const remote={lang:'ko-KR',localService:false},local={lang:'ko_KR',localService:true};
  assert.equal(localVoice([remote]),undefined);
  assert.equal(localVoice([remote,{lang:'en-US',localService:true},local]),local);
});
test('omit internal model delimiters from speech',()=>{
  assert.equal(transcriptOnly('<think>sample</think> **안녕하세요**'),'안녕하세요');
});
test('no hosted inference or browser network speech recognition',async()=>{
  const code=(await Promise.all(['app.js','engine.js','index.html','capture.js'].map(name=>readFile('public/'+name,'utf8')))).join('');
  assert.doesNotMatch(code,/api\.openai|SpeechRecognition|OPENAI_API_KEY|RTCPeerConnection|api-inference\.huggingface/);
});
