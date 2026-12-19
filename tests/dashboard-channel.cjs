const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 const w=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://example.test/',runScripts:'outside-only'}).window;
 let now=Date.now();
 w.Date.now=()=>now;
 w.sessionStorage.setItem('bamco-functional.auth.v1',JSON.stringify({access_token:'test-access',refresh_token:'fixture-refresh',until:now+70000,deadline:now+3600000}));
 w.fetch=async url=>({ok:true,json:async()=>url.includes('refresh_token')
  ?{access_token:'fresh',refresh_token:'next',expires_in:3600}
  :{id:'viewer',grants:['active','results']}});
 w.eval(fs.readFileSync('portal.js','utf8'));
 const portal=w.BAMCO_PORTAL;
 await portal.start(()=>{},'en');
 assert.equal(portal.user.id,'viewer');
 const sockets=[],states=[],updates=[],timers=new Set();
 // Ignore the unrelated, hour-long session expiry timers renewed alongside the token.
 w.setInterval=w.setTimeout=(fn,delay)=>{const job={fn,delay};if(delay<60000)timers.add(job);return job};
 w.clearInterval=w.clearTimeout=job=>timers.delete(job);
 const next=()=>{assert.equal(timers.size,1);return [...timers][0]};
 const fire=async()=>{const job=next();timers.delete(job);job.fn();await tick()};
 w.WebSocket=class {
  constructor(url){this.url=url;this.sent=[];sockets.push(this)}
  close(){this.closed=true}
  send(data){this.sent.push(JSON.parse(data))}
  receive(event,payload,ref,topic=this.sent[0].topic){this.onmessage({data:JSON.stringify({event,payload,ref,topic})})}
 };
 const id='12345678-1111-4444-8111-000000000000';
 const watch=()=>portal.watchAssessment(id,n=>updates.push(n),connected=>states.push(connected));
 const stop=watch();
 assert.equal(typeof stop,'function');await tick();
 const ws=sockets[0];
 assert.match(ws.url,/^wss:.*\/realtime\/v1\/websocket\?apikey=.+&vsn=1\.0\.0$/);
 assert(!ws.url.includes('test-access'));
 ws.onopen();
 const join=ws.sent[0];
 assert.equal(join.topic,'realtime:bamco-case:'+id);
 assert.equal(join.event,'phx_join');assert.equal(join.payload.config.private,true);
 assert.equal(join.payload.access_token,'test-access');
 const vote={event:'revision',payload:{revision:7}};
 ws.receive('broadcast',vote);
 ws.receive('phx_reply',{status:'ok'},join.ref);
 ws.receive('broadcast',vote,null,'realtime:bamco-case:other');
 ws.receive('broadcast',{event:'revision',payload:{revision:'7'}});
 ws.receive('broadcast',vote);
 assert.deepEqual(states,[true]);assert.deepEqual(updates,[7]);
 const pulse=next().fn;
 now+=20000;await pulse();
 assert.equal(ws.sent[1].event,'heartbeat');
 assert.equal(ws.sent[2].event,'access_token');
 assert.deepEqual(ws.sent[2].payload,{access_token:'fresh'});
 ws.receive('phx_reply',{status:'ok'},ws.sent[1].ref,'phoenix');
 await pulse();assert(!ws.closed);
 await pulse();assert(ws.closed);assert.deepEqual(states,[true,false]);
 const delay=next().delay;
 await fire();assert.equal(sockets.length,2);
 await fire();assert(sockets[1].closed);assert(next().delay>delay);
 await fire();assert.equal(sockets.length,3);
 w.document.dispatchEvent(new w.Event('bamco:session-expired'));
 assert(sockets[2].closed);assert.equal(timers.size,0);
 stop();watch()();await tick();
 assert.equal(sockets.length,3);assert.equal(timers.size,0);
 w.WebSocket=undefined;watch()();assert.equal(timers.size,0);
 w.close();
 console.log('PASS authenticated dashboard channel, revision validation, refresh, heartbeat, timeout, reconnect and cleanup.');
})().catch(err=>{console.error(err);process.exit(1)});
