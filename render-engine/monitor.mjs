export function createMonitor(clock=Date.now){
 const samples=[],audit=[];let previous='';
 function log(action,state){audit.push({at:clock(),action,state});if(audit.length>300)audit.shift()}
 function sample(s){const at=clock();samples.push({at,state:s.state,users:s.userCount,reconnects:s.reconnects});while(samples.length>1441||samples[0].at<at-86400000)samples.shift();const k=s.state+'/'+s.reconnects;if(k!==previous){log('connection',s.state);previous=k}}
 function report(){const now=clock(),recent=samples.filter(s=>s.at>=now-86400000);let observed=0,joined=0;for(let i=1;i<recent.length;i++){const gap=recent[i].at-recent[i-1].at;if(gap>0&&gap<=90000){observed+=gap;if(recent[i-1].state==='joined'&&recent[i].state==='joined')joined+=gap}}return {windowHours:24,observedSeconds:Math.floor(observed/1000),unknownSeconds:86400-Math.floor(observed/1000),joinedPercent:observed?Math.round(joined/observed*10000)/100:null,samples:recent,audit:[...audit],memoryBytes:process.memoryUsage().rss}}
 return {sample,report,log};
}
