import tls from 'node:tls';
export function probeIRC(){
 return new Promise(resolve=>{
 const host='irc.chattersnet.nl', port=6697;
 const start=Date.now();
 let done=false;
 const socket=tls.connect({host,port,servername:host,rejectUnauthorized:true});
 const finish=(ok,error)=>{if(done)return;done=true;clearTimeout(timer);socket.destroy();resolve({host,port,channel:'#radiocarousel',tls:ok,elapsedMs:Date.now()-start,...(error?{error}: {})});};
 const timer=setTimeout(()=>finish(false,'timeout'),8000);
 socket.once('secureConnect',()=>finish(true));
 socket.once('error',e=>finish(false,e.code||'connection_failed'));
 socket.once('close',()=>finish(false,'closed'));
 });
}
