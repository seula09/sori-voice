export function resample(samples,rate){
  if(rate===16000)return samples;
  const ratio=rate/16000,out=new Float32Array(Math.floor(samples.length/ratio));
  for(let i=0;i<out.length;i++){
    const from=Math.floor(i*ratio),end=Math.max(from+1,Math.floor((i+1)*ratio));
    let sum=0;
    for(let j=from;j<end;j++)sum+=samples[j];
    out[i]=sum/(end-from);
  }
  return out
}
export function localVoice(voices){
  return voices.find(v=>v.localService===true&&/^ko(-|_|$)/i.test(v.lang))
}
export function transcriptOnly(text){
  return text.replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/<think>[\s\S]*/gi,'').replace(/\*\*/g,'').trim()
}
