const ORIGIN='https://radiocarousel-engine.onrender.com';
const paths=new Set(['/control','/chat','/radio','/api/private/status','/api/private/users','/api/private/events','/api/private/report','/api/private/radio','/api/private/send','/api/private/nick','/api/private/connection']);
export default {async fetch(req){
 const u=new URL(req.url);
 if(!paths.has(u.pathname))return new Response('Not found',{status:404});
 if(!['GET','POST'].includes(req.method))return new Response('Method not allowed',{status:405});
 if(req.method==='POST'&&req.headers.get('Origin')!==u.origin)return new Response('Forbidden',{status:403});
 const headers=new Headers();for(const k of ['Authorization','Content-Type']){const v=req.headers.get(k);if(v)headers.set(k,v)}
 let body;if(req.method==='POST'){const reader=req.body?.getReader();let size=0;const chunks=[];if(reader){while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2048){await reader.cancel();return new Response('Too large',{status:413})}chunks.push(value)}}body=new Blob(chunks)}
 try{const res=await fetch(ORIGIN+u.pathname+u.search,{method:req.method,headers,body,redirect:'manual',signal:AbortSignal.timeout(20000)});if(res.status>=300&&res.status<400)return new Response('Unexpected redirect',{status:502});const h=new Headers(res.headers);h.set('Cache-Control','no-store');h.delete('Set-Cookie');return new Response(res.body,{status:res.status,headers:h})}catch{return new Response('Engine unavailable',{status:502,headers:{'Cache-Control':'no-store'}})}
}};
