import { readFileSync } from 'node:fs';
import {createPush} from './push.mjs';
const sw=readFileSync(new URL('./sw.js',import.meta.url));
let webpush;try{if(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY){webpush=(await import('web-push')).default;webpush.setVapidDetails('https://radiocarousel-engine.onrender.com',process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY)}}catch{webpush=null}
const push=createPush({enabled:!!webpush,publicKey:process.env.VAPID_PUBLIC_KEY||'',send:(s,p)=>webpush.sendNotification(s,p,{TTL:120,timeout:10000})});
const appHtml=readFileSync(new URL('./app.html',import.meta.url));
const premiumCss=readFileSync(new URL('./premium.css',import.meta.url));
const premiumJs=readFileSync(new URL('./premium.js',import.meta.url));
const accountsHtml=readFileSync(new URL('./accounts.html',import.meta.url));
const chatHtml=readFileSync(new URL('./chat.html',import.meta.url));
const controlHtml=readFileSync(new URL('./control.html',import.meta.url));
import { startAdditionalGateways } from './irc-profiles.mjs';
import { startGateway } from './irc-gateway.mjs';
import { probeIRC } from './irc-probe.mjs';
import { createMonitor } from './monitor.mjs';
import { createRadio, djFromTopic } from './radio.mjs';
const radio=createRadio();radio.refresh();setInterval(()=>radio.refresh(),30000).unref();
const radioHtml=readFileSync(new URL('./radio.html',import.meta.url));
import http from 'node:http';
import { authorize, allowed } from './auth.mjs';
import {createSessions,sameOrigin} from './sessions.mjs';
const sessions=createSessions();
const started=Date.now();
let gateway=startGateway();
let pushEpoch='',pushSeq=0;setInterval(()=>{const d=gateway.events(0);if(d.epoch!==pushEpoch){pushEpoch=d.epoch;pushSeq=d.latest;return}const fresh=d.events.filter(e=>e.seq>pushSeq);pushSeq=d.latest;for(const e of fresh)void push.event(e,gateway.status().nick)},2000).unref();
const monitor=createMonitor();monitor.sample(gateway.status());setInterval(()=>monitor.sample(gateway.status()),60000).unref();
const extra=startAdditionalGateways(process.env.IRC_EXTRA_PROFILES);

process.once('SIGTERM',()=>{gateway.stop();for(const g of extra.gateways)g.stop();process.exit(0);});
let probe={status:'pending'};
probeIRC().then(result=>{probe=result;console.log('IRC_TLS_PROBE '+JSON.stringify(result));});
const server=http.createServer(async (req,res)=>{
 res.setHeader('Content-Type','application/json; charset=utf-8');
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 const path=req.url.split('?')[0];
 if(path==='/sw.js'&&req.method==='GET'){res.setHeader('Content-Type','application/javascript');return res.end(sw)}
 if(path==='/api/push'&&['GET','POST'].includes(req.method)){const actor=sessions.get(req,process.env.ENGINE_API_KEY,process.env.ENGINE_ACCOUNTS);if(actor?.name!=='Randy'||actor.role!=='admin'||req.method==='POST'&&!sameOrigin(req)){res.writeHead(403);return res.end('{}')}if(req.method==='GET')return res.end(JSON.stringify({enabled:push.enabled,publicKey:push.publicKey,...push.status()}));if(!push.enabled){res.writeHead(503);return res.end('{}')}try{let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>4096){res.writeHead(413);return res.end('{}')}chunks.push(c)}const b=JSON.parse(Buffer.concat(chunks));const ok=b.action==='test'?await push.test(actor):b.action==='unsubscribe'?push.unsubscribe(actor,b.endpoint):push.subscribe(actor,b);res.writeHead(ok?200:400);return res.end(JSON.stringify({ok}))}catch{res.writeHead(400);return res.end('{}')}}
 if(req.method==='GET'&&['/premium.css','/premium.js'].includes(path)){res.setHeader('Content-Type',path.endsWith('.css')?'text/css; charset=utf-8':'application/javascript; charset=utf-8');return res.end(path.endsWith('.css')?premiumCss:premiumJs);}
 if(path==='/app'&&req.method==='GET'){res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' https://itunes.apple.com; img-src https://*.mzstatic.com; frame-src 'self'; worker-src 'self'; media-src https://cast.accessweb.be:3245; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");return res.end(appHtml);}
 if(['/control','/chat','/radio','/accounts'].includes(path)&&req.method==='GET'){
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://itunes.apple.com; media-src https://cast.accessweb.be:3245; img-src https://*.mzstatic.com; frame-ancestors 'self'; base-uri 'none'; form-action 'none'");
 res.setHeader('Referrer-Policy','no-referrer');
 const html=(path==='/accounts'?accountsHtml:path==='/radio'?radioHtml:path==='/chat'?chatHtml:controlHtml).toString();
 return res.end(html.replace('</style>','</style><link rel="stylesheet" href="/premium.css">').replace('</html>','<script src="/premium.js"></script></html>'));
 }
 if(['/api/session/login','/api/session/logout'].includes(path)){
 if(req.method!=='POST'||!sameOrigin(req)){res.writeHead(403);return res.end(JSON.stringify({error:'Forbidden'}));}
 if(path.endsWith('/logout')){res.setHeader('Set-Cookie',sessions.revoke(req));return res.end(JSON.stringify({ok:true}));}
 const actor=authorize(req.headers.authorization,process.env.ENGINE_API_KEY,process.env.ENGINE_ACCOUNTS);
 if(!actor){res.writeHead(401);return res.end(JSON.stringify({error:'Unauthorized'}));}
 const cookie=sessions.login(req,actor,req.headers['x-remember']==='true',req.headers.authorization);
 if(!cookie){res.writeHead(503);return res.end(JSON.stringify({error:'Session limit'}));}
 res.setHeader('Set-Cookie',cookie);return res.end(JSON.stringify(actor));
 }
 if(req.method!=='GET'&&!(req.method==='POST'&&['/api/private/send','/api/private/nick','/api/private/connection'].includes(path))){res.writeHead(405,{'Allow':'GET'});return res.end(JSON.stringify({error:'Method not allowed'}));}
 if(['/api/private/me','/api/private/accounts','/api/private/status','/api/private/events','/api/private/users','/api/private/report','/api/private/radio','/api/private/send','/api/private/nick','/api/private/connection'].includes(path)){
 const key=process.env.ENGINE_API_KEY;
 if(!key||key.length<32){res.writeHead(503);return res.end(JSON.stringify({error:'API not configured'}));}
 const actor=req.headers.authorization&&req.headers.authorization!=='Bearer session'?authorize(req.headers.authorization,key,process.env.ENGINE_ACCOUNTS):sessions.get(req,key,process.env.ENGINE_ACCOUNTS);
 if(req.method==='POST'&&(!req.headers.authorization||req.headers.authorization==='Bearer session')&&!sameOrigin(req)){res.writeHead(403);return res.end(JSON.stringify({error:'Forbidden'}));}
 if(!actor){res.writeHead(401);return res.end(JSON.stringify({error:'Unauthorized'}));}
 if(path==='/api/private/me')return res.end(JSON.stringify(actor));
 if(path==='/api/private/accounts'){if(actor.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Insufficient permissions'}));}try{const accounts=JSON.parse(process.env.ENGINE_ACCOUNTS||'[]');if(!Array.isArray(accounts)||accounts.length>20)throw Error();return res.end(JSON.stringify({accounts:accounts.map(({name,role,sha256})=>({name,role,sha256}))}));}catch{res.writeHead(503);return res.end(JSON.stringify({error:'Invalid account configuration'}));}}
 if(!allowed(actor.role,path)){res.writeHead(403);return res.end(JSON.stringify({error:'Insufficient permissions'}));}
 if(['/api/private/send','/api/private/nick','/api/private/connection'].includes(path)){
 if(req.method!=='POST'){res.writeHead(405,{'Allow':'POST'});return res.end(JSON.stringify({error:'Method not allowed'}));}
 if(path==='/api/private/send'&&process.env.IRC_SEND_ENABLED!=='true'){res.writeHead(403);return res.end(JSON.stringify({error:'Sending disabled'}));}
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')){res.writeHead(415);return res.end(JSON.stringify({error:'JSON required'}));}
 try{
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>2048){res.writeHead(413);res.end(JSON.stringify({error:'Body too large'}));return;}chunks.push(chunk);}
 const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(path==='/api/private/connection'){if(!['connect','disconnect'].includes(body?.action)){res.writeHead(400);return res.end(JSON.stringify({error:'Invalid action'}));}if(body.action==='disconnect')gateway.stop();else if(gateway.status().state==='stopped')gateway=startGateway();monitor.log(body.action,gateway.status().state);monitor.sample(gateway.status());return res.end(JSON.stringify({ok:true,state:gateway.status().state}));}
 const result=path==='/api/private/nick'?gateway.changeNick(body?.nick):gateway.sendMessage(body?.message,body?.target);
 res.writeHead(result.status);return res.end(JSON.stringify(result));
 }catch{if(!res.headersSent)res.writeHead(400);return res.end(JSON.stringify({error:'Invalid request'}));}
 }
 if(path==='/api/private/radio'){const d=radio.status(),dj=djFromTopic(gateway.status().topic);return res.end(JSON.stringify({...d,current:{...d.current,dj:dj||d.current?.dj||'',djSource:dj?'irc-topic':d.current?.dj?'stream':null}}));}
 if(path==='/api/private/report')return res.end(JSON.stringify(monitor.report()));
 if(path==='/api/private/events'){
 const raw=new URL(req.url,'http://localhost').searchParams.get('after')||'0';
 if(!/^\d{1,15}$/.test(raw)){res.writeHead(400);return res.end(JSON.stringify({error:'Invalid cursor'}));}
 return res.end(JSON.stringify(gateway.events(Number(raw))));
 }
 if(path==='/api/private/users'){const {state,channel,users,userCount}=gateway.status();return res.end(JSON.stringify({state,channel,users,userCount}));}
 return res.end(JSON.stringify({service:'RadioCarousel Engine',version:'3.2.0',uptimeSeconds:Math.floor((Date.now()-started)/1000),irc:gateway.status(),profiles:extra.gateways.map(g=>g.status()),profileError:extra.error,privateEnabled:process.env.IRC_PRIVATE_ENABLED==='true',sendEnabled:process.env.IRC_SEND_ENABLED==='true',metadata:true,ircProbe:probe}));
 }
 if(['/','/health','/api/status'].includes(path))return res.end(JSON.stringify({service:'RadioCarousel Engine',version:'3.2.0',status:'online',uptimeSeconds:Math.floor((Date.now()-started)/1000),features:{health:true,irc:true,metadata:true},ircState:gateway.status().state}));
 res.writeHead(404);res.end(JSON.stringify({error:'Not found'}));
});
server.requestTimeout=10000;
server.headersTimeout=5000;
server.listen(Number(process.env.PORT||10000),'0.0.0.0');
