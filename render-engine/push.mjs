import {createHash} from 'node:crypto';
export function matchesMention(message,names=['Randy','Randy_Mobiel']){
 const words=String(message||'').replace(/\x03\d{0,2}(?:,\d{1,2})?/g,'').replace(/[\x00-\x1f\x7f]/g,'').toLowerCase().match(/[\p{L}\p{N}_-]+/gu)||[];
 return names.some(n=>words.includes(n.toLowerCase()));
}
export function createPush({send,publicKey='',enabled=false}={}){
 const subscriptions=new Map();
 function subscribe(actor,body){
 if(actor.name!=='Randy'||actor.role!=='admin')return false;
 const s=body?.subscription;let u;try{u=new URL(s.endpoint)}catch{return false}
 if(u.protocol!=='https:'||u.port||u.username||u.password||!['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com'].some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))return false;
 if(!/^[A-Za-z0-9_-]{87}$/.test(s.keys?.p256dh||'')||!/^[A-Za-z0-9_-]{22}$/.test(s.keys?.auth||''))return false;
 const id=createHash('sha256').update(s.endpoint).digest('hex');
 if(!subscriptions.has(id)&&subscriptions.size>=10)return false;
 subscriptions.set(id,{subscription:{endpoint:s.endpoint,keys:s.keys},mentions:body.mentions!==false,private:body.private!==false});return true;
 }
 function unsubscribe(actor,endpoint){if(actor.name!=='Randy'||actor.role!=='admin'||typeof endpoint!=='string')return false;return subscriptions.delete(createHash('sha256').update(endpoint).digest('hex'))}
 async function event(e,nick){if(!enabled||!e||e.nick?.toLowerCase()===nick?.toLowerCase())return;const pm=e.type==='private',mention=e.type==='message'&&matchesMention(e.text,['Randy','Randy_Mobiel',nick||'Randy']);if(!pm&&!mention)return;
 for(const [id,s] of subscriptions){if(pm?!s.private:!s.mentions)continue;try{await send(s.subscription,JSON.stringify({title:pm?'Nieuw privébericht':'Iemand noemt je in de chat',body:pm?'Open RadioCarousel om je bericht te lezen.':String(e.nick||'Chatgebruiker')+' noemt je in #radiocarousel',tag:e.id,url:'/app?view=%2Fchat'}))}catch(err){if([404,410].includes(err.statusCode))subscriptions.delete(id)}}
 }
 return {subscribe,unsubscribe,event,publicKey,enabled};
}
