import {createHash} from 'node:crypto';
export function matchesMention(message,names=['Randy','Randy_Mobiel']){
 const words=String(message||'').replace(/\x03\d{0,2}(?:,\d{1,2})?/g,'').replace(/[\x00-\x1f\x7f]/g,'').toLowerCase().match(/[\p{L}\p{N}_-]+/gu)||[];
 return names.some(n=>words.includes(n.toLowerCase()));
}
export function createPush({send,publicKey='',enabled=false}={}){
 const subscriptions=new Map(),seen=new Set(),history=[];let lastTest=0;
 function record(type,ok){history.unshift({type,ok,at:new Date().toISOString()});history.splice(50)}
 function status(){return {history:history.slice(),count:subscriptions.size}}
 async function test(actor){if(actor?.name!=='Randy'||actor.role!=='admin'||!enabled||Date.now()-lastTest<30000||!subscriptions.size)return false;lastTest=Date.now();let ok=false;for(const s of subscriptions.values()){try{await send(s.subscription,JSON.stringify({title:'RadioCarousel testmelding',body:'Je pushmeldingen werken.',tag:'rc-test',url:'/app?view=%2Fchat'}));ok=true}catch{}}record('test',ok);return ok}

 function subscribe(actor,body){
 if(actor.name!=='Randy'||actor.role!=='admin')return false;
 const s=body?.subscription;let u;try{u=new URL(s.endpoint)}catch{return false}
 if(u.protocol!=='https:'||u.port||u.username||u.password||!['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com'].some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))return false;
 if(!/^[A-Za-z0-9_-]{87}$/.test(s.keys?.p256dh||'')||!/^[A-Za-z0-9_-]{22}$/.test(s.keys?.auth||''))return false;
 const id=createHash('sha256').update(s.endpoint).digest('hex');
 if(!subscriptions.has(id)&&subscriptions.size>=10)return false;
 subscriptions.set(id,{subscription:{endpoint:s.endpoint,keys:s.keys},mentions:body.mentions!==false,private:body.private!==false,names:Array.isArray(body.names)?body.names.filter(n=>typeof n==='string'&&/^[\p{L}\p{N}_-]{1,32}$/u.test(n)).slice(0,10):[]});return true;
 }
 function unsubscribe(actor,endpoint){if(actor.name!=='Randy'||actor.role!=='admin'||typeof endpoint!=='string')return false;return subscriptions.delete(createHash('sha256').update(endpoint).digest('hex'))}
 async function event(e,nick){if(!enabled||!e||e.nick?.toLowerCase()===nick?.toLowerCase())return;const pm=e.type==='private';if(!pm&&e.type!=='message')return;const key=JSON.stringify([e.seq,e.timestamp,e.type,e.nick,e.text]);if(seen.has(key))return;seen.add(key);if(seen.size>1000)seen.delete(seen.values().next().value);
 for(const [id,s] of subscriptions){if(pm?!s.private:!s.mentions||!matchesMention(e.text,['Randy','Randy_Mobiel',nick||'Randy',...(s.names||[])]))continue;try{await send(s.subscription,JSON.stringify({title:(pm?'Privébericht van ':'')+String(e.nick||'Chatgebruiker').replace(/[\x00-\x1f\x7f]/g,'').slice(0,60)+(pm?'':' · #radiocarousel'),body:String(e.text||'').replace(/\x03\d{0,2}(?:,\d{1,2})?/g,'').replace(/\x04[0-9a-f]{6}(?:,[0-9a-f]{6})?/gi,'').replace(/[\x00-\x1f\x7f]/g,'').slice(0,350)||'Open RadioCarousel om je bericht te lezen.',tag:'rc-'+createHash('sha256').update(key).digest('hex').slice(0,24),url:'/app?view=%2Fchat'}));record(pm?'private':'mention',true)}catch(err){record(pm?'private':'mention',false);if([404,410].includes(err.statusCode))subscriptions.delete(id)}}
 }
 return {subscribe,unsubscribe,event,test,status,publicKey,enabled};
}
