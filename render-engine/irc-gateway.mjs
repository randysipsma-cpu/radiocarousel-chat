import tls from 'node:tls';
export function startGateway(){
 const host='irc.chattersnet.nl', channel='#radiocarousel', nick='RCtest21';
 let state='connecting', attempts=0, lastError=null, received=0, users=new Set(), pending=null, retry=null, socket, stopped=false;
 const fold=s=>s.toLowerCase().replace(/[\[\]\\^]/g,c=>({'[':'{',']':'}','\\':'|','^':'~'})[c]);
 const same=(a,b)=>fold(a||'')===fold(b||'');
 const remove=n=>{for(const u of users)if(same(u,n))users.delete(u);if(pending)for(const u of pending)if(same(u,n))pending.delete(u);};
 function connect(){
 if(stopped)return;
 state='connecting'; users.clear();pending=null;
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
 const m=line.match(/^(?::([^ ]+) )?([^ ]+)(?: (.*))?$/);if(!m)continue;
 const [,prefix,cmd,rest='']=m;const args=rest.split(' ');const who=(prefix||'').split('!')[0];
 if(cmd==='001'&&!registered){registered=true;send('JOIN '+channel);}
 if(cmd==='JOIN'&&same(args[0].replace(/^:/,''),channel)){users.add(who);if(pending)pending.add(who);if(same(who,nick)){joined=true;state='joined';attempts=0;lastError=null;clearTimeout(deadline);console.log('IRC_GATEWAY_JOINED '+channel);}}
 if(cmd==='353'&&same(args[2],channel)){pending??=new Set();for(const n of rest.split(' :').slice(1).join(' :').split(' ')){const clean=n.replace(/^[@+%&~]+/,'');if(clean&&pending.size<5000)pending.add(clean);}}
 if(cmd==='366'&&same(args[1],channel)&&pending){users=pending;pending=null;}
 if(cmd==='PART'&&same(args[0],channel)||cmd==='QUIT'){remove(who);if(same(who,nick))s.destroy();}
 if(cmd==='KICK'&&same(args[0],channel)){remove(args[1]);if(same(args[1],nick)){lastError='kicked';s.destroy();}}
 if(cmd==='NICK'){const present=[...users].some(u=>same(u,who));remove(who);if(present)users.add(args[0].replace(/^:/,''));}
 if(cmd==='PRIVMSG'&&joined&&same(args[0],channel)){received++; }
 if(['432','433','436','471','473','474','475','477'].includes(cmd)){lastError='IRC_'+cmd;s.destroy();}
 }
 });
 s.on('error',e=>{lastError=e.code||'socket_error';});
 s.once('close',()=>{clearTimeout(deadline);users.clear();pending=null;if(stopped)return;state='reconnecting';attempts++;const delay=Math.min(300000,5000*2**Math.min(attempts-1,6));console.log('IRC_GATEWAY_RECONNECT '+JSON.stringify({error:lastError,delay}));retry=setTimeout(connect,delay);});
 }
 connect();
 return {status:()=>({state,channel,nick,received,userCount:users.size,users:[...users].sort(),lastError,attempts}),stop:()=>{stopped=true;clearTimeout(retry);socket?.destroy();state='stopped';}};
}
