// Branded, paginated report. Canvas keeps Persian shaping consistent; PDF
// destinations provide a clickable contents page and native chapter bookmarks.
(()=>{
'use strict';
const display=value=>(window.BAMCO_PLAIN_HEH||window.BAMCO_I18N?.plainHeh||String)(value);
function pdfBlob(pages,width,height,chapters,title){
 const objects=[];const reserve=()=>objects.push(null),set=(id,dict,stream)=>objects[id-1]={dict,stream};
 const hex=value=>'<FEFF'+Array.from(display(value),ch=>{const out=[];for(let i=0;i<ch.length;i++)out.push(ch.charCodeAt(i).toString(16).padStart(4,'0'));return out.join('')}).join('')+'>';
 const catalog=reserve(),root=reserve(),outline=reserve(),info=reserve();
 const refs=pages.map(p=>({page:reserve(),image:reserve(),content:reserve(),links:(p.links||[]).map(reserve)}));
 const items=chapters.map(reserve),pw=595.28,ph=841.89;
 set(catalog,`/Type /Catalog /Pages ${root} 0 R /Outlines ${outline} 0 R /PageMode /${pages.length===1?'UseNone':'UseOutlines'} /PageLayout /SinglePage`);
 set(root,`/Type /Pages /Count ${pages.length} /Kids [${refs.map(r=>r.page+' 0 R').join(' ')}]`);
 set(info,`/Title ${hex(title)} /Author ${hex('BAMCO')} /Creator ${hex('BAMCO Vehicle Assessment')}`);
 set(outline,`/Type /Outlines /Count ${chapters.length}`+(items.length?` /First ${items[0]} 0 R /Last ${items.at(-1)} 0 R`:''));
 chapters.forEach((c,i)=>{
  if(!refs[c.page-1])throw Error('Invalid chapter page');
  set(items[i],`/Title ${hex(c.title)} /Parent ${outline} 0 R`+(i?` /Prev ${items[i-1]} 0 R`:'')+(i+1<items.length?` /Next ${items[i+1]} 0 R`:'')+` /Dest [${refs[c.page-1].page} 0 R /Fit]`);
 });
 pages.forEach((p,i)=>{
  const r=refs[i];
  set(r.page,`/Type /Page /Parent ${root} 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /P ${r.image} 0 R >> >> /Contents ${r.content} 0 R`+(r.links.length?` /Annots [${r.links.map(id=>id+' 0 R').join(' ')}]`:''));
  set(r.image,`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,p.image);
  set(r.content,'',`q ${pw} 0 0 ${ph} 0 0 cm /P Do Q`);
  (p.links||[]).forEach((link,j)=>{
   if(!refs[link.page-1])throw Error('Invalid contents link');
   const [x,y,w,h]=link.rect,rect=[x/900*pw,(1273-y-h)/1273*ph,(x+w)/900*pw,(1273-y)/1273*ph].map(n=>n.toFixed(2)).join(' ');
   set(r.links[j],`/Type /Annot /Subtype /Link /Rect [${rect}] /Border [0 0 0] /Dest [${refs[link.page-1].page} 0 R /Fit]`);
  });
 });
 const parts=[],offsets=[0];let position=0;
 function write(part){parts.push(part);position+=typeof part==='string'?part.length:part.size}
 write('%PDF-1.4\n');
 objects.forEach((o,i)=>{
  offsets[i+1]=position;write((i+1)+' 0 obj\n<< '+o.dict);
  if(o.stream!==undefined){write(' /Length '+(typeof o.stream==='string'?o.stream.length:o.stream.size)+' >>\nstream\n');write(o.stream);write('\nendstream')}else write(' >>');
  write('\nendobj\n');
 });
 const xref=position;write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(const n of offsets.slice(1))write(String(n).padStart(10,'0')+' 00000 n \n');
 write(`trailer\n<< /Size ${offsets.length} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
 return new Blob(parts,{type:'application/pdf'});
}
// Pagination, single-page preview and download share all text measurements,
 // section breaks, table splitting and cover/contents rules.
async function render(d,valid,{measure=false,page=0,layout}={}){
 const chosen=page>2?layout.chapters.findLast(c=>c.page<=page):null;
 // An export can use a different font from the open dashboard. Preload the
 // glyphs used by this report before measuring lines and drawing the pages.
 if(document.fonts?.load){
  const glyphs=new Set();
  function collect(value){
   if(typeof value==='string'){
    if(!value.startsWith('data:'))for(const ch of value.match(/\p{Script=Han}/gu)||[])glyphs.add(ch);
   }else if(value&&typeof value==='object')Object.values(value).forEach(collect);
  }
  if(d.lang==='zh')collect([d.title,d.subtitle,d.reportLabels,d.specs,d.blocks,d.executive,d.bands,d.weight,d.result]);
  const sample=d.lang==='zh'?'Vehicle 0123 车辆评估'+[...glyphs].join(''):d.lang==='en'?'Vehicle report 0123456789':'گزارش ارزیابی ۰۱۲۳۴۵۶۷۸۹ Vehicle 0123456789';
  await Promise.all([400,700].map(weight=>document.fonts.load(weight+' 18px '+d.font,sample).catch(()=>{})));
 }
 await document.fonts?.ready;
 const W=900,H=1273,M=48,B=H-72,A=W-M*2,scale=2;
 const canvas=document.createElement('canvas');canvas.width=measure?1:W*scale;canvas.height=measure?1:H*scale;
 const ctx=canvas.getContext('2d',{alpha:false});ctx.scale(scale,scale);
 const teal='#226c54',navy='#143f48',muted='#60796f',pale='#edf5f0',ink='#213f39',line='#dce8e1',gold='#c5aa78',rtl=d.rtl;
 const L=d.reportLabels||{},label=(key,fallback)=>L[key]||fallback;
 const number=x=>Number(x).toLocaleString(d.lang==='fa'?'fa-IR':d.lang==='zh'?'zh-CN':'en-US'),start=rtl?'right':'left',end=rtl?'left':'right';
 const pos=(x,w=0)=>rtl?W-M-x-w:M+x;
 const colors={pass:['#69a546','#3b671d','#edf7db'],approval:['#138662','#105e44','#e4f6ed'],conditional:['#bd8b28','#80590e','#fff6df'],revise:['#d47d37','#8e4b23','#fff0e4'],reject:['#c24a5d','#922f43','#fcecf0'],unrated:['#778e86','#3b5f5a','#edf4f2']};
 const [,resultInk,resultTint]=colors[d.decision]||colors.unrated;
 let pages=[],offset=2,y=0,links=[],current=null,subsection=0;
 const chapters=[],frontPages=[],bodyPages=pages;
 const anchors={};
 let anchor;
 let paint=!measure,deadline=Date.now()+32;
 if(chosen){
  offset=chosen.page-1;
  chapters.push(...layout.chapters.slice(0,chosen.index-1));
 }
 // Decode each illustration once, including for long reports.
 const roadImages=new Map(),roadScenes=new Map();
 async function decodeSvg(key,svg,cache){
  if(measure||d.onePage||!svg)return;
  const img=new Image(),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  try{img.src=url;await img.decode();cache.set(key,img)}finally{URL.revokeObjectURL(url)}
 }
 await Promise.all(Object.entries(d.roads||{}).flatMap(([key,{svg,scene}])=>[
  decodeSvg(key,svg,roadImages),decodeSvg(key,scene,roadScenes)
 ]));
 const artwork=new Map();
 await Promise.all(Object.entries(d.artwork||{}).map(([key,svg])=>decodeSvg(key,svg,artwork)));
 function illustrate(key,x,cy,size){
  const img=artwork.get(key);
  if(!img)return false;
  const h=size*104/112;
  ctx.drawImage(img,x-size/2,cy-h/2,size,h);
  return true;
 }
 function roadImage(key,x,cy,size){
  const img=roadImages.get(key);
  if(img)ctx.drawImage(img,x-size/2,cy-size/2,size,size);
 }
 function rect(x,y,w,h,color,r=0){if(!paint)return;ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
 function font(size,bold){ctx.font=(bold?'bold ':'')+size+'px '+d.font}
 function text(value,x,y,size,color=ink,align='center',bold=false,max=A){
  if(!paint)return;
  font(size,bold);ctx.fillStyle=color;ctx.textAlign=align;ctx.direction=rtl?'rtl':'ltr';ctx.textBaseline='middle';ctx.fillText(display(value??'—'),x,y,max);
 }
 function wrap(value,width,size,bold=false){
  font(size,bold);const out=[];
  for(const para of display(value??'—').split('\n')){
   let line='';for(const word of para.split(/\s+/)){
    const next=line?line+' '+word:word;if(ctx.measureText(next).width<=width){line=next;continue}
    if(line)out.push(line);line='';for(const ch of word){if(line&&ctx.measureText(line+ch).width>width){out.push(line);line=''}line+=ch}
   }out.push(line);
  }return out;
 }
 function proseLine(s,x,y,width,size,more){
  font(size,false);
  const chinese=d.lang==='zh',units=chinese?Array.from(s):s.split(/\s+/);
  const free=width-ctx.measureText(s).width;
  if(!more||units.length<3||free<0||free>width*.22||(!chinese&&free>units.length*size*.75)){
   text(s,x,y,size,ink,start,false,width);return;
  }
  const gap=(free+(chinese?0:(units.length-1)*ctx.measureText(' ').width))/(units.length-1);
  for(const word of units){
   text(word,x,y,size,ink,start,false,width);
   x+=(rtl?-1:1)*(ctx.measureText(word).width+gap);
  }
 }
 function paragraph(value,x,top,width,size=16,color=ink,bold=false,align=start){
  const lines=wrap(value,width,size,bold),step=size*1.65;
  lines.forEach((s,i)=>text(s,x,top+i*step,size,color,align,bold,width));return lines.length*step;
 }
 function gradient(){const g=ctx.createLinearGradient(0,0,W,H*.5);g.addColorStop(0,'#122f3d');g.addColorStop(.6,'#174b4d');g.addColorStop(1,'#246c54');return g}
 function begin(plain=false){
  paint=!measure&&(!page||page===offset+pages.length+1);
  ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);links=[];
  if(!plain){
   rect(0,0,W,5,teal);text(d.brand,pos(0),32,18,navy,start,true,330);
   text(current?.title||d.subtitle,pos(A),32,15,teal,end,false,420);
   text(d.title,pos(0),62,14,muted,start,false,575);text(d.date,pos(A),62,14,muted,end);
   rect(M,84,A,1,line);
  }y=104;
 }
 async function finish(){
  if(!valid())throw Error('Case changed');
  if(!paint){
   pages.push(null);
   if(Date.now()>deadline){
    await new Promise(resolve=>setTimeout(resolve,0));
    if(!valid())throw Error('Case changed');
    deadline=Date.now()+32;
   }
   return;
  }
  const page=offset+pages.length+1;
  rect(M,H-49,A,1,line);text('BAMCO',pos(0),H-25,12,teal,start,true,140);
  if(d.onePage)text(L.executiveSummary,W/2,H-25,15,muted);
  if(page>2){text(label('backContents','Contents'),W/2,H-25,13,muted);links.push({page:2,rect:[W/2-65,H-44,130,35]})}
  rect(pos(A-46,46),H-41,46,29,pale,8);text(number(page),pos(A-23),H-25,14,teal,'center',true);
  if(layout)throw new PreviewReady(canvas);
  const image=await new Promise((ok,fail)=>canvas.toBlob(blob=>blob?ok(blob):fail(Error('Page encoding failed')),'image/jpeg',.89));
  if(!valid())throw Error('Case changed');pages.push({image,links});
 }
 async function space(height){if(y+height>B){await finish();begin();return true}return false}
 async function image(src,x,top,w,h){
  if(!paint)return;
  const img=new Image();img.src=src;await img.decode();if(!valid())throw Error('Case changed');
  const fit=Math.min(w/img.naturalWidth,h/img.naturalHeight),dw=img.naturalWidth*fit,dh=img.naturalHeight*fit;
  ctx.drawImage(img,x+(w-dw)/2,top+(h-dh)/2,dw,dh);
 }
 async function section(title,id){
  if(current)await finish();
  current={title,id,index:chapters.length+1,page:offset+pages.length+1};subsection=0;chapters.push({...current});begin();
  const art=d.chapterArt?.[id];
  rect(M,y,A,88,art?.wash||pale,15);rect(pos(16,54),y+17,54,54,art?.ink||teal,12);
  if(art&&!illustrate(id,pos(A-51),y+44,86)){rect(pos(A-70,54),y+17,54,54,'#ffffffc0',15);symbol(art.path,pos(A-43),y+44,30,art.ink)}
  text(number(current.index).padStart(2,d.lang==='fa'?'۰':'0'),pos(43),y+44,24,'#fff','center',true);
  text(title,pos(88),y+43,25,navy,start,true,A-172);y+=115;
 }
 async function heading(title,need=150,art){
  const left=art?96:60,width=A-left-6;
  const lines=wrap(title,width,18,true),extra=Math.max(0,lines.length-1)*25;
  await space(need+extra);subsection++;
  const no=number(current?.index||1)+'.'+number(subsection);
  rect(pos(0,47),y,47,29,pale,7);text(no,pos(23.5),y+15,13,teal,'center',true);
  if(art&&!illustrate(art.id,pos(73),y+15,39))symbol(art.path,pos(73),y+15,24,art.ink);
  lines.forEach((s,i)=>text(s,pos(left),y+15+i*25,18,navy,start,true,width));y+=46+extra;
 }
 function spark(values,x,top,w,h){
  if(!values.length){text('—',x+w/2,top+h/2,13,muted);return}
  const xy=values.map((v,i)=>[x+8+(w-16)*(values.length===1?.5:i/(values.length-1)),top+h-6-(h-12)*v/10]);
  ctx.beginPath();ctx.strokeStyle=teal;ctx.lineWidth=1.6;xy.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.stroke();
  xy.forEach(([a,b],i)=>{ctx.beginPath();ctx.fillStyle=values[i]<4?'#b74e60':values[i]<8?'#d6983c':teal;ctx.arc(a,b,values.length>22?1.2:2.6,0,Math.PI*2);ctx.fill()});
 }
 function meter(m,x,top,w,large=false){
  const [base,light,fg,tint]=m.colors,h=large?13:7,tag=large?88:63;
  const bx=rtl?x:x+w-tag;
  rect(bx,top-(large?14:10),tag,large?28:20,tint,12);
  text(m.percent,bx+tag/2,top,large?16:12,fg,'center',true,tag-8);
  text(m.count,rtl?x+w:x,top,large?15:12,navy,start,large,w-tag-5);
  const barY=top+(large?21:13),width=w*m.value/100;
  rect(x,barY,w,h,'#e7eeeb',h/2);
  if(width>0){
   const left=rtl?x+w-width:x,g=ctx.createLinearGradient(rtl?left+width:left,0,rtl?left:left+width,0);
   g.addColorStop(0,base);g.addColorStop(1,light);
   rect(left,barY,width,h,g,h/2);
   if(large&&width>h)rect(rtl?left+3:left+width-10,barY+3,7,7,'#fff',3.5);
  }
 }
 function symbol(path,x,cy,size,color){
  if(!path||typeof Path2D==='undefined')return;
  ctx.save();ctx.translate(x-size/2,cy-size/2);ctx.scale(size/24,size/24);
  ctx.lineWidth=1.8;ctx.strokeStyle=color;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke(new Path2D(path));ctx.restore();
 }
 async function metrics({heads,rows,symbols,images}){
  const palette=[['#edf6fc','#27678d'],['#fff6df','#926116'],['#f4effb','#72579c'],[navy,'#fff'],['#edf4f1',muted]],w=(A-10*(heads.length-1))/heads.length;
  await space(125);
  heads.forEach((name,i)=>{
   const x=pos(i*(w+10),w),[bg,fg]=palette[i],cx=x+w/2;
   rect(x,y,w,104,bg,12);
   if(!illustrate(images?.[i],cx+(rtl?1:-1)*(w/2-31),y+33,55))symbol(symbols[i],cx+(rtl?1:-1)*(w/2-31),y+33,27,fg);
   text(rows[0][i],cx+(rtl?-1:1)*12,y+33,26,fg,'center',true,w-77);
   const lines=wrap(name,w-16,14,true);
   lines.forEach((s,j)=>text(s,cx,y+75+(j-(lines.length-1)/2)*19,14,fg,'center',true,w-16));
  });y+=124;
 }
 async function fuelRange({heads,rows}){
  await space(106);
  rect(M,y,A,88,'#eff8f6',13);
  const mid=W/2;
  for(let dx=48;dx<A*.18;dx+=12){
   rect(mid+dx,y+45,6,2,'#9ccaba',1);
   rect(mid-dx-6,y+45,6,2,'#9ccaba',1);
  }
  illustrate('car1',mid,y+42,83);
  heads.forEach((head,i)=>{
   const x=pos(i?A*.8:A*.2),ink=i?'#22664f':'#235f79';
   text(head,x,y+25,15,ink,'center',false,A*.36);
   text(rows[0][i],x,y+58,25,ink,'center',true,A*.36);
  });
  y+=106;
 }
 async function highlights(items){
  const width=(A-12*(items.length-1))/items.length;
  const lines=items.map(a=>wrap(a.items.map(i=>i.name).join(' · '),width-28,15));
  const h=94+Math.max(...lines.map(a=>a.length))*22;
  await space(h+22);
  items.forEach((a,i)=>{
   const x=pos(i*(width+12),width),cx=x+width/2;
   rect(x,y,width,h,a.wash,14);
   const sx=cx+(rtl?1:-1)*(width/2-42),labelX=cx+(rtl?-1:1)*33;
   if(!illustrate(a.symbol,sx,y+43,71))symbol(a.path,sx,y+43,32,a.ink);
   text(a.label,labelX,y+25,15,a.ink,'center',true,width-85);
   text('\u2066'+a.value+' / '+a.scale+'\u2069',labelX,y+58,24,a.ink,'center',true,width-85);
   lines[i].forEach((s,k)=>text(s,cx,y+92+k*22,15,ink,'center',false,width-22));
  });
  y+=h+20;
 }
 const tones={strength:['#246958','#eaf5ee'],review:['#8f661e','#fcf5e6'],weakness:['#a03e51','#fcedf0']};
 async function criterionCards({heads,rows,criteria,meters,grades}){
  const gap=14,w=(A-gap)/2;
  for(let i=0;i<rows.length;i+=2){
   const pair=rows.slice(i,i+2),labels=pair.map(row=>wrap(row[0],w-108,17,true));
   const header=Math.max(73,Math.max(...labels.map(a=>a.length))*23+15),h=header+108;
   await space(h+gap);
   pair.forEach((row,j)=>{
    const x=pos(j*(w+gap),w),a=criteria[i+j],center=x+w/2;
    rect(x,y,w,h,line,15);rect(x+1,y+1,w-2,h-2,'#fff',14);
    rect(x+1,y+1,w-2,header,a.wash,14);
    const sx=x+(rtl?w-44:44);
    if(!illustrate(a.id,sx,y+header/2,72))symbol(a.path,sx,y+header/2,34,a.ink);
    labels[j].forEach((s,k)=>text(s,center+(rtl?-1:1)*36,y+header/2+(k-(labels[j].length-1)/2)*23,17,a.ink,'center',true,w-100));
    const top=y+header;
    for(let k=0;k<3;k++){
     const cx=x+w*((rtl?2-k:k)+.5)/3;
     text(heads[k+1],cx,top+18,13,muted,'center',false,w/3-6);
     const [fg,bg]=!k&&tones[grades[i+j]]||[ink,null];
     if(bg)rect(cx-34,top+30,68,25,bg,9);
     text(row[k+1],cx,top+43,17,fg,'center',true,w/3-10);
    }
    const progress=meters[i+j];
    meter({...progress,count:heads[4]+'   '+progress.count},x+14,top+76,w-28);
   });
   y+=h+gap;
  }
 }
 async function bandChart(groups){
  const total=groups.reduce((sum,g)=>sum+g.count,0);
  if(!total)return;
  await space(212);
  rect(M,y,A,186,'#f5faf8',16);
  const cx=pos(119),cy=y+93;
  let angle=-Math.PI/2;
  for(const [i,g] of groups.entries()){
   const next=angle+2*Math.PI*g.count/total,sy=y+66+i*39,[fg,bg]=tones[g.key];
   if(g.count){ctx.beginPath();ctx.arc(cx,cy,67,angle,next);ctx.strokeStyle=g.color;ctx.lineWidth=16;ctx.stroke()}
   angle=next;
   if(!illustrate(g.key,pos(246),sy,40))symbol(g.path,pos(246),sy,21,fg);
   text(g.label,pos(276),sy,16,fg,start,true,298);
   text(number(g.count),pos(615),sy,18,navy,'center',true,68);
   rect(pos(668,104),sy-15,104,30,bg,10);
   text(number(Math.round(g.count/total*1000)/10)+(d.lang==='fa'?'٪':'%'),pos(720),sy,16,fg,'center',true,94);
  }
  text(number(total),cx,cy,34,navy,'center',true,97);
  text(label('scoredSubs','Scored subcriteria'),pos(233),y+26,18,navy,start,true,510);
  y+=206;
 }
 // Match the dashboard's art and mileage values. Reserve each pair as a unit,
 // including additional title lines on days that contain several routes.
 const tripWidth=(A-14)/2,tripBody=tripWidth-150;
 function tripLayout(block,index){
  const daily=block.group==='days',program=block.group==='routes',row=block.rows[index];
  const title=wrap(row[daily?2:0],tripBody,18,true);
  const type=daily?row[3]:program?row[1]:'';
  const lines=type?wrap(type,daily?tripBody:tripBody-94,14,true):[];
  const height=(daily?132:180)+(title.length-1)*23+Math.max(0,lines.length-(daily?0:1))*18;
  return {title,lines,height,row,daily,first:daily?4:program?3:2};
 }
 function tripPair(block,first){
  const pair=block.panels.slice(first,first+2).map((_,i)=>tripLayout(block,first+i));
  return {pair,h:Math.max(...pair.map(p=>p.height))};
 }
 async function roadPanels(block){
  const {panels,heads,symbols,caption}=block;
  if(!panels.length){await space(50);text(block.rows[0][0],pos(0),y+18,15,muted,start);y+=45;return}
  for(let offset=0;offset<panels.length;offset+=2){
   const {pair,h}=tripPair(block,offset);
   if(h>B-155){
    await table({...block,rows:pair.map(p=>p.row)});
    continue;
   }
   if(await space(h+12)){
    text(caption,pos(0),y+9,16,navy,start,true);
    y+=28;
   }
   pair.forEach(({title,lines,row,daily,first},j)=>{
    const {kind,coverage,dayLabel,keys}=panels[offset+j];
    const {ink:fg,wash,accent=teal,sky=line}=d.roads[kind]||{ink:muted,wash:pale};
    const x=pos(j*(tripWidth+14),tripWidth),left=x+14,at=dx=>left+(rtl?tripBody-dx:dx);
    rect(x,y,tripWidth,h,sky,17);rect(x+1,y+1,tripWidth-2,h-2,wash,16);
    const bg=ctx.createLinearGradient(x,y,x+tripWidth,y);
    bg.addColorStop(0,'#ffffff');bg.addColorStop(.8,'#ffffff28');
    rect(x+1,y+1,tripWidth-2,h-2,bg,16);
    const scene=roadScenes.get(kind);
    if(scene){
     const artHeight=Math.min(156,h-2),artWidth=artHeight*180/208;
     ctx.save();ctx.beginPath();ctx.roundRect(x+1,y+1,tripWidth-2,h-2,16);ctx.clip();
     ctx.drawImage(scene,x+tripWidth-1-artWidth,y+h-1-artHeight,artWidth,artHeight);ctx.restore();
    }else{
     const parts=keys||[kind],size=Math.min(65,118/Math.ceil(parts.length/2));
     parts.forEach((key,i)=>roadImage(key,x+tripWidth-66+(i%2-.5)*size,y+h/2+(Math.floor(i/2)-(Math.ceil(parts.length/2)-1)/2)*size,size));
    }
    const tagY=y+(daily?19:25+23*title.length);
    title.forEach((s,i)=>text(s,at(0),y+(daily?43:20)+i*23,18,navy,start,true,tripBody));
    const badge=74,origin=daily?0:tripBody-badge;
    rect(at(origin+(rtl?badge:0)),tagY-11,badge,22,wash,8);
    text(dayLabel,at(origin+badge/2),tagY,14,fg,'center',true,badge-7);
    if(daily)text(row[1],at(tripBody),tagY,14,muted,end,false,tripBody-badge-4);
    lines.forEach((s,i)=>text(s,at(0),tagY+(daily?24+title.length*23:0)+i*18,14,fg,start,true,daily?tripBody:tripBody-badge-8));
    const bottom=y+h,count=daily?2:3,col=tripBody/count;
    for(let i=0;i<count;i++){
     const cx=at((i+.5)*col),cy=bottom-(daily?41:86);
     symbol(symbols[i],cx,cy-17,14,['#477fc0','#14856b','#bd7919'][i]);
     text(heads[first+i],cx,cy,13,muted,'center',false,col-4);
     text(row[first+i],cx,cy+23,18,i===1?fg:ink,'center',true,col-4);
    }
    if(!daily){
     text(heads[first+3],at(0),bottom-35,14,fg,start,false,tripBody-91);
     text(row[first+3],at(tripBody),bottom-35,17,fg,end,true,91);
     rect(left,bottom-19,tripBody,8,wash,4);
     if(coverage){
      const size=tripBody*coverage,tx=rtl?left+tripBody-size:left;
      const grad=ctx.createLinearGradient(at(0),0,at(tripBody),0);
      grad.addColorStop(0,sky);grad.addColorStop(1,accent);
      rect(tx,bottom-19,size,8,grad,4);
      if(size>9)rect(rtl?tx+2:tx+size-6,bottom-17,4,4,'#fff',2);
     }
    }
   });
   y+=h+12;
  }
 }
 async function table({heads,rows,widths,proseColumn,band,equipmentState,meters,criteria,roadColumn,grades,gradeColumn,bedLevels,bedColumn}){
  const hc=equipmentState==='required'?'#96432e':{strength:'#246958',review:'#896218',weakness:'#a13e51'}[band]||teal;
  if(!rows.length||rows.length===1&&rows[0].length===1&&heads.length!==1){await space(48);rect(M,y,A,44,pale,8);text(rows[0]?.[0]||label('noData','No data'),W/2,y+22,15,muted);y+=60;return}
  const sizes=heads.map((_,i)=>widths?widths[i]*A/100:A/heads.length),size=heads.length>=7?13:14,step=22;
  const roadKeys=index=>(roadColumn?.keys[index]||[]).filter(key=>roadImages.has(key));
  const lines=(row,bold=false,index=-1)=>heads.map((_,i)=>{
   if(row[i]?.values||!bold&&meters&&i===heads.length-1)return [''];
   const inset=criteria&&i===0?44:20;
   const body=wrap(row[i],sizes[i]-inset,size,bold);
   if(roadColumn?.index===i&&roadKeys(index).length)body.unshift('');
   return body;
  });
  const head=lines(heads,true),height=cells=>Math.max(1,...cells.map(l=>l.length))*step+18;
  function paint(cells,h,bg,bold=false,row=[],index=-1){
   rect(M,y,A,h,bg);let dx=0;
   cells.forEach((cell,i)=>{
    const x=pos(dx,sizes[i]),center=x+sizes[i]/2;
    if(i)rect(pos(dx),y,.6,h,bold?'#ffffff36':line);
    if(meters?.[index]&&i===heads.length-1)meter(meters[index],x+12,y+h/2-5,sizes[i]-24);
    else if(criteria?.[index]&&i===0){
     const art=criteria[index],cx=x+(rtl?sizes[i]-21:21);
     if(!illustrate(art.id,cx,y+h/2,Math.min(h,38)))symbol(art.path,cx,y+h/2,19,art.ink);
     cell.forEach((s,j)=>text(s,center+(rtl?-14:14),y+h/2+(j-(cell.length-1)/2)*step,size,ink,'center',false,sizes[i]-44));
    }
    else if(roadColumn?.index===i&&roadKeys(index).length&&cell[0]===''){
     const keys=roadKeys(index),w=Math.min(30,(sizes[i]-6)/keys.length),top=y+h/2-(cell.length-1)*step/2;
     keys.forEach((key,k)=>roadImage(key,center+(k-(keys.length-1)/2)*w*(rtl?-1:1),top-2,w));
     cell.slice(1).forEach((s,j)=>text(s,center,top+(j+1)*step+2,size,ink,'center',false,sizes[i]-12));
    }
    else if(!bold&&rtl&&bedLevels&&(/^[+−]/.test(row[i])||String(row[i]).includes('↔'))){
     cell.forEach((s,j)=>text('\u2066'+s+'\u2069',center,y+h/2+(j-(cell.length-1)/2)*step,size,ink,'center',false,sizes[i]-16));
    }
    else if(!bold&&i===bedColumn&&Number.isInteger(bedLevels?.[index])){
     const [fg,tint]=[['#146242','#e0f6e8'],['#386526','#e9f6e1'],['#755808','#fff4ba'],['#934710','#ffebd4'],['#9b2940','#ffe3e8']][bedLevels[index]];
     rect(x+3,y+3,sizes[i]-6,h-6,tint,6);
     cell.forEach((s,j)=>text(s,center,y+h/2+(j-(cell.length-1)/2)*step,size,fg,'center',false,sizes[i]-16));
    }
    else if(i===gradeColumn&&tones[grades?.[index]]&&cell.length){
     const [fg,tint]=tones[grades[index]],w=Math.min(sizes[i]-8,61);
     rect(center-w/2,y+h/2-13,w,26,tint,9);
     text(cell.join(' '),center,y+h/2,size,fg,'center',true,w-4);
    }
    else if(Array.isArray(row[i]?.values))spark(row[i].values,x,y+2,sizes[i],Math.min(h-4,56));
    else if(!bold&&i===proseColumn)cell.forEach((s,j)=>proseLine(s,pos(dx+10),y+h/2+(j-(cell.length-1)/2)*step,sizes[i]-20,size,j+1<cell.length));
    else cell.forEach((s,j)=>text(s,center,y+h/2+(j-(cell.length-1)/2)*step,size,bold?'#fff':ink,'center',bold,sizes[i]-16));
    dx+=sizes[i];
   });y+=h;rect(M,y-1,A,.6,line);
  }
  const hh=height(head),header=()=>paint(head,hh,hc,true);
  await space(hh+Math.min(160,height(lines(rows[0],false,0))));header();
  for(const [index,row] of rows.entries()){
   const cells=lines(row,false,index),h=height(cells);
   if(y+h>B&&h<=B-104-hh){await finish();begin();header()}
   while(cells.some(c=>c.length)){
    if(y+step+18>B){await finish();begin();header()}
    const count=Math.max(1,Math.floor((B-y-18)/step)),part=cells.map(c=>c.splice(0,count));
    const stripe=equipmentState==='required'?'#fff5ef':'#f3f8f5';
    paint(part,height(part),index%2?stripe:'#fff',false,row,index);
   }
  }y+=22;
 }
 async function chart(block){
  const bounds=block.svg.match(/viewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number);
  if(bounds&&!paint){
   const h=Math.min(block.height,A*bounds[3]/bounds[2]);
   await space(h+18);
   if(!paint){y+=h+22;return}
  }
  const doc=new DOMParser().parseFromString(block.svg,'image/svg+xml'),root=doc.documentElement;if(doc.querySelector('parsererror'))throw Error('Chart encoding failed');
  const [,,w,h]=root.getAttribute('viewBox').split(' ').map(Number);root.setAttribute('width',w*2);root.setAttribute('height',h*2);root.style.fontFamily=d.font;root.style.minWidth='';
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'})),height=Math.min(block.height,A*h/w);
  await space(height+18);try{await image(url,M,y,A,height)}finally{URL.revokeObjectURL(url)}y+=height+22;
 }
 async function pictures(list){
  const gap=18,w=(A-gap)/2,h=240;
  for(let i=0;i<list.length;i+=2){
   const pair=list.slice(i,i+2),caption=Math.max(...pair.map(([name])=>wrap(name,w-24,14).length))*22;
   await space(h+caption+40);
   for(const [j,[name,src]] of pair.entries()){
    const x=pos(j*(w+gap),w);rect(x,y,w,h+caption+24,pale,12);await image(src,x+8,y+8,w-16,h-8);
    paragraph(name,x+w/2,y+h+16,w-24,14,navy,true,'center');
   }y+=h+caption+42;
  }
 }
 async function notes(block){
  if(!block.notes.length)return table(block);
  for(const [index,meta] of block.notes.entries()){
   const row=block.rows[index],{art,score,band}=meta;
   const subject=wrap(row.slice(2,-1).join(' · '),A-180,16,true);
   const routes=block.roadColumn.keys[index].filter(key=>roadImages.has(key));
   const context=wrap([row[0].replace(/\n/g,' · '),row[1]].filter(Boolean).join('    ·    '),A-88-routes.length*31,14);
   const body=wrap(row.at(-1),A-92,16);
   const header=32+subject.length*23+context.length*21;
   if(header>550){
    await table({...block,rows:[row],roadColumn:{index:1,keys:[routes]}});
    continue;
   }
   const maxLines=Math.floor((B-104-header-35)/24);
   for(let i=0;i<body.length;i+=maxLines){
    const part=body.slice(i,i+maxLines),height=header+part.length*24+32;
    await space(height+2);
    rect(M,y,A,height,line,14);rect(M+1,y+1,A-2,height-2,'#fff',14);
    if(!illustrate(meta.category,pos(33),y+33,56))symbol(art.path,pos(33),y+33,25,art.ink);
    subject.forEach((s,j)=>text(s,pos(66),y+23+j*23,16,navy,start,true,A-180));
    if(score){
     const [fg,bg]=tones[band];
     rect(pos(A-98,83),y+10,83,29,bg,9);
     text('\u2066'+score+'\u2069',pos(A-56.5),y+24,15,fg,'center',true,79);
    }
    const metaY=y+27+subject.length*23;
    context.forEach((s,j)=>text(s,pos(66),metaY+j*21,14,muted,start,false,A-88-routes.length*31));
    routes.forEach((key,j)=>roadImage(key,pos(A-30-j*31),metaY,29));
    rect(M+11,y+header,A-22,height-header-11,art.wash,9);
    symbol(d.quoteIcon,pos(34),y+header+20,17,art.ink);
    part.forEach((s,j)=>proseLine(s,pos(55),y+header+22+j*24,A-92,16,i+j+1<body.length));
    y+=height+15;
   }
  }
 }
 async function opinions(items){
  if(!items.length){text(label('noData','No data'),pos(0),y+18,17,muted,start);return}
  const step=28,frame=72,full=Math.floor((B-104-frame)/step);
  for(const item of items){
   // Keep the body as plain text. Wrap each item independently so continuation
   // lines keep the hanging indent, without repeating a bullet on a page break.
   const paragraphs=String(item.body).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
   const lines=[];
   paragraphs.forEach((value,i)=>{
    const bullet=/^•\s*/.test(value),heading=!bullet&&paragraphs[i+1]?.startsWith('•');
    const indent=bullet?46:22,width=A-indent-22;
    const parts=wrap(value.replace(/^•\s*/,''),width,17,heading);
    parts.forEach((s,j)=>lines.push({s,indent,width,heading,first:!j,bullet:bullet&&!j,more:j<parts.length-1}));
   });
   for(let i=0;i<lines.length;){
    const left=lines.length-i;
    const needed=!i&&item!==items[0]&&left<=full?left:Math.min(left,3);
    await space(frame+step*needed);
    let stop=i+Math.min(left,Math.floor((B-y-frame)/step));
    // Move a short, split item and its heading together to the next page.
    if(stop<lines.length){
     let keep=stop;
     while(keep>i&&(!lines[keep].first||lines[keep-1].heading))keep--;
     if(keep>i&&stop-keep<=5)stop=keep;
    }
    const h=frame+(stop-i)*step;
    rect(M,y,A,h,line,14);rect(M+1,y+1,A-2,h-2,'#fff',14);
    rect(M+8,y+8,A-16,40,pale,10);
    symbol(d.quoteIcon,pos(30),y+28,18,teal);
    text(item.author,pos(51),y+28,16,teal,start,true,A-337);
    text(item.date,pos(A-22),y+28,14,muted,end,false,242);
    for(let j=i;j<stop;j++){
     const {s,indent,width,heading,bullet,more}=lines[j],cy=y+60+(j-i+.5)*step;
     if(bullet)rect(pos(25,7),cy-3.5,7,7,teal,3.5);
     if(heading)text(s,pos(indent),cy,17,navy,start,true,width);
     else proseLine(s,pos(indent),cy,width,17,more&&!(rtl&&/[a-z]/i.test(s)));
    }
    y+=h+16;i=stop;
   }
  }
 }
 async function analysis(block){
  if(block.rows[0]?.length!==block.heads.length){await table(block);return}
  for(const [i,row] of block.rows.entries()){
   await heading(number(i+1)+' · '+row[0],220);
   await table({proseColumn:1,heads:['',row[0]],rows:block.heads.slice(1).map((name,j)=>[name,row[j+1]]),widths:[23,77]});
  }
 }
 async function executive(){
  await section(label('executiveSummary','Executive summary'),'executive');
  rect(M,y,A,154,resultTint,17);
  const scoreX=pos(105);
  if(Number.isFinite(d.rawScore)){
   ctx.save();ctx.lineWidth=9;ctx.lineCap='round';
   const begin=Math.PI*.75;
   for(const [color,fraction] of [['#fff',1],[resultInk,d.rawScore/100]]){
    ctx.beginPath();ctx.arc(scoreX,y+79,61,begin,begin+Math.PI*1.5*fraction);ctx.strokeStyle=color;ctx.stroke();
   }
   ctx.restore();
  }
  text(d.score,scoreX,y+68,36,resultInk,'center',true,96);text(d.out,scoreX,y+102,15,muted);
  rect(pos(210),y+28,1,98,'#ffffff');text(d.result,pos(240),y+48,27,resultInk,start,true,A-268);
  text(d.weight,pos(240),y+91,17,ink,start,false,A-268);
  if(d.provisional)text(d.provisional,pos(240),y+124,14,muted,start,false,A-268);y+=176;
  text(label('classification','Result classification'),pos(0),y+9,16,navy,start,true);
  const count=d.bands?.length||1,bw=(A-8*(count-1))/count;
  (d.bands||[]).forEach(([range,name,key],i)=>{
   const x=pos(i*(bw+8),bw),[border,fg,bg]=colors[key]||colors.unrated,active=d.decision===key;
   rect(x,y+29,bw,60,active?border:bg,10);if(active)rect(x+2,y+31,bw-4,56,bg,8);
   text(name,x+bw/2,y+46,14,fg,'center',true,bw-12);text(range,x+bw/2,y+70,13,fg,'center',false,bw-12);
  });y+=104;
  const metrics=d.executive?.metrics||[],mw=(A-24)/3;
  metrics.forEach(([name,value],i)=>{const x=pos(i*(mw+12),mw);rect(x,y,mw,92,pale,12);text(value,x+mw/2,y+34,28,teal,'center',true,mw-20);text(name,x+mw/2,y+68,15,muted,'center',false,mw-16)});y+=117;
  const progress=d.executive?.meter||{value:d.progress*100,percent:d.pct,colors:[teal,teal,teal,pale]};
  meter({...progress,count:d.answered},M,y+8,A,true);y+=64;
  const groups=d.executive?.groups||[],gw=(A-24)/3;

  groups.forEach((g,i)=>{const x=pos(i*(gw+12),gw),[fg,bg]=tones[g.key];rect(x,y,gw,86,bg,12);if(!illustrate(g.key,x+gw/2+(rtl?1:-1)*65,y+29,51))symbol(g.path,x+gw/2+(rtl?1:-1)*52,y+29,24,fg);text(number(g.count),x+gw/2,y+29,28,fg,'center',true);text(g.label,x+gw/2,y+62,15,fg,'center',true,gw-16)});y+=109;
  await heading(label('priorityScores','Lowest-scoring subcriteria'),240);
  await table({heads:d.executive?.attentionHeads||['Criterion','Subcriterion','Score'],rows:d.executive?.attention?.length?d.executive.attention:[[label('noData','No data')]],widths:[24,62,14]});
 }
 async function cover(total){
  current=null;begin(true);rect(0,0,W,385,gradient());
  ctx.save();ctx.strokeStyle='#ffffff12';ctx.lineWidth=1;
  for(const r of [160,225,290,355]){ctx.beginPath();ctx.arc(rtl?80:W-80,80,r,0,Math.PI*2);ctx.stroke()}ctx.restore();
  text(d.brand,pos(0),77,26,'#fff',start,true,A-80);rect(pos(0,72),113,72,3,gold);
  text(d.subtitle,pos(0),179,43,'#fff',start,true,A-30);
  text(label('executiveEdition','Comprehensive vehicle assessment'),pos(0),230,19,'#badacf',start,false,A-30);
  let size=31;while(size>20&&wrap(d.title,A-20,size,true).length>2)size--;
  paragraph(d.title,pos(0),290,A-20,size,'#fff',true);
  const photo=d.pictures?.[0]?.[1];
  if(photo){rect(M,420,A,325,'#f3f8f5',20);await image(photo,M+20,434,A-40,292)}
  else{
   rect(M,420,A,325,pale,20);ctx.save();ctx.strokeStyle='#cadfd3';ctx.lineWidth=1.4;
   for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(W/2,638,320-i*35,72-i*7,0,0,Math.PI*2);ctx.stroke()}ctx.restore();
   text('BAMCO',W/2,538,58,teal,'center',true,A-60);text(label('executiveEdition','Vehicle assessment'),W/2,606,20,muted);
  }
  const details=[[label('reportDate','Report date'),d.date],[label('reportPages','Page count'),number(total)]];
  if(d.executive){
   rect(M,774,A,118,resultTint,16);text(d.score,pos(90),824,38,resultInk,'center',true,130);text(d.out,pos(90),860,14,muted);
   text(d.result,pos(190),815,25,resultInk,start,true,A-214);text(d.provisional||d.weight,pos(190),855,16,muted,start,false,A-214);
   details.push([d.executive.metrics?.[0]?.[0]||d.final,d.pct||d.score]);
  }else{
   rect(M,792,A,123,pale,16);rect(W/2,814,1,79,line);
  }
  const top=d.executive?932:837,cellW=A/details.length;
  details.forEach(([name,value],i)=>{
   text(name,pos(cellW*(i+.5)),top,14,muted);text(value,pos(cellW*(i+.5)),top+33,20,navy,'center',true,cellW-18);
  });
  if(!d.specs?.length)return finish();
  y=1012;text(d.specTitle,pos(0),y,18,navy,start,true);y+=24;
  const specs=d.specs||[],sw=A/Math.max(1,specs.length);rect(M,y,A,138,pale,12);
  specs.forEach(([name,value],i)=>{const center=pos(sw*(i+.5));symbol(d.specIcons?.[i],center,y+26,23,teal);text(name,center,y+56,14,muted,'center',false,sw-12);paragraph(value,center,y+87,sw-14,16,ink,true,'center')});
  await finish();
 }
 async function contents(){
  begin();rect(M,y,A,107,pale,16);text(label('contents','Report contents'),pos(24),y+42,30,navy,start,true,A-48);text(d.title,pos(24),y+78,16,muted,start,false,A-48);y+=137;
  const rowH=Math.min(62,(B-y-30)/Math.max(1,chapters.length));
  for(const chapter of chapters){
   const art=d.chapterArt?.[chapter.id];
   rect(M,y,A,rowH-8,art?.wash||(chapter.index%2?pale:'#fff'),10);rect(pos(12,38),y+7,38,rowH-22,art?.ink||teal,7);
   if(art&&!illustrate(chapter.id,pos(79),y+(rowH-8)/2,Math.min(49,rowH-8)))symbol(art.path,pos(79),y+(rowH-8)/2,23,art.ink);
   text(number(chapter.index).padStart(2,d.lang==='fa'?'۰':'0'),pos(31),y+(rowH-8)/2,16,'#fff','center',true);
   text(chapter.title,pos(art?105:65),y+(rowH-8)/2,18,navy,start,true,A-155);
   text(number(chapter.page),pos(A-31),y+(rowH-8)/2,18,teal,'center',true,55);
   links.push({page:chapter.page,rect:[M,y,A,rowH-8]});y+=rowH;
  }await finish();
 }
 // A self-contained decision sheet has no separate cover or table of contents.
 if(d.onePage){
  const chapter={id:'executive',index:1,title:L.executiveSummary,page:1};
  if(measure)return {total:1,chapters:[chapter],anchors:{}};
  offset=0;begin(true);
  const e=d.executive;
  const sized=(s,x,y,max,size,color=ink,bold=false,align=start)=>{
   const value=String(s||'—').replace(/\s+/g,' ').trim();
   font(size,bold);
   while(size>15&&ctx.measureText(value).width>max)font(--size,bold);
   text(value,x,y,size,color,align,bold,max);
  };
  const dark='#102334',deep='#0b1c2b',mint='#55e0c3',slate='#536a78',rule='#d8e2e5';
  const swatch={strength:'#008874',review:'#dc9327',weakness:'#c64c46'};
  const accent=({approval:mint,pass:mint,conditional:'#ffd07b',revise:'#ffae78',reject:'#ff9188'})[d.decision]||'#c4d2da';
  function stroke(x1,y1,x2,y2,c,width=1){
   ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();
  }
  function shape(path,fill,outline,width=1){
   const p=new Path2D(path);
   if(fill){ctx.fillStyle=fill;ctx.fill(p)}
   if(outline){ctx.strokeStyle=outline;ctx.lineWidth=width;ctx.stroke(p)}
  }
  function circle(x,y,r,fill,border,width=1){
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
   if(fill){ctx.fillStyle=fill;ctx.fill()}
   if(border){ctx.lineWidth=width;ctx.strokeStyle=border;ctx.stroke()}
  }
  // Body-class illustration used only when there is no cover photograph.
  function profile(){
   const truck=e.body==='pickup',saloon=e.body==='sedan';
   const roof=truck?'M152 78L204 30Q215 21 238 20L358 20Q383 20 387 34L393 81H555L560 94':
    saloon?'M137 79L214 35Q235 23 288 23Q352 22 381 35L468 74L544 83L559 96':
    'M137 79L207 29Q221 20 250 19L442 19Q474 20 489 34L549 79L559 96';
   const shell=roof+'L559 149L541 160L510 160Q508 98 456 99Q404 100 402 162H173Q169 99 118 99Q67 100 65 157L18 151L9 137L16 100Q22 90 43 88Z';
   ctx.save();ctx.translate(rtl?22:878,116);ctx.scale(rtl?.91:-.91,.91);
   for(let i=0;i<8;i++)stroke(19,24+i*24,551,24+i*24,'#c6ffe70d');
   for(let i=0;i<14;i++)stroke(18+i*41,10,18+i*41,207,'#c6ffe70c');
   stroke(0,200,573,200,'#78bbbe6b');
   for(const x of [118,456]){
    stroke(x,2,x,218,'#83e3d84a');stroke(x-6,9,x+6,9,mint,1.3);
    stroke(x-6,208,x+6,208,mint,1.3);
   }
   const metal=ctx.createLinearGradient(0,23,0,165);
   ['#f0fcff','#8aaabd','#c7dce4','#638297','#244759','#83a9b5'].forEach((c,i)=>metal.addColorStop([0,.33,.51,.57,.88,1][i],c));
   shape(shell,metal,'#b3d6e0',1.8);
   shape('M18 106L141 88L550 92L550 99L148 97L18 113Z','#c6f5f78c');
   shape('M171 104L405 103L359 133L192 139Z','#20445860');
   shape('M171 151H407L398 166H177Z','#0a1a29');
   stroke(182,157,393,157,'#9cc8d3',2);
   const glass=ctx.createLinearGradient(0,28,30,85);
   glass.addColorStop(0,'#38667c');glass.addColorStop(1,'#0c2032');
   shape('M171 77L217 35Q225 29 240 29H280L277 76Z',glass,'#152c3e',4);
   shape(truck?'M292 29H360Q374 30 377 42L381 76H292Z':saloon?'M292 30Q360 29 384 44L433 74H292Z':'M292 28H425L452 75H292Z',glass,'#152c3e',4);
   if(!truck&&!saloon)shape('M439 30L472 36L523 75H465Z',glass,'#152c3e',4);
   shape('M226 33H245L208 74H189Z M313 33H340L306 73H295V55Z','#dcfbff22');
   shape('M171 81L168 121L181 150H389L392 82M284 78V150',null,'#203c4a',1.6);
   for(const x of [250,352])rect(x,87,20,4,'#1a3747',2);
   shape('M166 78L174 64L194 64L191 76L178 79Z',dark,'#b0d1db',1.3);
   if(truck){stroke(398,79,553,79,'#101c28',5);stroke(397,82,397,148,'#284152',2)}
   shape('M20 99L70 96L55 108H16Z','#d4fff7',mint,2);
   shape('M543 91H558V121H549Z','#da6550');
   shape('M9 115H48L35 138H10ZM522 140H564V151L528 155Z',deep);
   for(const x of [118,456]){
    circle(x,154,49,'#071625','#1b3444',4);
    circle(x,154,41,'#152c3c','#426271',1);
    circle(x,154,31,'#0c1a28','#c9dde4',3);
    for(let i=0;i<8;i++){
     ctx.save();ctx.translate(x,154);ctx.rotate(i*Math.PI/4);
     shape('M-3 -8L-5 -29H2L5 -12L2 -6Z','#94b0bd');
     stroke(-2,-28,1,-9,'#def2f5',1);ctx.restore();
    }
    circle(x,154,10,'#223b4a','#c2dae3',2);circle(x,154,4,mint);
   }
   ctx.restore();
  }
  const sky=ctx.createLinearGradient(0,0,W,352);
  sky.addColorStop(0,'#0a1c2e');sky.addColorStop(.52,'#173c4b');sky.addColorStop(1,'#0a1b2b');
  rect(0,0,W,346,sky);
  for(let i=0;i<18;i++)stroke(180+i*28,347,380+i*28,0,'#b7fff509');
  for(let i=0;i<3;i++){
   const x=pos(i*11,8);
   shape('M'+x+' 43l9 -19h7l-9 19Z',i===2?'#ffffff':mint);
  }
  sized(d.brand,pos(51),34,310,18,'#d7eff2',true);
  sized([L.scope,d.date].filter(Boolean).join('     /     '),pos(A),34,411,16,'#c0d5da',false,end);
  stroke(M,59,W-M,59,'#b6dadd42');
  sized(d.title,pos(0),94,A,33,'#fff',true);
  const photo=d.pictures?.[0]?.[1];
  if(photo){
   try{await image(photo,pos(323,482),126,482,202)}
   catch(error){if(!valid())throw error;profile()}
  }else profile();
  const grade=d.bands.find(b=>b[2]===d.decision)?.[1]?.split(' · ')[0]||'—';
  const result=d.result.split(' · ').at(-1);
  text(grade,pos(45),193,95,accent,'center',true,97);
  stroke(pos(105),152,pos(105),224,'#a4ced070');
  sized(d.score,pos(122),183,155,47,'#ffffff',true);
  sized(d.out,pos(125),220,145,16,'#b9d1da');
  sized(result,pos(0),261,297,23,accent,true);
  sized([d.provisional,L.pending].filter(Boolean).join(' · ')||d.answered,pos(0),302,300,17,'#d7e4ea');
  const w=A/3;
  rect(0,346,W,113,'#edf4f5');
  e.metrics.forEach(([key,value],i)=>{
   const at=i*w;
   if(i)stroke(pos(at),368,pos(at),438,'#c4d4d8');
   const cx=pos(at+31);
   ctx.save();ctx.translate(cx-13,389);
   shape(['M1 9L8 16L24 0M1 22H25','M0 22L7 0H19L26 22M13 1V6M13 10V15M13 19V23','M2 23V1H16V23M0 23H18M5 5H13V11H5ZM16 14H20V20Q25 23 25 17V7L21 3'][i],null,'#157d76',2.2);ctx.restore();
   sized(value,pos(at+62),388,w-73,32,dark,true);
   sized(key,pos(at+15),427,w-28,16,slate);
  });
  const primary=e.attention[0];
  const lead=primary?primary[1]:e.strengths[0]?.[1]||L.noData;
  const leadColor=primary?'#aa4927':'#087868';
  rect(pos(0,5),493,5,99,leadColor);
  sized(primary?L.focus:L.highlight,pos(24),505,A-30,18,leadColor,true);
  sized(lead,pos(24),542,A-137,30,dark,true);
  if(primary||e.strengths.length)text((primary||e.strengths[0])[2]+(rtl?' از ':' / ')+number(10),pos(A),542,24,leadColor,end,true,100);
  const actionLines=wrap(L.action,A-29,18);
  const mid=Math.ceil(actionLines.length/2);
  if(actionLines.length===1)sized(L.action,pos(24),581,A-29,19,slate);
  else{
   sized(actionLines.slice(0,mid).join(' '),pos(24),576,A-29,18,slate);
   sized(actionLines.slice(mid).join(' '),pos(24),600,A-29,18,slate);
  }
  stroke(M,621,W-M,621,rule);
  const groups=e.groups,total=groups.reduce((sum,g)=>sum+g.count,0);
  sized(L.distributionTitle,pos(0),658,A-175,22,dark,true);
  sized(L.scoredSubs+'   '+number(total),pos(A),658,270,16,slate,false,end);
  let edge=0;
  rect(M,693,A,13,'#e2e9ec');
  for(const [i,g] of groups.entries()){
   const span=total?A*g.count/total:0,color=swatch[g.key];
   if(span)rect(pos(edge,span),693,span,13,color);
   edge+=span;
   const at=i*w;
   circle(pos(at+6),738,5,color);
   sized(g.label,pos(at+20),738,w-85,17,slate);
   text(number(g.count),pos(at+w-17),738,22,dark,end,true,52);
  }
  stroke(M,774,W-M,774,rule);
  function findings(rows,title,at,color){
   const width=(A-52)/2;
   sized(title,pos(at),816,width-32,22,dark,true);
   circle(pos(at+width-10),816,5,color);
   if(!rows.length)sized(L.empty,pos(at),878,width,18,slate);
   rows.slice(0,3).forEach(([criterion,sub,score],i)=>{
    const y=863+i*103;
    sized(criterion,pos(at),y,width-72,15,slate);
    text(score,pos(at+width),y+9,23,color,end,true,61);
    const lines=wrap(sub,width-4,18,true),split=Math.ceil(lines.length/2);
    [lines.slice(0,split),lines.slice(split)].forEach((part,j)=>{
     if(part.length)sized(part.join(' '),pos(at),y+30+j*22,width,18,dark,true);
    });
    const v=Number(String(score).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace('٫','.'));
    rect(pos(at,width),y+73,width,4,'#e4ecef',2);
    if(v>0)rect(pos(at,width*v/10),y+73,width*v/10,4,color,2);
   });
  }
  stroke(W/2,803,W/2,1150,rule);
  findings(e.attention,L.priorities,0,'#b85530');
  findings(e.strengths,L.positive,(A+52)/2,swatch.strength);
  sized(d.weight,pos(0),1191,A-325,16,slate);
  sized(L.out10,pos(A),1191,295,16,slate,false,end);
  await finish();
  return pdfBlob(pages,canvas.width,canvas.height,[chapter],d.subtitle+' - '+d.title);
 }
 if(page===1){offset=0;await cover(layout.total)}
 if(page===2){offset=1;chapters.push(...layout.chapters);await contents()}
 if(d.executive&&(!chosen||chosen.id==='executive'))await executive();
 let omit=!!chosen;
 for(const [index,b] of d.blocks.entries()){
  if(b.section)omit=b.section==='prompt'||(chosen&&b.section!==chosen.id);
  if(omit)continue;
  if(b.section){await section(b.label,b.section);continue}
  if(measure){
   const key=b.part||b.band||b.group||b.equipmentState||b.kind;
   anchor=key?current.id+'.'+key:null;
  }
  if(b.label){
   const next=d.blocks[index+1],bounds=b.svg?.match(/viewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number);
   const chartHeight=bounds?Math.min(b.height,A*bounds[3]/bounds[2]):b.height;
   await heading(b.label,b.svg?chartHeight+(next?.legend?120:current?.id==='trends'?215:68):b.pictures?380:next?.kind==='roadPanels'&&next.panels.length?tripPair(next,0).h+60:next?.heads?175:180,b.art);
  }
  if(anchor)anchors[anchor]??=offset+pages.length+1;
  if(b.kind==='metrics')await metrics(b);
  else if(b.kind==='fuelRange')await fuelRange(b);
  else if(b.kind==='highlights')await highlights(b.items);
  else if(b.kind==='criteria')await criterionCards(b);
  else if(b.kind==='bandChart')await bandChart(b.groups);
  else if(b.kind==='roadPanels')await roadPanels(b);
  else if(b.kind==='notes')await notes(b);
  else if(b.kind==='opinions')await opinions(b.items);
  else if(b.heads)await (b.kind==='analysis'?analysis(b):table(b));
  if(b.svg)await chart(b);
  if(b.pictures)await pictures(b.pictures);
  if(b.legend){
   const height=Math.ceil(b.legend.length/3)*28+18;await space(height);
   b.legend.forEach(([name,color],i)=>{const dx=(i%3)*A/3,top=y+12+Math.floor(i/3)*28;rect(pos(dx+4,10),top-5,10,10,color,5);text(name,pos(dx+24),top,14,ink,start,false,A/3-38)});y+=height;
  }
 }
 if(current)await finish();
 if(page)throw Error('Page unavailable');
 if(measure)return {total:bodyPages.length+2,chapters,anchors};
 pages=frontPages;offset=0;await cover(bodyPages.length+2);await contents();
 return pdfBlob([...frontPages,...bodyPages],canvas.width,canvas.height,chapters,d.subtitle+' - '+d.title);
}
// End the traversal even inside a long table as soon as the requested page is painted.
class PreviewReady{constructor(canvas){this.canvas=canvas}}
async function preview(d,layout,page,valid=()=>true){
 if(!Number.isInteger(page)||page<1||page>layout.total)throw RangeError('Invalid page');
 try{await render(d,valid,{page,layout})}
 catch(error){if(error instanceof PreviewReady)return error.canvas;throw error}
}
window.BAMCO_REPORT_PDF={
 create:(d,valid=()=>true)=>render(d,valid),
 paginate:(d,valid=()=>true)=>render(d,valid,{measure:true}),
 preview
};
})();
