/* Giọng máy tiếng Việt chạy ngay trong trình duyệt (Piper vais1000, CC BY 4.0). */
(()=>{
const B=new URL('./',document.currentScript.src).href;
const SIZES={'ort-wasm-simd.wasm':10595041,'piper_phonemize.wasm':635212,'piper_phonemize.data.txt':1385744,'vi.onnx.0.txt':28066312,'vi.onnx.1.txt':28066312,'vi.onnx.2.txt':28066308};
const unb64=t=>{if(Uint8Array.fromBase64)return Uint8Array.fromBase64(t.trim());const s=atob(t.trim()),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
const SPLIT=Array.isArray(window.VTTS_SPLIT)&&window.VTTS_SPLIT.length?window.VTTS_SPLIT:null;// bản web GitHub: mô hình tệp gốc chia nhiều phần nhỏ
const RAW=!!window.VTTS_RAW||!!SPLIT;if(RAW){for(const k of Object.keys(SIZES))if(k.startsWith('vi.onnx')||k.endsWith('.data.txt'))delete SIZES[k];if(SPLIT)for(const[n,b]of SPLIT)SIZES[n]=b;else SIZES['vi.onnx']=63149198;SIZES['piper_phonemize.data']=1039308}
const TOTAL=Object.values(SIZES).reduce((a,b)=>a+b,0);
let cfg,sess,ph,cb=null,loading=null,queue=Promise.resolve();
const loadScript=src=>new Promise((ok,bad)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>bad(new Error('script '+src));document.head.append(s)});
async function grab(name,tick){
 let cache=null;try{cache=await caches.open('xuong-giong-v2');const hit=await cache.match(B+name);if(hit){const b=await hit.arrayBuffer();tick(SIZES[name]||b.byteLength);return b}}catch(e){cache=null}
 const r=await fetch(B+name);if(!r.ok)throw new Error(name+' '+r.status);const rd=r.body.getReader(),parts=[];let n=0;
 for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;tick(value.length)}
 let blob=new Blob(parts);if(name.endsWith('.txt'))blob=new Blob([unb64(await blob.text())]);try{cache&&await cache.put(B+name,new Response(blob))}catch(e){}return await blob.arrayBuffer()}
function load(onProg){if(loading)return loading;let got=0;const tick=b=>{got+=b;onProg&&onProg(Math.min(1,got/TOTAL))};
 loading=(async()=>{
  await loadScript(B+'ort.wasm.min.js');await loadScript(B+'piper_phonemize.js');
  cfg=await (await fetch(B+'vi.json')).json();
  const ow=await grab('ort-wasm-simd.wasm',tick);
  ort.env.wasm.wasmBinary=ow;ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=B;ort.env.wasm.proxy=false;
  const parts=[];for(const p of SPLIT?SPLIT.map(x=>x[0]):RAW?['vi.onnx']:['vi.onnx.0.txt','vi.onnx.1.txt','vi.onnx.2.txt'])parts.push(new Uint8Array(await grab(p,tick)));
  const model=new Uint8Array(parts.reduce((a,p)=>a+p.length,0));let o=0;for(const p of parts){model.set(p,o);o+=p.length}
  sess=await ort.InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  const pw=await grab('piper_phonemize.wasm',tick),pd=await grab(RAW?'piper_phonemize.data':'piper_phonemize.data.txt',tick);
  ph=await createPiperPhonemize({wasmBinary:pw,getPreloadedPackage:()=>pd,locateFile:u=>B+u,
   print:d=>{if(cb){const f=cb;cb=null;try{f(JSON.parse(d))}catch(e){f(null)}}},printErr:()=>{}});
  onProg&&onProg(1)})();
 loading.catch(()=>{loading=null});return loading}
function phon(text){return new Promise((ok,bad)=>{cb=d=>d&&d.phoneme_ids?ok(d.phoneme_ids):bad(new Error('phon'));try{ph.callMain(['-l',cfg.espeak.voice,'--input',JSON.stringify([{text}]),'--espeak_data','/espeak-ng-data'])}catch(e){cb=null;bad(e)}})}
function resample(x,p){const n=Math.floor(x.length/p),y=new Float32Array(n);for(let i=0;i<n;i++){const t=i*p,k=t|0,f=t-k;y[i]=(x[k]||0)*(1-f)+(x[k+1]||0)*f}return y}
// chuẩn hóa chữ cho máy đọc tự nhiên hơn
function clean(t){return String(t||'').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu,'').replace(/\s*[-–—]\s*/g,', ').replace(/%/g,' phần trăm').replace(/(\d)k\b/gi,'$1 nghìn').replace(/\bk\b/gi,'không').replace(/\s+/g,' ').trim()}
function wav(pcm,sr){const v=new DataView(new ArrayBuffer(44+pcm.length*2));const w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
 w(0,'RIFF');v.setUint32(4,36+pcm.length*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,pcm.length*2,true);
 for(let i=0;i<pcm.length;i++){const s=Math.max(-1,Math.min(1,pcm[i]));v.setInt16(44+i*2,s<0?s*32768:s*32767,true)}return new Blob([v.buffer],{type:'audio/wav'})}
async function synth(text,{speed=1,pitch=1,expr=.667,pause=.28}={}){
 const sr=cfg.audio.sample_rate,sents=clean(text).split(/(?<=[.!?…;])\s+|\n+/).map(s=>s.trim()).filter(s=>/[\p{L}\p{N}]/u.test(s)),chunks=[];
 if(!sents.length)throw new Error('empty');
 for(const s of sents){const ids=await phon(s);
  const feeds={input:new ort.Tensor('int64',BigInt64Array.from(ids,x=>BigInt(x)),[1,ids.length]),input_lengths:new ort.Tensor('int64',BigInt64Array.from([BigInt(ids.length)]),[1]),scales:new ort.Tensor('float32',Float32Array.from([expr,pitch/speed,cfg.inference.noise_w]),[3])};
  const r=await sess.run(feeds);let pcm=r.output.data;if(pitch!==1)pcm=resample(pcm,pitch);
  let a=0,b=pcm.length;while(a<b&&Math.abs(pcm[a])<.01)a++;while(b>a&&Math.abs(pcm[b-1])<.01)b--;chunks.push(pcm.subarray(Math.max(0,a-200),Math.min(pcm.length,b+400)));chunks.push(new Float32Array(Math.round(sr*pause)))}
 chunks.pop();const len=chunks.reduce((a,c)=>a+c.length,0),out=new Float32Array(len);let o=0,peak=0;for(const c of chunks){out.set(c,o);o+=c.length}
 for(const v of out)peak=Math.max(peak,Math.abs(v));const g=peak>0?.9/peak:1;for(let i=0;i<out.length;i++)out[i]*=g;
 const fi=Math.min(out.length,sr*.01|0);for(let i=0;i<fi;i++){out[i]*=i/fi;out[out.length-1-i]*=i/fi}
 return{blob:wav(out,sr),dur:out.length/sr}}
window.VTTS={_phon:t=>phon(clean(t)),load,ready:()=>!!sess&&!!ph,speak:(t,o)=>{const p=queue.then(()=>synth(t,o));queue=p.catch(()=>{});return p},cached:async()=>{try{const c=await caches.open('xuong-giong-v2');return !!(await c.match(B+(SPLIT?SPLIT[SPLIT.length-1][0]:RAW?'vi.onnx':'vi.onnx.2.txt')))}catch(e){return false}}};
})();
