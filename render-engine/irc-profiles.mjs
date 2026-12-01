import { startGateway } from './irc-gateway.mjs';
export function parseProfiles(raw='[]'){
 const data=JSON.parse(raw);
 if(!Array.isArray(data)||data.length>4)throw Error('Maximum four additional profiles');
 const seen=new Set(['irc.chattersnet.nl/#radiocarousel']);
 return data.map(p=>{
 if(!p||typeof p.host!=='string'||p.host.length>253||!/^irc\.[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(p.host)||!/^#[A-Za-z0-9_-]{1,40}$/.test(p.channel)||! /^[A-Za-z_][A-Za-z0-9_-]{0,19}$/.test(p.nick))throw Error('Invalid IRC profile');
 const host=p.host.toLowerCase(),key=host+'/'+p.channel.toLowerCase();
 if(seen.has(key))throw Error('Duplicate profile');seen.add(key);
 return {host,channel:p.channel,nick:p.nick};
 });
}
export function startAdditionalGateways(raw){
 try{return {gateways:parseProfiles(raw).map(p=>startGateway(p)),error:null};}
 catch{return {gateways:[],error:'Invalid IRC_EXTRA_PROFILES configuration'};}
}
