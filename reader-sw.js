/* Versioned offline cache with byte-range support for seeking local media. */
const CACHE='health-std2-reader-17';
const scope=new URL(self.registration.scope);
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil((async()=>{await self.clients.claim();for(const name of await caches.keys())if(name.startsWith('health-std2-reader-')&&name!==CACHE)await caches.delete(name);})()));
async function rangeResponse(request,response){
 const range=request.headers.get('range');if(!range||response.status!==200)return response;
 const bytes=await response.arrayBuffer();const match=/^bytes=(\d*)-(\d*)$/.exec(range);
 if(!match)return response;
 let start=match[1]?Number(match[1]):Math.max(0,bytes.byteLength-Number(match[2]));
 let end=match[1]&&match[2]?Math.min(Number(match[2]),bytes.byteLength-1):bytes.byteLength-1;
 if(start>end||start>=bytes.byteLength)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${bytes.byteLength}`}});
 const headers=new Headers(response.headers);headers.set('Content-Range',`bytes ${start}-${end}/${bytes.byteLength}`);headers.set('Content-Length',String(end-start+1));headers.set('Accept-Ranges','bytes');
 return new Response(bytes.slice(start,end+1),{status:206,headers});
}
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);const cached=await cache.match(event.request,{ignoreSearch:true});if(cached)return rangeResponse(event.request,cached);
  const response=await fetch(event.request);if(response.ok&&response.status===200&&!event.request.headers.has('range'))await cache.put(event.request,response.clone());return response;
 })());
});
self.addEventListener('message',event=>{
 if(event.data?.type!=='CACHE_BOOK')return;
 const port=event.ports[0];event.waitUntil((async()=>{
  try{
   const response=await fetch(new URL('content/offline-files.json',scope),{cache:'reload'});if(!response.ok)throw Error('Manifest unavailable');
   const files=await response.json();const cache=await caches.open(CACHE);let next=0,done=0;
   await Promise.all(Array.from({length:4},async()=>{while(next<files.length){const path=files[next++];const url=new URL(path,scope);const existing=await cache.match(url,{ignoreSearch:true});if(!existing){const r=await fetch(url);if(!r.ok)throw Error(`Missing ${path}`);await cache.put(url,r);}done++;if(done%25===0)port?.postMessage({message:`Saving book: ${done} of ${files.length} files.`});}}));
   port?.postMessage({complete:true,message:'Book saved. All pages, narration and signing are available offline on this device.'});
  }catch(error){port?.postMessage({complete:false,message:'Offline saving did not finish. Keep the connection available and try again. Previously saved files are retained.'});}
 })());
});
