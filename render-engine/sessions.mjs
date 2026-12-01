import {randomBytes,createHash} from 'node:crypto';
import {authorize} from './auth.mjs';
export function createSessions(clock=Date.now){
 const store=new Map(),hash=s=>createHash('sha256').update(s).digest('hex');
 const id=req=>/(?:^|;\s*)__Host-rc_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
 const cookie=(v,age)=>'__Host-rc_session='+v+'; Path=/; Secure; HttpOnly; SameSite=Strict'+(age==null?'':'; Max-Age='+age);
 function revoke(req){const v=id(req);if(v)store.delete(hash(v));return cookie('',0)}
 function login(req,actor,remember,credential){
 for(const [k,s] of store)if(s.expires<=clock())store.delete(k);
 revoke(req);if(store.size>=500)return null;
 const v=randomBytes(32).toString('hex'),age=remember?2592000:43200;
 store.set(hash(v),{actor,credential,expires:clock()+age*1000});return cookie(v,remember?age:null);
 }
 function get(req,key,raw){const v=id(req);if(!v)return null;const k=hash(v),s=store.get(k);if(!s)return null;if(s.expires<=clock()){store.delete(k);return null}const a=authorize(s.credential,key,raw);if(!a){store.delete(k);return null}return a}
 return {login,get,revoke};
}
export function sameOrigin(req){const origin=req.headers.origin;return typeof origin==='string'&&origin==='https://radiocarousel-engine.onrender.com'}
