// The same normalized, ordered legs feed both views. No map tiles, requests or external PDF fonts.
(function(root){
'use strict';
const W=1480,H=1047,S=2;
const navy='#11384c',green='#006653',muted='#516c7c',light='#d8e6e9',white='#ffffff';
const kinds=['urban','rural','hot','mountain','offroad'];
const ink={urban:'#096bbb',rural:'#00816a',hot:'#c04a17',mountain:'#684bb4',offroad:'#95611b'};
const names={urban:['شهری','Urban','市区'],rural:['برون‌شهری','Interurban','城际'],hot:['گرمسیری','Hot climate','高温'],mountain:['کوهستانی','Mountain','山区'],offroad:['خارج‌جاده','Off-road','越野']};
const plain=v=>(root.BAMCO_PLAIN_HEH||String)(v??'').trim();
const round=n=>Math.round(n*1000)/1000;
function describe(plan){
 if(!Array.isArray(plan)||!plan.length)throw Error('Missing drive program');
 const totals=Object.fromEntries(kinds.map(k=>[k,0])),links=new Map(),cities=new Set();
 let total=0;
 const days=plan.map((d,i)=>{
  let km=0;const legs=[];
  function append(from,to,kind,distance){
   const leg={from,to,kind,km:distance};
   if(!from||!to||!kinds.includes(kind)||!Number.isFinite(distance)||distance<=0)throw Error('Invalid driving route');
   cities.add(from);cities.add(to);legs.push(leg);
   km=round(km+distance);totals[kind]=round(totals[kind]+distance);
   const id=JSON.stringify([[from,to].sort(),kind,from===to?null:distance]);
   if(!links.has(id))links.set(id,{...leg,count:0,back:false,km:0});
   const link=links.get(id);link.count++;link.back||=link.from!==from;link.km=round(link.km+distance);
  }
  for(const leg of d.legs?.length?d.legs:[d]){
   const from=plain(leg.origin||leg.routeMap?.origin||d.origin),to=plain(leg.destination||leg.routeMap?.destination||d.destination);
   const km=Number(leg.km),kind=leg.routeId||d.routeId;
   if(leg.roundTrip&&from!==to){append(from,to,kind,km/2);append(to,from,kind,km/2)}
   else append(from,to,kind,km);
  }
  total=round(total+km);
  return {day:d.day??i+1,legs,km,total};
 });
 return {days,totals,total,links:[...links.values()],cities:[...cities],start:days[0].legs[0].from,end:days.at(-1).legs.at(-1).to};
}
// Bound the graph's complexity per page. Parallel roads share endpoints but keep distinct labels.
function networks(data){
 const pages=[];let page;
 for(const link of data.links){
  const pair=JSON.stringify([link.from,link.to].sort());
  if(!page||new Set([...page.cities,link.from,link.to]).size>21||page.links.length>=25||(page.pairs.get(pair)||0)>=2){
   page={cities:new Set(),links:[],pairs:new Map()};pages.push(page);
  }
  page.cities.add(link.from);page.cities.add(link.to);page.links.push(link);page.pairs.set(pair,(page.pairs.get(pair)||0)+1);
 }
 return pages;
}
// Place vertices on a spaced lattice. Penalize crossings, lines under other labels,
// and long spans. A fixed sequence keeps a vehicle's diagram reproducible.
function positions(page){
 const nodes=[...page.cities].map(name=>({name,loops:[],degree:0})),n=nodes.length;
 const edges=[];
 for(const link of page.links){
  const a=nodes.find(v=>v.name===link.from),b=nodes.find(v=>v.name===link.to);
  if(a===b)a.loops.push(link);
  else {edges.push({a,b,link});a.degree++;b.degree++}
 }
 if(n===1){nodes[0].x=W/2;nodes[0].y=586;return {nodes,edges}}
 const cols=Math.min(7,Math.max(3,Math.ceil(Math.sqrt(n*1.95)))),rows=Math.max(2,Math.ceil(n*1.4/cols));
 const cells=Array.from({length:cols*rows},(_,i)=>({x:i%cols,y:Math.floor(i/cols)}));
 const order=cells.map((_,i)=>i),side=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 const score=()=>{
  let cost=0;
  for(let i=0;i<n;i++){
   const v=nodes[i],p=cells[order[i]];v.x=p.x;v.y=p.y;
   cost+=v.degree*((p.x-(cols-1)/2)**2+(p.y-(rows-1)/2)**2)*.7;
  }
  for(let i=0;i<edges.length;i++){
   const {a,b}=edges[i],dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;
   cost+=7*l2+(dy===0?0:1);
   for(const v of nodes)if(v!==a&&v!==b){
    const t=((v.x-a.x)*dx+(v.y-a.y)*dy)/l2;
    if(t>0&&t<1){const dist2=side(a,b,v)**2/l2;if(dist2<.24)cost+=1500*(.26-dist2)}
   }
   for(let j=0;j<i;j++){
    const {a:c,b:d}=edges[j];
    if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)cost+=460;
   }
  }
  return cost;
 };
 let seed=127,random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 let current=score(),best=current,placement=order.slice();
 const steps=Math.min(6200,n*340);
 for(let i=0;i<steps;i++){
  const a=Math.floor(random()*n),b=Math.floor(random()*order.length);
  [order[a],order[b]]=[order[b],order[a]];
  const value=score();
  if(value<current||random()<Math.exp((current-value)/(80*(1-i/steps)**3+.04))){
   current=value;if(current<best){best=current;placement=order.slice()}
  }else [order[a],order[b]]=[order[b],order[a]];
 }
 for(const axis of ['x','y']){
  const values=placement.slice(0,n).map(id=>cells[id][axis]);
  const min=Math.min(...values),max=Math.max(...values);
  const step=Math.min(axis==='x'?480:255,(axis==='x'?1190:640)/Math.max(1,max-min));
  nodes.forEach((v,i)=>{v[axis]=(axis==='x'?W/2:578)+step*(values[i]-(max+min)/2)});
 }
 return {nodes,edges};
}
function drawing(ctx,data,mode,options,font){
 const lang=options.language||'fa',li=lang==='en'?1:lang==='zh'?2:0,rtl=li===0;
 const tr=(...a)=>a[li],format=new Intl.NumberFormat(rtl?'fa-IR':'en-US',{maximumFractionDigits:3,useGrouping:!rtl});
 const num=v=>format.format(v),km=v=>num(v)+' '+tr('کیلومتر','km','公里');
 const city=s=>rtl?s:root.BAMCO_BANKS?.translation?.(s,lang)??root.BAMCO_I18N?.text?.(s,lang)??s;
 const title=mode==='daily'?tr('پیمایش روزانه','Daily itinerary','每日行程'):tr('شبکه مسیرهای آزمون','Test route network','试验路线网络');
 function box(x,y,w,h,r,fill,border){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
  if(border){ctx.lineWidth=1.6;ctx.strokeStyle=border;ctx.stroke()}
 }
 function line(x,y,u,v,col=light,lw=1.5,dashed=false){
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.strokeStyle=col;ctx.lineWidth=lw;
  if(dashed)ctx.setLineDash([9,6]);ctx.stroke();if(dashed)ctx.setLineDash([]);
 }
 function face(size,bold=true){ctx.font=(bold?'700 ':'400 ')+size+'px '+font}
 function width(s,size){face(size);return ctx.measureText(s).width}
 function label(text,x,y,size,color=navy,max=600,align='center',bold=true){
  face(size,bold);ctx.textAlign=align;ctx.direction=rtl?'rtl':'ltr';ctx.textBaseline='middle';ctx.fillStyle=color;
  ctx.fillText(plain(text),x,y,max);
 }
 function arrow(x,y,dx,dy,col){
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-12*dx+6*dy,y-12*dy-6*dx);
  ctx.lineTo(x-12*dx-6*dy,y-12*dy+6*dx);ctx.closePath();ctx.fillStyle=col;ctx.fill();
 }
 function header(page,count){
  ctx.fillStyle=white;ctx.fillRect(0,0,W,H);
  const front=rtl?W-55:55,last=rtl?55:W-55,align=rtl?'right':'left',end=rtl?'left':'right';
  label(title,front,48,38,navy,750,align);
  label([options.title,num(data.days.length)+' '+tr('روز','days','天'),tr('شروع','From','起点')+' '+city(data.start),tr('پایان','To','终点')+' '+city(data.end)].filter(Boolean).join('   ·   '),front,92,23,muted,980,align);
  label(km(data.total),last,48,38,green,370,end);
  if(+options.target>0){
   label(tr('هدف','Goal','目标')+' '+km(options.target)+'   ·   '+tr('اختلاف','Difference','差值')+' '+km(round(data.total-options.target)),last,92,22,muted,375,end);
  }else label('BAMCO',last,92,20,muted,290,end);
  box(45,126,1390,60,14,'#f3f7fa');
  kinds.forEach((k,i)=>{
   const x=62+(rtl?4-i:i)*276,xx=x+(rtl?202:3);
   line(xx,156,xx+46,156,ink[k],4,k==='offroad');
   label(names[k][li]+'   '+num(data.totals[k]),x+(rtl?188:64),157,22,navy,180,align);
  });
  line(49,992,1431,992);
  label(tr('صفحه','Page','页')+' '+num(page+1)+' / '+num(count),last,1018,20,muted,180,end);
  label(mode==='daily'?tr('مسافت هر بخش روی پیکان آمده است. همه مسافت‌ها بر حسب کیلومتر است.','Each arrow shows its distance in kilometres.','箭头标明各段里程，单位为公里。'):
   tr('عدد کنار مسیر، مسافت هر عبور و ضریب آن تعداد عبور است. حلقه‌ها جمع پیمایش محلی را نشان می‌دهند. مقیاس شماتیک است.','Labels give kilometres per pass and pass count. Loops show local totals. Not to scale.','标注为单次里程及通行次数，环线为当地行驶总里程。示意图不按比例绘制。'),
   front,1018,19,muted,1160,align,false);
 }
 // Fit whole days together when possible. A continued row repeats its boundary city.
 const tableWidth=1076;
 function dayPages(){
  const pages=[[]],capacity=13;
  for(const day of data.days){
   const lines=[];
   let row;
   for(const leg of day.legs){
    const name=city(leg.to),from=city(leg.from);
    const dist=(leg.from===leg.to?names[leg.kind][li]+' ':'')+num(leg.km);
    const endWidth=Math.min(320,width(name,23)+20),space=Math.max(57,width(dist,20)+15);
    if(!row||row.end!==leg.from||row.size+space+endWidth>tableWidth){
     row={day,labels:[{name:from,w:Math.min(320,width(from,23)+20)}],size:Math.min(320,width(from,23)+20)};
     lines.push(row);
    }
    row.labels.push({name,w:endWidth,dist,space,kind:leg.kind});
    row.size+=space+endWidth;row.end=leg.to;
   }
   let page=pages.at(-1);
   if(page.length&&page.length+lines.length>capacity&&lines.length<=capacity){page=[];pages.push(page)}
   for(const [i,row] of lines.entries()){
    if(page.length===capacity){page=[];pages.push(page)}
    page.push({...row,first:i===0,last:i===lines.length-1});
   }
  }
  return pages;
 }
 function dayTable(rows){
  const at=x=>rtl?x:W-x,dir=rtl?-1:1;
  for(const [x,t] of [[1377,tr('روز','Day','天')],[770,tr('ترتیب پیمایش','Route sequence','行驶顺序')],[182,tr('روزانه','Daily','当日')],[88,tr('تجمعی','Total','累计')]])label(t,at(x),217,20,muted,125);
  rows.forEach((row,i)=>{
   const y=267+(rows.length===13?57:62)*i,d=row.day;
   if((d.day%2)===0)box(43,y-28,W-86,56,9,'#f3f7fa');
   line(at(1308),y-30,at(1308),y+30);line(at(231),y-30,at(231),y+30);
   if(row.first||i===0){
    box(at(1377)-21,y-21,42,42,21,navy);label(num(d.day),at(1377),y,22,white,37);
   }else line(at(1377),y-37,at(1377),y+10,'#abc5cf',3);
   if(row.last){label(num(d.km),at(182),y,23,green,78);label(num(d.total),at(88),y,22,navy,83)}
   let cursor=at(1308),extra=(tableWidth-row.size)/(row.labels.length-1);
   row.labels.forEach(({name,w,dist,space,kind},j)=>{
    if(j){
     const x=cursor+dir*(space+extra);
     line(cursor,y+9,x-dir*4,y+9,ink[kind],3.7,kind==='offroad');arrow(x-dir*2,y+9,dir,0,ink[kind]);
     label(dist,(x+cursor)/2,y-10,20,ink[kind],space+extra-6);cursor=x;
    }
    const cx=cursor+dir*w/2;
    if(!j||j===row.labels.length-1)box(cx-w/2+3,y-17,w-6,34,8,'#e1eef4');
    label(name,cx,y,23,navy,w-14);cursor+=dir*w;
   });
  });
 }
 function graph(page){
  const {nodes,edges}=positions(page);
  for(const node of nodes){
   node.label=city(node.name);node.special=node.name===data.start||node.name===data.end;
   node.w=Math.max(node.special?150:107,Math.min(158,width(node.label,25)+38));
   node.h=(node.special?68:50)+32*node.loops.length;
  }
  const offsets=new Map();
  for(const {a,b,link} of edges){
   const col=ink[link.kind],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),u=dx/len,v=dy/len;
   const pair=JSON.stringify([a.name,b.name].sort());
   const offset=page.pairs.get(pair)===2?(offsets.has(pair)?17:-17)*(a.name<b.name?1:-1):0;offsets.set(pair,true);
   const distanceToBorder=node=>Math.min((node.w/2+6)/Math.abs(u),(node.h/2+6)/Math.abs(v));
   const p=distanceToBorder(a),q=distanceToBorder(b);
   const x=a.x+p*u-offset*v,y=a.y+p*v+offset*u,x2=b.x-q*u-offset*v,y2=b.y-q*v+offset*u;
   line(x,y,x2,y2,col,4,link.kind==='offroad');arrow(x2,y2,u,v,col);
   if(link.back)arrow(x,y,-u,-v,col);
   const value=num(link.km/link.count)+(link.count>1?' × '+num(link.count):'');
   const cx=(x+x2)/2,cy=(y+y2)/2;
   const w=Math.min(width(value,21)+15,Math.abs(v)>.4?113:Math.max(45,len-p-q-30));
   const shift=len-p-q<75&&Math.abs(v)<.45?-20:0;
   box(cx-w/2,cy+shift-14,w,28,8,white);label(value,cx,cy+shift,21,col,w-6);
  }
  for(const node of nodes){
   const {x,y,w,h,special,name}=node,top=y-h/2,head=special?68:50;
   box(x-w/2,top+3,w,h,14,'#deebf0');box(x-w/2,top,w,h,14,special?navy:'#f2f7fa',special?navy:'#b8d3df');
   label(node.label,x,top+(special?22:25),25,special?white:navy,w-14);
   if(special)label(data.start===data.end?tr('شروع و پایان','Start and end','起终点'):name===data.start?tr('شروع','Start','起点'):tr('پایان','End','终点'),x,top+50,18,'#c7e9f2',w-10);
   node.loops.forEach((loop,i)=>{
    const yy=top+head+32*i+10,xx=x-w/2+20,col=ink[loop.kind];
    box(x-w/2+6,yy-14,w-12,28,8,white);
    ctx.beginPath();ctx.arc(xx,yy,7,0,Math.PI*1.65);ctx.strokeStyle=col;ctx.lineWidth=2.3;ctx.stroke();
    ctx.beginPath();ctx.moveTo(xx+8,yy-3);ctx.lineTo(xx+1,yy-4);ctx.lineTo(xx+5,yy-10);ctx.fillStyle=col;ctx.fill();
    label(names[loop.kind][li]+' '+num(loop.km),x+10,yy,19,col,w-40);
   });
  }
 }
 const pages=mode==='daily'?dayPages():networks(data);
 return {title,count:pages.length,paint(i){header(i,pages.length);if(mode==='daily')dayTable(pages[i]);else graph(pages[i])}};
}
// A4 landscape. Each JPEG contains the shaped glyphs, lines and arrowheads of exactly one page.
function encode(images,title){
 const parts=[],offsets=[0],bytes=s=>typeof s==='string'?s.length:s.size;
 let pos=0;
 const write=s=>{pos+=bytes(s);parts.push(s)};
 function object(body,stream){
  const id=offsets.length;offsets.push(pos);write(id+' 0 obj\n<< '+body);
  if(stream){write(' /Length '+bytes(stream)+' >>\nstream\n');write(stream);write('\nendstream')}
  else write(' >>');
  write('\nendobj\n');
 }
 write('%PDF-1.4\n');
 object('/Type /Catalog /Pages 2 0 R /PageLayout /SinglePage');
 object('/Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(i*3+4)+' 0 R').join(' ')+']');
 const hex=title.split('').map(c=>c.charCodeAt(0).toString(16).padStart(4,'0')).join('');
 object('/Title <FEFF'+hex+'> /Author (BAMCO)');
 images.forEach((image,i)=>{
  const n=4+i*3;
  object('/Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Route '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R');
  object('/Type /XObject /Subtype /Image /Width '+W*S+' /Height '+H*S+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',image);
  object('','q 841.89 0 0 595.28 0 0 cm /Route Do Q');
 });
 const start=pos;write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(const off of offsets.slice(1))write(String(off).padStart(10,'0')+' 00000 n \n');
 write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R /Info 3 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'});
}
async function create(plan,mode,options={}){
 if(!['overview','daily'].includes(mode))throw Error('Unknown route PDF type');
 const data=describe(plan),language=options.language||'fa';
 const font=root.BAMCO_TYPE?.family?.(language)||'"B Nazanin","Times New Roman",serif';
 if(root.BAMCO_TYPE?.ready)await root.BAMCO_TYPE.ready(language,document,data.cities.join(' '));
 else if(document.fonts?.load)await Promise.all([400,700].map(weight=>document.fonts.load(weight+' 22px '+font,'آزمون')));
 const canvas=document.createElement('canvas');canvas.width=W*S;canvas.height=H*S;
 const ctx=canvas.getContext('2d',{alpha:false});ctx.scale(S,S);
 const renderer=drawing(ctx,data,mode,options,font),images=[];
 try{
  for(let i=0;i<renderer.count;i++){
   renderer.paint(i);
   const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.965));
   if(!image)throw Error('Unable to render a PDF page');
   images.push(image);
  }
  return encode(images,[renderer.title,plain(options.title)].filter(Boolean).join(' - '));
 }finally{canvas.width=canvas.height=1}
}
async function download(plan,mode,options={}){
 const blob=await create(plan,mode,options),a=document.createElement('a');
 a.href=URL.createObjectURL(blob);
 a.download='BAMCO-Route-'+(mode==='daily'?'Daily':'Overview')+'-'+describe(plan).total+'.pdf';
 document.body.append(a);
 try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
}
const api={download,create,describe};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.BAMCO_DRIVE_PDF=api;
})(typeof window==='object'?window:globalThis);
