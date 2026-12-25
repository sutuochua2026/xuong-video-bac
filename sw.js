// Xưởng Video Bạc bản web 1.15.1: lấy bản mới trên mạng trước, mất mạng thì dùng bản đã lưu. Giọng máy tự lưu riêng.
const C='xvb-web-1.15.1';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin||/vi\.onnx|\.wasm$|\.data$/.test(u.pathname))return;
 e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp)).catch(()=>{})}return res}).catch(()=>caches.match(r).then(h=>h||Response.error())))});
