export const STREAM='https://cast.accessweb.be:3245/stream';
export const META='https://cast.accessweb.be:3245/status-json.xsl';
const clean=v=>typeof v==='string'?v.trim().slice(0,300):'';
const number=v=>v!==null&&v!==''&&v!==undefined&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
export function parseMetadata(data){
 const raw=data?.icestats?.source;
 const s=Array.isArray(raw)?raw.find(x=>{try{return new URL(x.listenurl).pathname==='/stream'}catch{return false}}):raw;
 if(!s||typeof s!=='object')return null;
 const song=clean(s.title)||clean(s.yp_currently_playing);
 const split=song.indexOf(' - ');
 return {song,artist:clean(s.artist)||(split>=0?song.slice(0,split):''),title:split>=0?song.slice(split+3):song,dj:clean(s.dj),bitrate:number(s.bitrate),listeners:number(s.listeners),contentType:clean(s.server_type)};
}
export function createRadio(fetcher=fetch){
 let current=null,history=[],updated=null,error=null,busy=false;
 async function refresh(){if(busy)return;busy=true;try{const r=await fetcher(META,{redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();const reader=r.body.getReader();let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>262144)throw Error();chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}const parsed=parseMetadata(JSON.parse(Buffer.concat(chunks).toString('utf8')));if(!parsed)throw Error();if(parsed.song&&parsed.song!==history[0]?.song){history.unshift({song:parsed.song,at:new Date().toISOString()});history=history.slice(0,100)}current=parsed;updated=new Date().toISOString();error=null}catch{error='Metadata niet beschikbaar'}finally{busy=false}}
 return {refresh,status:()=>({stream:STREAM,current,history,updated,error})};
}

export function djFromTopic(topic){return (String(topic||'').replace(/\x03\d{0,2}(?:,\d{1,2})?/g,'').replace(/[\x00-\x1f\x7f]/g,'').split(/::|✥|❖|♦|♢/).find(p=>/Huidige\s+DJ\s*:/i.test(p))?.match(/Huidige\s+DJ\s*:\s*(.+)/i)?.[1]||'').replace(/[\u2600-\u27bf]/g,'').trim().slice(0,70)}
