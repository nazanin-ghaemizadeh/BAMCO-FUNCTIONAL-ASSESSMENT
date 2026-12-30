(function(root){
'use strict';
// Bounded walk search. Each splice is a trip returning to the same city,
// so all intermediate candidates retain their original endpoints.
const keys=['offroad','hot','mountain','rural','urban'];
const labels=['خارج‌جاده/مسیر خاکی','جاده گرمسیری','جاده کوهستانی','جاده برون‌شهری','شهری'];
const defaults={maxOverrun:5,maxPasses:4,maxTypes:3,minUrban:100,mix:true,continuous:true,reverse:true,combined:true,allowShortfall:false,splitUrban:true,splitOther:false};
const eps=1e-7, round=n=>Math.round(n*1000)/1000, city=v=>String(v||'').trim().replace(/\s+/g,' ');
const sum=a=>a.reduce((s,n)=>s+n,0),empty=()=>[0,0,0,0,0];
const fail=message=>{throw Error(message)};
function solve({target,profile,startCity,endCity,catalog,limits}){
 const cfg={...defaults,...limits}, start=city(startCity), end=city(endCity);
 target=Number(target);
 if(!Number.isFinite(target)||target<=0||target>200000||!start||!end)fail('پیمایش هدف و شهر شروع و پایان را مشخص کنید.');
 const cap=keys.map(k=>Number(profile?.[k]?.cap)),share=keys.map(k=>Number(profile?.[k]?.share));
 if(cap.some(n=>!Number.isInteger(n)||n<=0)||share.some(n=>!Number.isFinite(n)||n<0)||Math.abs(sum(share)-100)>eps)fail('سهم و سقف روزانه مسیرها را بررسی کنید.');
 if(!Number.isInteger(cfg.maxPasses)||cfg.maxPasses<1||cfg.maxPasses>365||!Number.isInteger(cfg.maxTypes)||cfg.maxTypes<1||cfg.maxTypes>5||!Number.isFinite(cfg.minUrban)||cfg.minUrban<0||!Number.isFinite(cfg.maxOverrun)||cfg.maxOverrun<0)fail('محدودیت‌های برنامه مسیر معتبر نیست.');
 const need=share.map(p=>target*p/100),maxExtra=target*cfg.maxOverrun/100;
 const floor=Math.max(.001,cfg.minUrban),urban=4;
 if(need[urban]&&floor>cap[urban])fail('حداقل پیمایش شهری از سقف روزانه بیشتر است.');
 const graph=new Map(),loops=new Map(),arcs=[],available=empty(),ids=new Set();
 function add(table,key,arc){if(!table.has(key))table.set(key,[]);table.get(key).push(arc)}
 for(const row of catalog||[]){
  const t=keys.indexOf(row.routeId),km=Number(row.km),a=city(row.origin),b=city(row.destination);
  if(row.active===false||!need[t]||row.id==null||ids.has(row.id)||!a||!b||!Number.isFinite(km)||km<.001)continue;
  const loop=t===urban&&a===b;
  if((t===urban?(!loop||!cfg.splitUrban):!cfg.splitOther)&&km>cap[t]+eps)continue;
  ids.add(row.id);
  const x={a,b,t,km:round(km),row,id:ids.size-1,reverse:false};
  available[t]+=x.km*cfg.maxPasses;
  if(loop){add(loops,a,x);continue}
  add(graph,a,x);arcs.push(x);
  if(a!==b&&row.bidirectional!==false&&cfg.reverse){
   const y={...x,a:b,b:a,reverse:true,back:x};x.back=y;add(graph,b,y);arcs.push(y);
  }
 }
 for(let t=0;t<5;t++)if(need[t]&&(!available[t]||(!cfg.allowShortfall&&available[t]+eps<need[t])))fail('مسافت مسیرهای مجاز «'+labels[t]+'» با سقف روزانه و تعداد عبور فعلی کافی نیست.');
 const passOK=(counts,path)=>{
  const updated=counts.slice();
  for(const x of path)if(++updated[x.id]>cfg.maxPasses)return null;
  return updated;
 };
 const excess=d=>Math.max(0,d[0]-need[0])+Math.max(0,d[1]-need[1])+Math.max(0,d[2]-need[2])+Math.max(0,d[3]-need[3])+Math.max(0,d[4]-need[4]);
 function makeTrip(path){
  const d=empty();
  for(const x of path)d[x.t]+=x.km;
  const usages=new Map();
  for(const x of path)usages.set(x.id,(usages.get(x.id)||0)+1);
  return {path,d,km:sum(d),usages:[...usages]};
 }
 const blank={path:[],d:empty(),counts:new Uint16Array(ids.size),extra:0};
 function append(state,trip,pos,relaxed=false){
  const d=state.d.map((v,i)=>v+trip.d[i]),extra=excess(d);
  if((relaxed?sum(d)-target:extra)>maxExtra+eps)return;
  const counts=passOK(state.counts,trip.path);
  if(counts)return {path:state.path.slice(0,pos).concat(trip.path,state.path.slice(pos)),d,counts,extra};
 }
 // Seed with simple paths, including a zero-length circuit. Avoid exponential
 // exploration of distant detours by enumerating shortest prefixes first.
 const cache=new Map();
 function bases(relaxed,free){
  if(free){
   // Continuity may be relaxed between roads, but the specified start
   // and end still bind the first and last bank legs.
   const anchors=[];
   const ends=arcs.filter(x=>x.b===end);
   for(const x of graph.get(start)||[])for(const y of ends){
    const s=append(blank,makeTrip([x,y]),0,relaxed);
    if(s)anchors.push(s);
    if(anchors.length>=width)return anchors;
   }
   return anchors;
  }
  if(start===end)return [blank];
  const found=[],queue=[{a:start,path:[],km:0}],visits=new Map();
  while(queue.length&&found.length<30){
   queue.sort((a,b)=>b.km-a.km);
   const item=queue.pop();
   if(item.a===end){const s=append(blank,makeTrip(item.path),0,relaxed);if(s)found.push(s);continue}
   const n=visits.get(item.a)||0;if(n>=24)continue;visits.set(item.a,n+1);
   for(const x of graph.get(item.a)||[]){
    if(item.path.some(y=>y.a===x.b)||x.a===x.b||item.km+x.km>target+maxExtra+eps)continue;
    queue.push({a:x.b,path:item.path.concat(x),km:item.km+x.km});
   }
  }
  return found;
 }
 // Generate a set of small circuits and out-and-back trips for each splice
 // location. Both directions share a single pass counter for a bank road.
 function trips(a){
  if(cache.has(a))return cache.get(a);
  const lists=keys.map(()=>[]),seen=new Set(),used=new Set([a]);
  let nodes=0;
  function keep(path){
   const signature=path.map(x=>x.id).sort((a,b)=>a-b).join('.');
   if(seen.has(signature))return;
   seen.add(signature);
   const trip=makeTrip(path);
   if(excess(trip.d)>maxExtra+eps&&!cfg.allowShortfall)return;
   for(let t=0;t<5;t++)if(trip.d[t])lists[t].push(trip);
  }
  function visit(u,path,distance){
   if(++nodes>4500)return;
   for(const x of graph.get(u)||[]){
    if(distance+x.km>target+maxExtra+eps)continue;
    const next=path.concat(x);
    if(x.b===a){
     if(path.length!==1||path[0].id!==x.id){
      keep(next);
      if(next.length>=3&&cfg.maxPasses>=3){
       // Add short detours to reach scarce off-road branches attached
       // to otherwise useful circuits, or extend a hot-road segment.
       for(let p=0;p<next.length;p++){
        const w=next[p];
        if(w.back&&w.t===1)keep(next.slice(0,p).concat(w,w.back,next.slice(p)));
        if(next.length>4||!need[0]||w.a===a)continue;
        for(const y of graph.get(w.a)||[]){
          if(!y.back)continue;
          if(y.t===0)for(let k=2,detour=[];k<=Math.min(cfg.maxPasses,4);k+=2){
           detour.push(y,y.back);keep(next.slice(0,p).concat(detour,next.slice(p)));
          }
          else for(const z of graph.get(y.b)||[])if(z.back&&z.t===0)for(let k=2,detour=[];k<=Math.min(cfg.maxPasses,4);k+=2){
           detour.push(z,z.back);keep(next.slice(0,p).concat(y,detour,y.back,next.slice(p)));
          }
        }
       }
      }
     }
     continue;
    }
    if(used.has(x.b))continue;
    if(next.length<=3&&cfg.maxPasses>=2&&next.every(y=>y.back)){
     const back=next.slice().reverse().map(y=>y.back);
     keep(next.concat(back));
     for(let k=4;k<=Math.min(cfg.maxPasses,10);k+=2){
      back.unshift(x.back,x);keep(next.concat(back));
     }
    }
    if(next.length<5){used.add(x.b);visit(x.b,next,distance+x.km);used.delete(x.b)}
   }
  }
  visit(a,[],0);
  for(let t=0;t<5;t++)lists[t].sort((a,b)=>(a.km-a.d[t])-(b.km-b.d[t])||b.d[t]-a.d[t]);
  cache.set(a,lists);return lists;
 }
 // Deterministic work limits keep this synchronous search bounded.
 // An empty beam means no feasible plan was found within this search,
 // not a certificate of infeasibility.
 const width=110;
 function select(states){
  states.sort((a,b)=>a.score-b.score);
  const picked=[],seen=new Set();
  for(const state of states){
   const id=state.d.join(',');
   if(seen.has(id))continue;
   seen.add(id);
   if(state.parent){
    const s=state.parent,i=state.pos;
    const c=append(s,state.trip,i,true);
    if(c)picked.push(c);
   }else picked.push(state);
   if(picked.length>=width)break;
  }
  return picked;
 }
 function fill(states,t,relaxed,free){
  const complete=[],independent=free?arcs.filter(x=>x.t===t).map(x=>makeTrip([x])):null;let budget=220000;
  for(let step=0;states.length&&step<120;step++){
   const pending=[];
   for(const s of states){
    if(relaxed&&s.d[t]>0&&s.d[t]+eps<need[t]){
     s.score=s.extra*500+sum(s.d)+3*(need[t]-s.d[t]);complete.push(s);
    }
    if(s.d[t]+eps>=need[t]){
     s.score=s.extra*500+sum(s.d)-s.d[t]+s.path.length;complete.push(s);continue;
    }
    const visited=new Set();
    for(let i=free?1:0;i<=s.path.length;i++){
     const a=i?s.path[i-1].b:start;
     if(visited.has(a))continue;
     visited.add(a);
     const options=independent||trips(a)[t];
     for(let j=0;j<Math.min(options.length,t===0?50:55);j++){
      const trip=options[j];
      if(--budget<0)break;
      const d=[s.d[0]+trip.d[0],s.d[1]+trip.d[1],s.d[2]+trip.d[2],s.d[3]+trip.d[3],s.d[4]+trip.d[4]];
      const extra=excess(d);
      if((relaxed?sum(d)-target:extra)>maxExtra+eps)continue;
      if(trip.usages.some(pair=>s.counts[pair[0]]+pair[1]>cfg.maxPasses))continue;
      const short=Math.max(0,need[t]-d[t]),cost=sum(d)-d[t];
      const child={parent:s,trip,pos:i,d,score:extra*500+short*3+cost+s.path.length+trip.path.length};
      if(short<eps)complete.push(child);
      else pending.push(child);
     }
     if(free||budget<0)break;
    }
    if(budget<0)break;
   }
   if(budget<0)break;
   states=select(pending);
   if(complete.length>500&&step>=3)break;
  }
  return select(complete);
 }
 // Distribute flexible urban loops across actual stops. Split distances use
 // integer metres so rounding can never leave a quota a fraction short.
 function finish(s,relaxed,free){
  const urbanNeed=Math.max(0,need[4]-s.d[4]);
  let remaining=relaxed?Math.max(target-sum(s.d),urbanNeed&&s.d[4]===0?floor:0):urbanNeed;
  if(remaining<=eps)return sum(s.d)+eps>=target?{...s,extra:sum(s.d)-target}:null;
  if(!need[4])return null;
  const stops=new Map();
  for(let i=0;i<=s.path.length;i++){
   const a=i?s.path[i-1].b:start;
   for(const x of loops.get(a)||[])if(!stops.has(x))stops.set(x,i);
  }
  if(free)for(const rows of loops.values())for(const x of rows)if(!stops.has(x))stops.set(x,Math.min(1,s.path.length));
  const options=Array.from(stops,([x,i])=>({x,i,max:cfg.splitUrban?Math.min(x.km,cap[4]):x.km})).filter(v=>v.max>=floor);
  options.sort((a,b)=>b.max-a.max);
  const plan=[];
  for(let n=0;n<cfg.maxPasses&&remaining>eps&&options.length;n++)for(const opt of options){
   if(remaining<=eps)break;
   if(plan.length>365)return null;
   const km=cfg.splitUrban?Math.min(opt.max,Math.max(floor,Math.ceil((remaining-eps)*1000)/1000)):opt.max;
   plan.push({...opt,km});remaining-=km;
  }
  if(remaining>eps)return null;
  if(cfg.splitUrban&&remaining<0)for(const x of plan){const save=Math.min(-remaining,x.km-floor);x.km=round(x.km-save);remaining+=save}
  const path=s.path.slice(),d=s.d.slice(),counts=s.counts.slice();
  plan.sort((a,b)=>b.i-a.i);
  for(const {x,i,km} of plan){path.splice(i,0,{...x,km});d[4]+=km;counts[x.id]++}
  if(sum(d)>target+maxExtra+eps||sum(d)+eps<target)return null;
  return {path,d,counts,extra:sum(d)-target};
 }
 function valid(s){
  if(!s||!s.path.length||s.path[0].a!==start||s.path.at(-1).b!==end)return false;
  const counts=new Map(),d=empty();
  let point=start;
  for(const x of s.path){
   if(cfg.continuous&&point!==x.a)return false;
   point=x.b;d[x.t]+=x.km;
   counts.set(x.id,(counts.get(x.id)||0)+1);
   if(counts.get(x.id)>cfg.maxPasses)return false;
  }
  return sum(d)+eps>=target&&sum(d)<=target+maxExtra+eps&&need.every((n,i)=>n===0||d[i]>0&&(cfg.allowShortfall||d[i]+eps>=n));
 }
 function search(relaxed,free){
  let states=bases(relaxed,free);
  for(let t=0;t<4;t++)if(need[t])states=fill(states,t,relaxed,free);
  return states.map(s=>finish(s,relaxed,free)).filter(valid).sort((a,b)=>a.extra-b.extra);
 }
 let candidates=search(false,false);
 if(!candidates.length&&cfg.allowShortfall)candidates=search(true,false);
 if(!candidates.length&&!cfg.continuous)candidates=search(cfg.allowShortfall,true);
 if(!candidates.length)fail('با این شهرها و محدودیت‌ها برنامه معتبری پیدا نشد. سهم مسیرها، سقف عبور و اضافه‌پیمایش را بررسی کنید.');
 function pack(path){
  const days=[];
  let load=empty(),parts=[],used=0,nTypes=0;
  function close(){
   if(parts.length)days.push({day:days.length+1,legs:parts});
   parts=[];load=empty();nTypes=0;used=0;
  }
  for(const x of path){
   const t=x.t;
   let left=x.km;
   while(left>eps){
    if(days.length>365)return null;
    const remaining=Math.max(0,Math.min(cap[t]-load[t],cfg.combined?(1-used)*cap[t]:Infinity));
    const split=cfg.splitOther&&t!==urban&&left>cap[t]+eps;
    if(parts.length&&(!cfg.mix||parts.at(-1).destination!==x.a||(!load[t]&&nTypes>=cfg.maxTypes)||left>remaining+eps)){close();continue}
    if(!split&&left>remaining+eps)return null;
    const km=round(Math.min(left,remaining)),offset=round(x.km-left);
    if(km<=0)return null;
    const point=n=>'کیلومتر '+n.toLocaleString('fa-IR')+' مسیر '+x.a+' تا '+x.b;
    const origin=offset?point(offset):x.a,destination=left>km+eps?point(round(offset+km)):x.b;
    const row=x.row,routeMap=x.reverse?{...row,origin:x.a,destination:x.b,originPoint:row.destinationPoint,destinationPoint:row.originPoint,mapPoints:row.mapPoints?.slice().reverse(),mapStops:row.mapStops?.slice().reverse(),name:x.a+' — '+x.b}:{...row};
    parts.push({routeId:keys[t],roadId:row.id+(x.reverse?':reverse':''),route:routeMap.name||x.a+' — '+x.b,type:labels[t],roadKm:Number(row.km),routeMap,origin,destination,km,...(x.km!==km?{offset}:{} )});
    left=round(left-km);
    if(!load[t])nTypes++;
    load[t]+=km;used+=km/cap[t];
   }
  }
  close();
  for(const day of days){
   const distances=empty();
   for(const leg of day.legs)distances[keys.indexOf(leg.routeId)]+=leg.km;
   if(distances.some((d,t)=>d>cap[t]+eps)||distances[4]&&distances[4]+eps<floor||
     cfg.combined&&sum(distances.map((d,t)=>d/cap[t]))>1+eps||
     distances.filter(Boolean).length>(cfg.mix?cfg.maxTypes:1))return null;
  }
  return days.length>365?null:days;
 }
 // The search ranks distance first. Improve day packing by reversing
 // contiguous closed subwalks, preserving endpoints and all pass counts.
 function cost(path){
  let n=1,used=0,load=empty(),types=0,waste=0;
  for(const arc of path){
   const t=arc.t,u=arc.km/cap[t];
   if(used+u>1+eps||(!load[t]&&types>=cfg.maxTypes)){
    n++;waste+=(1-used)**2;used=0;load=empty();types=0;
   }
   if(!load[t])types++;
   load[t]+=u;used+=u;
  }
  return n+(waste+(1-used)**2)/(n+1);
 }
 function polish(path){
  if(path.length>80||!cfg.combined||!cfg.mix||!cfg.continuous||cfg.splitOther)return path;
  const min=Math.ceil(sum(path.map(x=>x.km/cap[x.t]))-eps);
  let score=cost(path),best=path,tries=5000;
  const seen=new Set(), marks=p=>p.map(x=>x.id+(x.reverse?'r':'')+(x.t===4?'='+x.km:'')).join('.');
  let beam=[path];
  for(let n=0;n<6&&beam.length&&tries>0;n++){
   const choices=[];
   for(const p of beam)for(let i=0;i<p.length&&tries>0;i++){
    const flipped=[];
    for(let j=i;j<p.length&&tries>0;j++){
     if(p[j].a!==p[j].b&&!p[j].back)break;
     flipped.unshift(p[j].back||p[j]);
     if(j===i||p[i].a!==p[j].b)continue;
     tries--;
     const v=p.slice(0,i).concat(flipped,p.slice(j+1)),k=marks(v);
     if(seen.has(k))continue;seen.add(k);
     const s=cost(v);
     if(s<score){score=s;best=v;if(Math.floor(s)===min)return best}
     choices.push({p:v,s});
    }
   }
   choices.sort((a,b)=>a.s-b.s);
   beam=choices.slice(0,20).map(x=>x.p);
  }
  return best;
 }
 let best=null,extra=Infinity;
 for(const s of candidates){
  if(s.extra>extra+eps)break;
  const days=pack(!best?polish(s.path):s.path);if(!days||!days.length)continue;
  if(!best||days.length<best.length){best=days;extra=s.extra}
 }
 if(!best)fail('برنامه با محدودیت‌های روزانه سازگار نیست یا بیش از ۳۶۵ روز نیاز دارد.');
 return best;
}
// A large bank can take a few seconds. Run the same pure solver away from the editor.
const selfURL=root.document?.currentScript?.src;
async function plan(input){
 if(!selfURL||!root.Worker)return solve(input);
 let worker;
 try{worker=new root.Worker(selfURL)}catch{return solve(input)}
 let timer;
 try{
  return await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(Error('زمان ساخت برنامه به پایان رسید. محدودیت‌های مسیر را بررسی کنید.')),45000);
   worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.rows);
   worker.onerror=()=>reject(Error('بارگذاری برنامه‌ریز انجام نشد. صفحه را دوباره باز کنید.'));
   worker.postMessage(input);
  });
 }finally{clearTimeout(timer);worker.terminate()}
}
if(typeof WorkerGlobalScope!=='undefined'&&root instanceof WorkerGlobalScope){
 root.onmessage=event=>{
  try{root.postMessage({rows:solve(event.data)})}catch(error){root.postMessage({error:error.message})}
 };
}
const api={solve,plan,defaults};
if(typeof module==='object'&&module.exports)module.exports=api;else root.BAMCO_DRIVE_SOLVER=api;
})(typeof window==='object'?window:globalThis);
