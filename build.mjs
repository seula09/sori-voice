import {gzipSync} from 'node:zlib';
import {mkdir,readFile,writeFile,copyFile,cp,rm} from 'node:fs/promises';
const dir='dist/vendor';
await rm('dist',{recursive:true,force:true});
await cp('public','dist',{recursive:true});
await mkdir(dir,{recursive:true});
await copyFile('node_modules/@huggingface/transformers/dist/transformers.min.js',dir+'/transformers.min.js');
const wasm=await readFile('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm');
// The temporary Cloudflare environment accepts up to 5 MiB per asset.
const bytes=gzipSync(wasm,{level:9}),split=Math.ceil(bytes.length/3);
if(split>5*1024*1024)throw Error('WASM build exceeds asset size');
for(let i=0;i<3;i++)await writeFile(dir+'/runtime-'+i+'.bin',bytes.subarray(i*split,(i+1)*split));
for(const name of ['@huggingface/transformers','onnxruntime-web','onnxruntime-common']){
 for(const file of ['LICENSE','LICENSE.txt','LICENSE.md']){
  try{await copyFile('node_modules/'+name+'/'+file,dir+'/'+name.split('/').pop()+'-license.txt');break}catch{}
 }
}
