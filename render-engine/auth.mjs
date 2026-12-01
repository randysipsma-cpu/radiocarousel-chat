import {createHash,timingSafeEqual} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest();
export function authorize(header,key,raw='[]'){
 if(typeof header!=='string'||header.length>1024||!header.startsWith('Bearer '))return null;
 const value=header.slice(7);
 if(typeof key==='string'&&key.length>=32&&timingSafeEqual(digest(value),digest(key)))return {name:'recovery',role:'admin'};
 let accounts;try{accounts=JSON.parse(raw)}catch{return null}
 if(!Array.isArray(accounts)||accounts.length>20)return null;
 const split=value.indexOf(':');if(split<1)return null;
 const name=value.slice(0,split),secret=value.slice(split+1);
 if(!/^[a-zA-Z0-9_-]{1,40}$/.test(name)||secret.length<32)return null;
 const a=accounts.find(a=>a&&a.name===name);
 if(!a||!['admin','operator','viewer'].includes(a.role)||typeof a.sha256!=='string'||!/^[a-f0-9]{64}$/.test(a.sha256))return null;
 return timingSafeEqual(digest(secret),Buffer.from(a.sha256,'hex'))?{name,role:a.role}:null;
}
export function allowed(role,path){if(role==='admin')return true;if(role==='operator')return ['/api/private/status','/api/private/users','/api/private/events','/api/private/radio','/api/private/send','/api/private/report'].includes(path);return role==='viewer'&&['/api/private/status','/api/private/users','/api/private/radio','/api/private/report'].includes(path)}
