(function(root){'use strict';
// Exact, day-indexed mixed integer model. No candidate-route restriction.
const kinds=['urban','rural','hot','offroad','mountain'];
const names={urban:'شهری',rural:'برون‌شهری',hot:'گرمسیری',offroad:'خاکی',mountain:'کوهستانی'};
const norm=s=>String(s||'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c]+/g,' ').trim();
const round=n=>Math.round(n*1000)/1000,fa=n=>Number(n).toLocaleString('fa-IR');
const curb=s=>norm(s)==='وزن خالص خودرو';
const sum=items=>items.reduce((a,b)=>a+b,0);
function prepare(input){
 const o=structuredClone(input),errors=[],warnings=[];
 o.origin=norm(o.origin||'تهران');o.loads=[...new Set((o.loads||[]).map(norm).filter(Boolean))];
 if(!o.loads.some(curb))o.loads.unshift('وزن خالص خودرو');
 o.loads.sort((a,b)=>Number(curb(b))-Number(curb(a)));o.curb=o.loads.findIndex(curb);
 o.targets=Object.fromEntries(kinds.map(r=>[r,round(Number(o.targets?.[r]||0))]));
 o.caps=Object.fromEntries(kinds.map(r=>[r,Number(o.caps?.[r])]));
 o.minimum=Number(o.minimum??1);o.tolerance=Number(o.tolerance??0);o.urbanFlexible=o.urbanFlexible===true;
 o.prefix=o.prefix||[];o.phase=Number(o.phase||1);
 o.past=Object.fromEntries(kinds.map(r=>[r,0]));o.pastCoverage={};o.curbDays=0;
 let prior=o.origin,priorLoad=null;
 for(const d of o.prefix){
  const legs=d.legs||[d],loads=[...new Set(legs.map(l=>norm(l.loadCondition)))];
  if(loads.length!==1||!loads[0])errors.push('روز ثبت‌شدهٔ '+fa(d.day)+' حالت بار یکتای مشخص ندارد؛ برنامهٔ ثبت‌شده تغییر داده نمی‌شود.');
  const load=loads[0];if(load&&!o.loads.includes(load))o.loads.push(load);
  if(norm(d.origin)!==prior)errors.push('اتصال روزهای ثبت‌شدهٔ فاز نیاز به بررسی دارد.');
  if(priorLoad&&load!==priorLoad&&prior!==o.origin)errors.push('تغییر بار در روزهای ثبت‌شده خارج از شهر مبدأ انجام شده است.');
  if(curb(load))o.curbDays++;
  for(const l of legs){o.past[l.routeId]=(o.past[l.routeId]||0)+Number(l.km||0);const key=load+'|'+l.routeId;o.pastCoverage[key]=(o.pastCoverage[key]||0)+Number(l.km||0);
   if(curb(load)&&(l.routeId!=='urban'||norm(l.origin)!==o.origin||norm(l.destination)!==o.origin))errors.push('روز وزن خالص ثبت‌شده باید شهری و در مبدأ باشد.');}
  prior=norm(d.destination);priorLoad=load;
 }
 o.start=prior;o.previousLoad=priorLoad;o.curbRemaining=1-o.curbDays;
 if(o.curbRemaining<0)errors.push('بیش از یک روز وزن خالص در این فاز ثبت شده است.');
 if(!Number.isFinite(o.minimum)||o.minimum<=0||o.minimum>200000)errors.push('حداقل پیمایش هر ترکیب باید عدد مثبت باشد.');
 if(!Number.isFinite(o.tolerance)||o.tolerance<0||o.tolerance>200000)errors.push('تلورانس پیمایش معتبر نیست.');
 for(const r of kinds){if(!Number.isFinite(o.targets[r])||o.targets[r]<0||!Number.isFinite(o.caps[r])||o.caps[r]<=0)errors.push('هدف یا سقف پیمایش '+names[r]+' معتبر نیست.');if(o.past[r]>o.targets[r]+o.tolerance+.001)errors.push('پیمایش ثبت‌شدهٔ '+names[r]+' از هدف این فاز بیشتر است.');}
 o.required=[...new Set((o.required||kinds.filter(r=>o.targets[r]>0)).filter(r=>kinds.includes(r)))];
 for(const r of o.required)if(o.targets[r]===0)errors.push('پوشش '+names[r]+' لازم است، ولی سهم آن در تنظیمات صفر است.');
 const active=(o.catalog||[]).filter(e=>e.active!==false&&kinds.includes(e.routeId)&&o.targets[e.routeId]>0);
 o.arcs=[];
 for(const e of active){
  const a={...e,origin:norm(e.origin),destination:norm(e.destination),km:Number(e.km)},flex=o.urbanFlexible&&a.routeId==='urban'&&a.origin===a.destination;
  if(!a.origin||!a.destination||(!flex&&(!(a.km>0)||!Number.isFinite(a.km)))){warnings.push('مسافت یا شهرهای مسیر «'+(e.name||e.id)+'» در بانک ناقص است.');continue;}
  if(!flex&&a.km>o.caps[a.routeId]+.001){warnings.push('مسیر «'+(e.name||e.id)+'» از سقف یک روز بیشتر است و باید در بانک به بخش‌های متصل تقسیم شود.');continue;}
  a.flex=flex;a.cost=flex?1:a.km/o.caps[a.routeId];a.max=flex?1:Math.floor((o.caps[a.routeId]+.00001)/a.km);o.arcs.push(a);
  if(a.origin!==a.destination&&a.bidirectional!==false)o.arcs.push({...a,id:a.id+':reverse',origin:a.destination,destination:a.origin,name:a.destination+' — '+a.origin,referenceReverse:true});
 }
 // Remove only provably unusable nodes: must be reachable from the present city and able to return to origin.
 const reach=(start,reverse=false)=>{const s=new Set([start]);let changed=true;while(changed){changed=false;for(const a of o.arcs){const from=reverse?a.destination:a.origin,to=reverse?a.origin:a.destination;if(s.has(from)&&!s.has(to)){s.add(to);changed=true;}}}return s;};
 const forward=reach(o.start),backward=reach(o.origin,true);o.arcs=o.arcs.filter(a=>forward.has(a.origin)&&backward.has(a.destination));
 o.nodes=[...new Set([o.origin,o.start,...o.arcs.flatMap(a=>[a.origin,a.destination])])];
 o.arcs.forEach((a,i)=>{a.index=i;a.from=o.nodes.indexOf(a.origin);a.to=o.nodes.indexOf(a.destination);});
 o.originIndex=o.nodes.indexOf(o.origin);o.startIndex=o.nodes.indexOf(o.start);
 o.curbKm=Number(o.curbKm??o.arcs.find(a=>a.origin===o.origin&&a.destination===o.origin&&a.routeId==='urban')?.km??o.caps.urban);
 if(o.curbRemaining&&(!(o.curbKm>0)||o.curbKm>o.caps.urban))errors.push('پیمایش روز وزن خالص باید مثبت و در سقف روزانهٔ شهری باشد.');
 for(const r of o.required){
  const need=sum(o.loads.filter(b=>!curb(b)).map(b=>Math.max(0,o.minimum-(o.pastCoverage[b+'|'+r]||0))))+(r==='urban'&&o.curbRemaining?o.curbKm:0);
  if(o.targets[r]+o.tolerance-o.past[r]+.001<need)errors.push('سهم '+names[r]+' برای حداقل پوشش همهٔ بارها کافی نیست؛ دست‌کم '+fa(round(need+o.past[r]))+' کیلومتر لازم است.');
  if(o.targets[r]>o.past[r]&&!o.arcs.some(a=>a.routeId===r))errors.push('مسیر قابل‌استفادهٔ '+names[r]+' با امکان بازگشت به '+o.origin+' در بانک وجود ندارد.');
 }
 if(o.curbRemaining&&!o.arcs.some(a=>a.origin===o.origin&&a.destination===o.origin&&a.routeId==='urban'))errors.push('مسیر شهری برای روز وزن خالص در '+o.origin+' موجود نیست.');
 o.remaining=round(sum(kinds.map(r=>o.targets[r]-o.past[r])));
 o.lowerBound=Math.max(0,Math.ceil(sum(kinds.map(r=>Math.max(0,o.targets[r]-o.tolerance-o.past[r])/o.caps[r]))-1e-8));
 o.maxDays=Number(o.maxDays??Math.max(o.lowerBound+o.loads.length*2,Math.ceil(o.lowerBound*1.6)));
 if(!Number.isInteger(o.maxDays)||o.maxDays<1||o.maxDays>240)errors.push('حد جستجوی روزهای باقیمانده باید بین ۱ تا ۲۴۰ باشد.');
 if(o.maxDays<o.lowerBound)errors.push('با سقف‌های فعلی دست‌کم '+fa(o.lowerBound)+' روز باقی‌مانده لازم است؛ حد جستجو را افزایش دهید.');
 // Integer route lengths cannot attain arbitrary exact quotas. Report this before a long solve.
 const gcd=(a,b)=>b?gcd(b,a%b):a;
 for(const r of kinds){const edges=o.arcs.filter(a=>a.routeId===r);if(edges.length&&!edges.some(a=>a.flex)&&o.tolerance===0){const unit=edges.reduce((g,a)=>gcd(g,Math.round(a.km*1000)),0),target=Math.round((o.targets[r]-o.past[r])*1000);if(unit&&target%unit!==0)errors.push('هدف '+names[r]+' با مضرب مسافت‌های بانک ('+fa(unit/1000)+' کیلومتر) سازگار نیست؛ مسیر یا هدف را اصلاح کنید یا تلورانس مشخص کنید.');}}
 o.errors=[...new Set(errors)];o.warnings=[...new Set(warnings)];return o;
}
function model(input){
 const o=prepare(input);if(o.errors.length)return {input:o,errors:o.errors};
 const D=o.maxDays,V=o.nodes.length,B=o.loads.length,A=o.arcs,R=kinds;
 const cons=[],bounds=[],ints=[],bins=[],objective=[];let serial=0;
 const expr=terms=>terms.filter(([c])=>Math.abs(c)>1e-12).map(([c,v],i)=>(c<0?' - ':i?' + ':' ')+Math.abs(c)+' '+v).join('')||' 0 dummy';
 const row=(t,op,rhs)=>cons.push(' c'+(++serial)+':'+expr(t)+' '+op+' '+rhs);
 const x=(d,a)=>'x_'+d+'_'+a,g=(d,a)=>'g_'+d+'_'+a,y=(d,b)=>'y_'+d+'_'+b,u=d=>'u_'+d,p=(d,i)=>'p_'+d+'_'+i,w=(d,i)=>'w_'+d+'_'+i,h=(d,i)=>'h_'+d+'_'+i,L=(d,r)=>'L_'+d+'_'+r,q=(d,b,r)=>'q_'+d+'_'+b+'_'+r,z=(d,a)=>'z_'+d+'_'+a;
 bounds.push(' dummy = 0');
 for(let d=0;d<=D;d++){
  for(let i=0;i<V;i++)bins.push(p(d,i));row(o.nodes.map((_,i)=>[1,p(d,i)]),'=',1);
 }
 row([[1,p(0,o.startIndex)]],'=',1);row([[1,p(D,o.originIndex)]],'=',1);
 for(let d=0;d<D;d++){
  bins.push(u(d));objective.push([1,u(d)]);if(d+1<D)row([[1,u(d)],[-1,u(d+1)]],'>=',0);
  row([...o.loads.map((_,b)=>[1,y(d,b)]),[-1,u(d)]],'=',0);
  for(let b=0;b<B;b++){
   bins.push(y(d,b));
   // A change of load can only take place at the selected origin. End of program is also a change.
   row([[1,p(d,o.originIndex)],[-1,y(d,b)],...(d?[[1,y(d-1,b)]]:[])],'>=',d?0:-(o.previousLoad===o.loads[b]?1:0));
   row([[1,p(d+1,o.originIndex)],[-1,y(d,b)],...(d+1<D?[[1,y(d+1,b)]]:[])],'>=',0);
  }
  const real=[];
  for(const a of A){
   const xa=x(d,a.index);ints.push(xa);bounds.push(' 0 <= '+xa+' <= '+a.max);real.push([1,xa]);
   row([[1,xa],[-a.max,w(d,a.from)]],'<=',0);row([[1,xa],[-a.max,w(d,a.to)]],'<=',0);
   row([[1,g(d,a.index)],[-V,xa]],'<=',0);
   if(a.flex){const metres='metres_'+d+'_'+a.index;ints.push(metres);row([[1000,z(d,a.index)],[-1,metres]],'=',0);row([[1,z(d,a.index)],[-o.caps[a.routeId],xa]],'<=',0);row([[1,z(d,a.index)],[-.001,xa]],'>=',0);}
   if(a.routeId!=='urban'||a.from!==o.originIndex||a.to!==o.originIndex)row([[1,xa],[a.max,y(d,o.curb)]],'<=',a.max);
  }
  row([...real,[-1,u(d)]],'>=',0);row([...real,[-sum(A.map(a=>a.max)),u(d)]],'<=',0);
  for(let i=0;i<V;i++){
   bins.push(w(d,i));const out=A.filter(a=>a.from===i),incoming=A.filter(a=>a.to===i),incident=A.filter(a=>a.from===i||a.to===i);
   row([...out.map(a=>[1,x(d,a.index)]),...incoming.map(a=>[-1,x(d,a.index)]),[-1,p(d,i)],[1,p(d+1,i)]],'=',0);
   row([[1,w(d,i)],...incident.map(a=>[-1,x(d,a.index)])],'<=',0);
   row([[1,h(d,i)],[-V,p(d,i)]],'<=',0);
   // Rooted single-commodity flow removes disconnected subtours, including remote city self-loops.
   row([[1,h(d,i)],...incoming.map(a=>[1,g(d,a.index)]),...out.map(a=>[-1,g(d,a.index)]),[-1,w(d,i)]],'=',0);
  }
  for(const r of R){
   row([[1,L(d,r)],...A.filter(a=>a.routeId===r).map(a=>[-(a.flex?1:a.km),a.flex?z(d,a.index):x(d,a.index)])],'=',0);
   row([[1,L(d,r)],...o.loads.map((_,b)=>[-1,q(d,b,r)])],'=',0);
   for(let b=0;b<B;b++)row([[1,q(d,b,r)],[-o.caps[r],y(d,b)]],'<=',0);
  }
  row([...R.map(r=>[1/o.caps[r],L(d,r)]),[-1,u(d)]],'<=',0);
  row([[1,q(d,o.curb,'urban')],[-o.curbKm,y(d,o.curb)]],'=',0);
 }
 row(Array.from({length:D},(_,d)=>[1,y(d,o.curb)]),'=',o.curbRemaining);
 for(const r of R){
  const terms=Array.from({length:D},(_,d)=>[1,L(d,r)]),target=round(o.targets[r]-o.past[r]);
  if(o.tolerance&&o.targets[r]>0){row(terms,'>=',Math.max(0,target-o.tolerance));row(terms,'<=',target+o.tolerance);}else row(terms,'=',target);
  for(let b=0;b<B;b++)if(b!==o.curb&&o.required.includes(r))row(Array.from({length:D},(_,d)=>[1,q(d,b,r)]),'>=',Math.max(0,round(o.minimum-(o.pastCoverage[o.loads[b]+'|'+r]||0))));
 }
 row(Array.from({length:D},(_,d)=>R.map(r=>[1,L(d,r)])).flat(),'=',o.remaining);
 const lp='Minimize\n days:'+expr(objective)+'\nSubject To\n'+cons.join('\n')+'\nBounds\n'+bounds.join('\n')+'\nGenerals\n '+ints.join(' ')+'\nBinaries\n '+bins.join(' ')+'\nEnd\n';
 return {input:o,lp,stats:{days:D,nodes:V,arcs:A.length,constraints:cons.length,integers:ints.length+bins.length}};
}
function decode(built,result){
 const o=built.input,days=[],get=name=>Number(result.Columns?.[name]?.Primal||0);let city=o.start;
 for(let d=0;d<o.maxDays;d++){
  if(get('u_'+d)<.5)break;
  const b=o.loads.findIndex((_,b)=>get('y_'+d+'_'+b)>.5);if(b<0)throw Error('پاسخ حل‌گر فاقد حالت بار معتبر است.');
  const remaining=o.arcs.map(a=>Math.round(get('x_'+d+'_'+a.index))),count=sum(remaining),stack=[{node:city,arc:null}],path=[];
  // Hierholzer reconstructs the ordered daily Euler trail from integer arc traversals.
  while(stack.length){const top=stack.at(-1),a=o.arcs.find(a=>a.origin===top.node&&remaining[a.index]>0);if(a){remaining[a.index]--;stack.push({node:a.destination,arc:a});}else{const done=stack.pop();if(done.arc)path.push(done.arc);}}
  path.reverse();if(path.length!==count||sum(remaining)!==0)throw Error('مسیر خروجی حل‌گر پیوسته نیست.');
  const legs=path.map((a,j)=>({id:'opt-'+o.phase+'-'+d+'-'+j,roadId:a.id,routeId:a.routeId,origin:a.origin,destination:a.destination,route:a.name||a.origin+' — '+a.destination,roadKm:a.km,km:round(a.flex?get('z_'+d+'_'+a.index):a.km),loadCondition:o.loads[b],phase:o.phase,cycle:o.phase,routeMap:{...a,origin:a.referenceReverse?a.destination:a.origin,destination:a.referenceReverse?a.origin:a.destination},urbanFlexible:a.flex,needsRoute:false}));
  city=legs.at(-1)?.destination||city;days.push({id:'opt-day-'+o.phase+'-'+d,load:o.loads[b],legs});
 }
 const issues=validate(o,days);if(issues.length)throw Error(issues[0]);
 return {days,dayCount:days.length+o.prefix.length,remainingDays:days.length,km:sum(Object.values(o.targets)),status:result.Status,optimal:result.Status==='Optimal',lowerBound:o.lowerBound+o.prefix.length,warnings:o.warnings,options:{minimum:o.minimum,tolerance:o.tolerance,urbanFlexible:o.urbanFlexible,curbKm:o.curbKm,maxDays:o.maxDays}};
}
function validate(o,days){
 const errors=[],totals={...o.past},cover={...o.pastCoverage};let last=o.start,load=o.previousLoad,curbDays=o.curbDays;
 for(const day of days){
  if(!o.loads.includes(day.load)||!day.legs?.length)errors.push('روز فاقد مسیر یا بار معتبر است.');
  if(load&&load!==day.load&&last!==o.origin)errors.push('تغییر حالت بار باید در مبدأ انجام شود.');
  load=day.load;let usage=0,km=0;
  for(const leg of day.legs||[]){const a=o.arcs.find(a=>a.id===leg.roadId);
   if(!a||a.origin!==norm(leg.origin)||a.destination!==norm(leg.destination)||a.routeId!==leg.routeId)errors.push('مسیر با بانک فعلی مطابقت ندارد.');
   if(norm(leg.origin)!==last)errors.push('بخش‌های مسیر به هم متصل نیستند.');last=norm(leg.destination);
   if(!(leg.km>0)||!Number.isFinite(leg.km)||(!a?.flex&&Math.abs(leg.km-a?.km)>.001))errors.push('مسافت مسیر با بانک مطابقت ندارد.');
   usage+=leg.km/o.caps[leg.routeId];km+=leg.km;totals[leg.routeId]=(totals[leg.routeId]||0)+leg.km;const key=day.load+'|'+leg.routeId;cover[key]=(cover[key]||0)+leg.km;
   if(curb(day.load)&&(leg.routeId!=='urban'||norm(leg.origin)!==o.origin||norm(leg.destination)!==o.origin))errors.push('وزن خالص فقط در مبدأ و مسیر شهری مجاز است.');
  }
  if(usage>1.00001)errors.push('ظرفیت روزانه رعایت نشده است.');
  if(curb(day.load)){curbDays++;if(Math.abs(km-o.curbKm)>.002)errors.push('پیمایش روز وزن خالص رعایت نشده است.');}
 }
 if(last!==o.origin)errors.push('مسیر نهایی به مبدأ برنمی‌گردد.');if(curbDays!==1)errors.push('وزن خالص باید دقیقاً یک روز داشته باشد.');
 for(const r of kinds)if(Math.abs((totals[r]||0)-o.targets[r])>o.tolerance+.002)errors.push('هدف پیمایش '+names[r]+' تکمیل نشده است.');
 if(Math.abs(sum(Object.values(totals))-sum(Object.values(o.targets)))>.003)errors.push('جمع پیمایش فاز با هدف برابر نیست.');
 for(const b of o.loads.filter(b=>!curb(b)))for(const r of o.required)if((cover[b+'|'+r]||0)<o.minimum-.001)errors.push('پوشش '+b+' در '+names[r]+' کامل نیست.');
 return [...new Set(errors)];
}
// A smaller relaxation finds a complete route for each load before packing it into days.
// Its objective is a lower bound, never a claim that the packed schedule is optimal.
function aggregate(input){
 const o=prepare(input);if(o.errors.length)return {input:o,errors:o.errors};
 const A=o.arcs,V=o.nodes.length,cons=[],bounds=[' dummy = 0'],ints=[],bins=[],objective=[];let serial=0;
 const expr=terms=>terms.filter(([c])=>Math.abs(c)>1e-12).map(([c,v],i)=>(c<0?' - ':i?' + ':' ')+Math.abs(c)+' '+v).join('')||' 0 dummy';
 const row=(t,op,rhs)=>cons.push(' c'+(++serial)+':'+expr(t)+' '+op+' '+rhs);
 const distance=(b,r)=>A.filter(a=>a.routeId===r).map(a=>[a.flex?1:a.km,(a.flex?'z_':'x_')+b+'_'+a.index]);
 for(let b=0;b<o.loads.length;b++){
  const start=o.loads[b]===o.previousLoad?o.startIndex:o.originIndex,u='u_'+b,n='n_'+b;bins.push(u);ints.push(n);objective.push([1,n]);row([[1,n],[-1,u]],'>=',0);bounds.push(' 0 <= '+n+' <= '+o.maxDays);
  const real=[];
  for(const a of A){const x='x_'+b+'_'+a.index,max=a.flex?1:Math.floor((o.targets[a.routeId]+o.tolerance-o.past[a.routeId]+.00001)/a.km);ints.push(x);bounds.push(' 0 <= '+x+' <= '+Math.max(0,max));real.push([1,x]);row([[1,x],[-max,u]],'<=',0);row([[1,x],[-max,'w_'+b+'_'+a.from]],'<=',0);row([[1,x],[-max,'w_'+b+'_'+a.to]],'<=',0);row([[1,'g_'+b+'_'+a.index],[-V,x]],'<=',0);
   if(a.flex){const metres='metres_'+b+'_'+a.index;ints.push(metres);row([[1000,'z_'+b+'_'+a.index],[-1,metres]],'=',0);row([[1,'z_'+b+'_'+a.index],[-Math.max(0,o.targets[a.routeId]+o.tolerance-o.past[a.routeId]),x]],'<=',0);row([[1,'z_'+b+'_'+a.index],[-.001,x]],'>=',0);}
   if(b===o.curb&&(a.routeId!=='urban'||a.from!==o.originIndex||a.to!==o.originIndex))bounds.push(' '+x+' = 0');
  }
  row([...real,[-1,u]],'>=',0);
  for(let i=0;i<V;i++){
   const w='w_'+b+'_'+i;bins.push(w);const outgoing=A.filter(a=>a.from===i),incoming=A.filter(a=>a.to===i),incident=A.filter(a=>a.from===i||a.to===i);
   row([...outgoing.map(a=>[1,'x_'+b+'_'+a.index]),...incoming.map(a=>[-1,'x_'+b+'_'+a.index])],'=',Number(i===start)-Number(i===o.originIndex));
   row([[1,w],...incident.map(a=>[-1,'x_'+b+'_'+a.index])],'<=',0);
   if(i!==start)row([...incoming.map(a=>[1,'g_'+b+'_'+a.index]),...outgoing.map(a=>[-1,'g_'+b+'_'+a.index]),[-1,w]],'=',0);
  }
  row([...kinds.flatMap(r=>distance(b,r).map(([c,v])=>[c/o.caps[r],v])),[-1,n]],'<=',0);
  for(const r of o.required)if(b!==o.curb)row(distance(b,r),'>=',Math.max(0,round(o.minimum-(o.pastCoverage[o.loads[b]+'|'+r]||0))));
  if(b===o.curb){row(distance(b,'urban'),'=',o.curbRemaining?o.curbKm:0);bounds.push(' '+n+' = '+o.curbRemaining);}
 }
 for(const r of kinds){const t=o.loads.flatMap((_,b)=>distance(b,r)),remaining=round(o.targets[r]-o.past[r]);if(o.tolerance&&o.targets[r]>0){row(t,'>=',Math.max(0,remaining-o.tolerance));row(t,'<=',remaining+o.tolerance);}else row(t,'=',remaining);}
 row(o.loads.flatMap((_,b)=>kinds.flatMap(r=>distance(b,r))),'=',o.remaining);
 row(o.loads.map((_,b)=>[1,'n_'+b]),'<=',o.maxDays);
 if(!o.prefix.length){const interchangeable=o.loads.map((_,b)=>b).filter(b=>b!==o.curb);for(let i=1;i<interchangeable.length;i++)row([[1,'n_'+interchangeable[i-1]],[-1,'n_'+interchangeable[i]]],'>=',0);}
 return {input:o,lp:'Minimize\n days:'+expr(objective)+'\nSubject To\n'+cons.join('\n')+'\nBounds\n'+bounds.join('\n')+'\nGenerals\n '+ints.join(' ')+'\nBinaries\n '+bins.join(' ')+'\nEnd\n'};
}
function pack(built,result){
 const o=built.input,get=name=>Number(result.Columns?.[name]?.Primal||0),order=o.loads.map((_,b)=>b).sort((a,b)=>Number(o.loads[b]===o.previousLoad)-Number(o.loads[a]===o.previousLoad));let best=null,lastIssue='';
 for(let attempt=0;attempt<36;attempt++){
  const days=[];let seed=attempt+7;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(const b of order){
   const counts=o.arcs.map(a=>Math.round(get('x_'+b+'_'+a.index))),count=sum(counts),stack=[{node:o.loads[b]===o.previousLoad?o.start:o.origin,arc:null}],path=[];
   if(count>20000)throw Error('تعداد تکرار مسیرها بیش از ظرفیت نمایش است.');
   const priorities=o.arcs.map(()=>random());
   while(stack.length){const top=stack.at(-1),choices=o.arcs.filter(a=>a.origin===top.node&&counts[a.index]>0).sort((a,b)=>priorities[a.index]-priorities[b.index]),a=choices[0];if(a){counts[a.index]--;stack.push({node:a.destination,arc:a});}else{const done=stack.pop();if(done.arc)path.push(done.arc);}}
   if(path.length!==count||sum(counts))throw Error('حلقهٔ بار پیوسته نیست.');path.reverse();let current=null,usage=0;
   for(const a of path){let left=a.flex?get('z_'+b+'_'+a.index):a.km;
    while(left>.0001){if(!current||usage>=1-1e-8||!a.flex&&usage+left/o.caps[a.routeId]>1+1e-8){current={id:'packed-'+o.phase+'-'+days.length,load:o.loads[b],legs:[]};days.push(current);usage=0;}
     const km=round(a.flex?Math.min(left,Math.max(0,Math.floor(((1-usage)*o.caps[a.routeId]+1e-8)*1000)/1000)):left);if(km<=0){current=null;continue;}
     current.legs.push({id:'packed-leg-'+days.length+'-'+current.legs.length,roadId:a.id,routeId:a.routeId,origin:a.origin,destination:a.destination,route:a.name||a.origin+' — '+a.destination,roadKm:a.km,km,loadCondition:o.loads[b],phase:o.phase,cycle:o.phase,routeMap:{...a,origin:a.referenceReverse?a.destination:a.origin,destination:a.referenceReverse?a.origin:a.destination},urbanFlexible:a.flex,needsRoute:false});left=round(left-km);usage+=km/o.caps[a.routeId];
    }
   }
  }
  const issues=validate(o,days);lastIssue=days.length>o.maxDays?'تعداد روزها از حد جستجو بیشتر شد.':issues[0];if(days.length<=o.maxDays&&(!best||days.length<best.length)&&!issues.length)best=days;
 }
 if(!best)throw Error('برنامهٔ روزانهٔ معتبر از پاسخ اولیه ساخته نشد. '+(lastIssue||''));
 const lower=result.Status==='Optimal'?Math.ceil(result.ObjectiveValue-1e-6):o.lowerBound;
 return {days:best,dayCount:best.length+o.prefix.length,remainingDays:best.length,km:sum(Object.values(o.targets)),status:best.length===lower?'Optimal':'Feasible',optimal:best.length===lower,lowerBound:lower+o.prefix.length,warnings:o.warnings,options:{minimum:o.minimum,tolerance:o.tolerance,urbanFlexible:o.urbanFlexible,curbKm:o.curbKm,maxDays:o.maxDays}};
}
function seedInput(input,limit=4){
 const o=prepare(input),paths=(start,reverse=false)=>{const cost=new Map([[start,0]]),path=new Map([[start,[]]]),todo=new Set(o.nodes);while(todo.size){const city=[...todo].sort((a,b)=>(cost.get(a)??Infinity)-(cost.get(b)??Infinity))[0];todo.delete(city);if(!cost.has(city))break;for(const a of o.arcs){const from=reverse?a.destination:a.origin,to=reverse?a.origin:a.destination;if(from!==city||!todo.has(to))continue;const candidate=cost.get(city)+(a.flex?.01:a.km/o.caps[a.routeId]);if(candidate<(cost.get(to)??Infinity)){cost.set(to,candidate);path.set(to,[...path.get(city),a]);}}}return {cost,path};};
 const from=paths(o.start),back=paths(o.origin,true),selected=new Set();
 for(const r of o.required.concat('urban')){
  const choices=o.arcs.filter(a=>a.routeId===r).sort((a,b)=>((from.cost.get(a.origin)??Infinity)+(back.cost.get(a.destination)??Infinity)+a.km/o.caps[r])-((from.cost.get(b.origin)??Infinity)+(back.cost.get(b.destination)??Infinity)+b.km/o.caps[r])),unique=new Set();
  for(const a of choices){const id=a.id.replace(/:reverse$/,'');if(unique.has(id))continue;unique.add(id);for(const edge of [a,...(from.path.get(a.origin)||[]),...(back.path.get(a.destination)||[])])selected.add(edge.id.replace(/:reverse$/,''));if(unique.size>=limit)break;}
 }
 return {...input,catalog:input.catalog.filter(a=>selected.has(a.id))};
}
function solve(runtime,lp,options){
 const model=runtime.createModel({format:'lp',data:lp});
 try{
  model.options.set({...options,mip_feasibility_tolerance:1e-8,primal_feasibility_tolerance:1e-8});model.run();
  const code=model.getModelStatus(),status=code===runtime.constants.modelStatus.optimal?'Optimal':code===runtime.constants.modelStatus.infeasible?'Infeasible':'Time limit reached';
  const out={Status:status,ObjectiveValue:Infinity,Columns:{}};
  if(model.info.get('primal_solution_status')===runtime.constants.solutionStatus.feasible){const values=model.getSolution().colValue;for(let i=0;i<values.length;i++)out.Columns[model.getColName(i)]={Primal:values[i]};out.ObjectiveValue=model.getObjectiveValue();}
  return out;
 }finally{model.dispose();}
}
const api={prepare,model,aggregate,pack,decode,validate,seedInput,solve,kinds,names,curb};if(typeof module==='object'&&module.exports)module.exports=api;else root.BAMCO_DURABILITY_OPTIMIZER=api;
})(typeof self==='object'?self:globalThis);
