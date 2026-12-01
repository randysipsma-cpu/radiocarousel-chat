import http from 'node:http';
const started=Date.now();
const server=http.createServer((req,res)=>{
 res.setHeader('Content-Type','application/json; charset=utf-8');
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 const path=req.url.split('?')[0];
 if(req.method!=='GET'){res.writeHead(405,{'Allow':'GET'});return res.end(JSON.stringify({error:'Method not allowed'}));}
 if(['/','/health','/api/status'].includes(path))return res.end(JSON.stringify({service:'RadioCarousel Engine',version:'1.0.0',status:'online',uptimeSeconds:Math.floor((Date.now()-started)/1000),features:{health:true,irc:false,metadata:false}}));
 res.writeHead(404);res.end(JSON.stringify({error:'Not found'}));
});
server.requestTimeout=10000;
server.headersTimeout=5000;
server.listen(Number(process.env.PORT||10000),'0.0.0.0');
