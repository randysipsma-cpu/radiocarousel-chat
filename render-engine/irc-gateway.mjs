import tls from 'node:tls';
import { randomUUID } from 'node:crypto';
export function startGateway(profile={}){
 const host=profile.host||'irc.chattersnet.nl', channel=profile.channel||'#radiocarousel';
 const primary=host==='irc.chattersnet.nl'&&channel==='#radiocarousel';
 const configuredNick=profile.nick||process.env.IRC_NICKNAME||'Randy_Mobiel';
 let nick=/^[A-Za-z_][A-Za-z0-9_-]{0,19}$/.test(configuredNick)?configuredNick:'Randy_Mobiel', requestedNick=null, nickTimer=null;
 const nsPassword=primary?(process.env.IRC_NICKSERV_PASSWORD||''):'';
 const nsAccount=primary?(process.env.IRC_NICKSERV_ACCOUNT||''):'';
 const nsValid=!!nsPassword && /^[^\s\x00-\x1f\x7f]{1,200}$/.test(nsPassword) && (!nsAccount||/^[A-Za-z0-9_-]{1,40}$/.test(nsAccount));
 let nickServState=nsPassword?(nsValid?'waiting':'invalid_configuration'):'disabled';
 let state='connecting', attempts=0, lastError=null, received=0, users=new Set(), pending=null, retry=null, socket, stopped=false;
 const epoch=randomUUID(), events=[], seen=new Set();
 let lastSend=0, sent=0, away=false, awayTimer=null, fallbackUsed=false;
 const fallback=process.env.IRC_FALLBACK_NICK||'';
 const awayMinutes=Number(process.env.IRC_AWAY_MINUTES||0);
 const roles=new Map();
 function touch(){clearTimeout(awayTimer);if(away&&socket?.writable){socket.write('AWAY\r\n');away=false;}if(awayMinutes>=1&&awayMinutes<=1440)awayTimer=setTimeout(()=>{if(state==='joined'&&socket?.writable){socket.write('AWAY :Automatisch afwezig\r\n');away=true;}},awayMinutes*60000);}

 let topic='';
 let seq=0, lastConnected=null, lastDisconnected=null, lastMessage=null, reconnects=0;
 function record(type,nick,text='',messageId=''){
 if(messageId&&seen.has(messageId))return false;
 if(messageId){seen.add(messageId);if(seen.size>1000)seen.delete(seen.values().next().value);}
 events.push({id:epoch+':'+(++seq),seq,type,nick,text:text.slice(0,2048),timestamp:new Date().toISOString()});
 if(events.length>200)events.shift();
 return true;
 }
 const fold=s=>s.toLowerCase().replace(/[\[\]\\^]/g,c=>({'[':'{',']':'}','\\':'|','^':'~'})[c]);
 const same=(a,b)=>fold(a||'')===fold(b||'');
 const remove=n=>{roles.delete(n);for(const u of users)if(same(u,n))users.delete(u);if(pending)for(const u of pending)if(same(u,n))pending.delete(u);};
 function connect(){
 if(stopped)return;
 topic='';state='connecting'; nickServState=nsPassword?(nsValid?'waiting':'invalid_configuration'):'disabled'; users.clear();roles.clear();pending=null;
 let buffer='', registered=false, joined=false;
 socket=tls.connect({host,port:6697,servername:host,rejectUnauthorized:true});
 const s=socket;
 const send=line=>{if(!s.destroyed)s.write(line+'\r\n');};
 const deadline=setTimeout(()=>{lastError='registration_timeout';s.destroy();},30000);
 s.setTimeout(300000,()=>{lastError='idle_timeout';s.destroy();});
 s.on('secureConnect',()=>{state='registering';send('NICK '+nick);send('USER rctest 0 * :RadioCarousel test gateway');});
 s.setEncoding('utf8');
 s.on('data',chunk=>{
 buffer+=chunk;if(buffer.length>65536){lastError='buffer_limit';s.destroy();return;}
 let i;while((i=buffer.indexOf('\n'))>=0){
 const line=buffer.slice(0,i).replace(/\r$/,'');buffer=buffer.slice(i+1);
 if(line.startsWith('PING ')){send('PONG '+line.slice(5));continue;}
 const tagEnd=line.startsWith('@')?line.indexOf(' '):-1;
 const tags=tagEnd>0?line.slice(1,tagEnd).split(';'):[];
 const messageId=tags.find(t=>t.startsWith('msgid='))?.slice(6)||'';
 const raw=tagEnd>0?line.slice(tagEnd+1):line;
 const m=raw.match(/^(?::([^ ]+) )?([^ ]+)(?: (.*))?$/);if(!m)continue;
 const [,prefix,cmd,rest='']=m;const args=rest.split(' ');const who=(prefix||'').split('!')[0];
 if(cmd==='001'&&!registered){registered=true;if(nsValid&&!fallbackUsed){send('PRIVMSG NickServ :IDENTIFY '+(nsAccount?nsAccount+' ':'')+nsPassword);nickServState='submitted_unverified';}send('JOIN '+channel);}
 if(cmd==='JOIN'&&same(args[0].replace(/^:/,''),channel)){users.add(who);if(joined)record('join',who);if(pending)pending.add(who);if(same(who,nick)){joined=true;lastConnected=new Date().toISOString();state='joined';attempts=0;lastError=null;clearTimeout(deadline);touch();console.log('IRC_GATEWAY_JOINED '+channel);}}
 if(cmd==='332'&&same(args[1],channel)||cmd==='TOPIC'&&same(args[0],channel)){const pos=rest.indexOf(' :');topic=pos<0?'':rest.slice(pos+2).slice(0,2048);}
 if(cmd==='331'&&same(args[1],channel))topic='';
 if(cmd==='353'&&same(args[2],channel)){pending??=new Set();for(const n of rest.split(' :').slice(1).join(' :').split(' ')){const clean=n.replace(/^[@+%&~]+/,'');if(clean&&pending.size<5000){pending.add(clean);roles.set(clean,n.slice(0,n.length-clean.length));}}}
 if(cmd==='366'&&same(args[1],channel)&&pending){users=pending;pending=null;}
 if(cmd==='PART'&&same(args[0],channel)||cmd==='QUIT'){if([...users,...(pending||[])].some(u=>same(u,who)))record(cmd.toLowerCase(),who);remove(who);if(same(who,nick))s.destroy();}
 if(cmd==='KICK'&&same(args[0],channel)){remove(args[1]);if(same(args[1],nick)){lastError='kicked';s.destroy();}}
 if(cmd==='NICK'){const nextName=args[0].replace(/^:/,'');if(roles.has(who)){roles.set(nextName,roles.get(who));roles.delete(who);}if(same(who,nick)){nick=args[0].replace(/^:/,'');requestedNick=null;clearTimeout(nickTimer);lastError=null;}const present=[...users,...(pending||[])].some(u=>same(u,who));remove(who);if(present){const next=args[0].replace(/^:/,'');users.add(next);if(pending)pending.add(next);record('nick',who,next);}}
 if(cmd==='PRIVMSG'&&joined&&same(args[0],nick)&&primary&&process.env.IRC_PRIVATE_ENABLED==='true'&&!same(who,'NickServ')){const pos=rest.indexOf(' :');if(pos>=0)record('private',who,rest.slice(pos+2),messageId);}
 if(cmd==='PRIVMSG'&&joined&&same(args[0],channel)){const pos=rest.indexOf(' :');if(pos>=0&&record('message',who,rest.slice(pos+2),messageId)){received++;lastMessage=new Date().toISOString();} }
 if(joined&&['432','433','436','437'].includes(cmd)){requestedNick=null;clearTimeout(nickTimer);lastError='Nickname rejected: '+cmd;continue;}
 if(!registered&&primary&&!fallbackUsed&&['433','436'].includes(cmd)&&/^[A-Za-z_][A-Za-z0-9_-]{0,19}$/.test(fallback)&&!same(fallback,nick)){fallbackUsed=true;nick=fallback;send('NICK '+nick);continue;}
 if(['432','433','436','471','473','474','475','477'].includes(cmd)){lastError='IRC_'+cmd;s.destroy();}
 }
 });
 s.on('error',e=>{lastError=e.code||'socket_error';});
 s.once('close',()=>{clearTimeout(deadline);clearTimeout(nickTimer);clearTimeout(awayTimer);away=false;requestedNick=null;users.clear();pending=null;topic='';if(stopped)return;state='reconnecting';lastDisconnected=new Date().toISOString();reconnects++;attempts++;const delay=Math.min(300000,5000*2**Math.min(attempts-1,6));console.log('IRC_GATEWAY_RECONNECT '+JSON.stringify({error:lastError,delay}));retry=setTimeout(connect,delay);});
 }
 connect();
 return {changeNick:(value)=>{
 if(typeof value!=='string'||!/^[A-Za-z_][A-Za-z0-9_-]{0,19}$/.test(value))return {status:400,error:'Invalid nickname'};
 if(state!=='joined'||!socket?.writable)return {status:503,error:'IRC unavailable'};
 if(requestedNick)return {status:429,error:'Nickname change pending'};
 if(value===nick)return {status:200,ok:true};
 requestedNick=value;socket.write('NICK '+value+'\r\n');nickTimer=setTimeout(()=>{requestedNick=null;lastError='Nickname confirmation timeout';},15000);return {status:202,ok:true};
 },sendMessage:(message,target=channel)=>{
 if(target!==channel&&(!primary||process.env.IRC_PRIVATE_ENABLED!=='true'||typeof target!=='string'||!/^[A-Za-z_][A-Za-z0-9_-]{0,19}$/.test(target)||/^(nickserv|chanserv|operserv|memoserv|botserv|hostserv)$/i.test(target)))return {status:403,error:'Private target not allowed'};
 if(!primary||process.env.IRC_SEND_ENABLED!=='true')return {ok:false,status:403,error:'Sending disabled'};
 if(typeof message!=='string'||!message.trim()||/[\x00-\x1f\x7f]/.test(message)||Buffer.byteLength(message)>350)return {ok:false,status:400,error:'Invalid message'};
 if(state!=='joined'||!socket||socket.destroyed||!socket.writable)return {ok:false,status:503,error:'IRC unavailable'};
 if(Date.now()-lastSend<3000)return {ok:false,status:429,error:'Rate limit'};
 if(socket.writableLength>4096)return {ok:false,status:503,error:'IRC busy'};
 lastSend=Date.now();touch();socket.write('PRIVMSG '+target+' :'+message+'\r\n');sent++;return {ok:true,status:202};
 },events:(after=0)=>({epoch,oldest:events[0]?.seq??seq+1,latest:seq,events:events.filter(e=>e.seq>after)}),status:()=>({topic,sent,lastConnected,lastDisconnected,lastMessage,reconnects,bufferSize:events.length,state,host,channel,nick,away,fallbackUsed,roles:[...users].map(n=>({nick:n,prefix:roles.get(n)||''})),requestedNick,nickServState,configuredNick,received,userCount:users.size,users:[...users].sort(),lastError,attempts}),stop:()=>{stopped=true;clearTimeout(retry);clearTimeout(awayTimer);socket?.destroy();state='stopped';}};
}
