// Branded, paginated report. Canvas keeps Persian shaping consistent; PDF
// destinations provide a clickable contents page and native chapter bookmarks.
(()=>{
'use strict';
function pdfBlob(pages,width,height,chapters,title){
 const objects=[];const reserve=()=>objects.push(null),set=(id,dict,stream)=>objects[id-1]={dict,stream};
 const hex=value=>'<FEFF'+Array.from(String(value),ch=>{const out=[];for(let i=0;i<ch.length;i++)out.push(ch.charCodeAt(i).toString(16).padStart(4,'0'));return out.join('')}).join('')+'>';
 const catalog=reserve(),root=reserve(),outline=reserve(),info=reserve();
 const refs=pages.map(p=>({page:reserve(),image:reserve(),content:reserve(),links:(p.links||[]).map(reserve)}));
 const items=chapters.map(reserve),pw=595.28,ph=841.89;
 set(catalog,`/Type /Catalog /Pages ${root} 0 R /Outlines ${outline} 0 R /PageMode /UseOutlines /PageLayout /SinglePage`);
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
async function create(d,valid=()=>true){
 await document.fonts?.ready;
 const W=900,H=1273,M=48,B=H-72,A=W-M*2,scale=2;
 const canvas=document.createElement('canvas');canvas.width=W*scale;canvas.height=H*scale;
 const ctx=canvas.getContext('2d',{alpha:false});ctx.scale(scale,scale);
 const teal='#226c54',navy='#143f48',muted='#60796f',pale='#edf5f0',ink='#213f39',line='#dce8e1',gold='#c5aa78',rtl=d.rtl;
 const L=d.reportLabels||{},label=(key,fallback)=>L[key]||fallback;
 const number=x=>Number(x).toLocaleString(d.lang==='fa'?'fa-IR':d.lang==='zh'?'zh-CN':'en-US'),start=rtl?'right':'left',end=rtl?'left':'right';
 const pos=(x,w=0)=>rtl?W-M-x-w:M+x;
 const colors={pass:['#138662','#105e44','#e4f6ed'],conditional:['#bd8b28','#80590e','#fff6df'],revise:['#d47d37','#8e4b23','#fff0e4'],reject:['#c24a5d','#922f43','#fcecf0'],unrated:['#778e86','#3b5f5a','#edf4f2']};
 const [,resultInk,resultTint]=colors[d.decision]||colors.unrated;
 let pages=[],offset=2,y=0,links=[],current=null,subsection=0;
 const chapters=[],frontPages=[],bodyPages=pages;
 function rect(x,y,w,h,color,r=0){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
 function font(size,bold){ctx.font=(bold?'bold ':'')+size+'px '+d.font}
 function text(value,x,y,size,color=ink,align='center',bold=false,max=A){
  font(size,bold);ctx.fillStyle=color;ctx.textAlign=align;ctx.direction=rtl?'rtl':'ltr';ctx.textBaseline='middle';ctx.fillText(String(value??'—'),x,y,max);
 }
 function wrap(value,width,size,bold=false){
  font(size,bold);const out=[];
  for(const para of String(value??'—').split('\n')){
   let line='';for(const word of para.split(/\s+/)){
    const next=line?line+' '+word:word;if(ctx.measureText(next).width<=width){line=next;continue}
    if(line)out.push(line);line='';for(const ch of word){if(line&&ctx.measureText(line+ch).width>width){out.push(line);line=''}line+=ch}
   }out.push(line);
  }return out;
 }
 function paragraph(value,x,top,width,size=16,color=ink,bold=false,align=start){
  const lines=wrap(value,width,size,bold),step=size*1.65;
  lines.forEach((s,i)=>text(s,x,top+i*step,size,color,align,bold,width));return lines.length*step;
 }
 function gradient(){const g=ctx.createLinearGradient(0,0,W,H*.5);g.addColorStop(0,'#122f3d');g.addColorStop(.6,'#174b4d');g.addColorStop(1,'#246c54');return g}
 function begin(plain=false){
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
  const page=offset+pages.length+1;
  rect(M,H-49,A,1,line);text('BAMCO',pos(0),H-25,12,teal,start,true,140);
  if(page>2){text(label('backContents','Contents'),W/2,H-25,13,muted);links.push({page:2,rect:[W/2-65,H-44,130,35]})}
  rect(pos(A-46,46),H-41,46,29,pale,8);text(number(page),pos(A-23),H-25,14,teal,'center',true);
  const image=await new Promise((ok,fail)=>canvas.toBlob(blob=>blob?ok(blob):fail(Error('Page encoding failed')),'image/jpeg',.89));
  if(!valid())throw Error('Case changed');pages.push({image,links});
 }
 async function space(height){if(y+height>B){await finish();begin();return true}return false}
 async function image(src,x,top,w,h){
  const img=new Image();img.src=src;await img.decode();if(!valid())throw Error('Case changed');
  const fit=Math.min(w/img.naturalWidth,h/img.naturalHeight),dw=img.naturalWidth*fit,dh=img.naturalHeight*fit;
  ctx.drawImage(img,x+(w-dw)/2,top+(h-dh)/2,dw,dh);
 }
 async function section(title,id){
  if(current)await finish();
  current={title,id,index:chapters.length+1,page:offset+pages.length+1};subsection=0;chapters.push({...current});begin();
  rect(M,y,A,88,pale,15);rect(pos(16,54),y+17,54,54,teal,12);
  text(number(current.index).padStart(2,d.lang==='fa'?'۰':'0'),pos(43),y+44,24,'#fff','center',true);
  text(title,pos(88),y+43,25,navy,start,true,A-112);y+=115;
 }
 async function heading(title,need=150){
  await space(need);subsection++;
  const no=number(current?.index||1)+'.'+number(subsection);
  rect(pos(0,47),y,47,29,pale,7);text(no,pos(23.5),y+15,13,teal,'center',true);
  text(title,pos(60),y+15,19,navy,start,true,A-63);y+=46;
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
 async function fuelMetrics({heads,rows,symbols}){
  const palette=[['#edf6fc','#27678d'],['#fff6df','#926116'],['#f4effb','#72579c'],[navy,'#fff']],w=(A-30)/4;
  await space(125);
  heads.forEach((name,i)=>{
   const x=pos(i*(w+10),w),[bg,fg]=palette[i],cx=x+w/2;
   rect(x,y,w,104,bg,12);
   symbol(symbols[i],cx+(rtl?1:-1)*56,y+33,27,fg);
   text(rows[0][i],cx+(rtl?-1:1)*12,y+33,26,fg,'center',true,w-77);
   const lines=wrap(name,w-16,14,true);
   lines.forEach((s,j)=>text(s,cx,y+75+(j-(lines.length-1)/2)*19,14,fg,'center',true,w-16));
  });y+=124;
 }
 async function table({heads,rows,widths,band,meters,phases,symbols}){
  const hc={strength:'#246958',review:'#896218',weakness:'#a13e51'}[band]||teal;
  if(!rows.length||rows.length===1&&rows[0].length===1&&heads.length!==1){await space(48);rect(M,y,A,44,pale,8);text(rows[0]?.[0]||label('noData','No data'),W/2,y+22,15,muted);y+=60;return}
  const sizes=heads.map((_,i)=>widths?widths[i]*A/100:A/heads.length),size=heads.length>=7?13:14,step=22;
  const lines=(row,bold=false)=>heads.map((_,i)=>row[i]?.values||!bold&&meters&&i===heads.length-1?['']:wrap(row[i],sizes[i]-(phases&&i===0?44:20),size,bold));
  const head=lines(heads,true),height=cells=>Math.max(1,...cells.map(l=>l.length))*step+18;
  function paint(cells,h,bg,bold=false,row=[],index=-1){
   const phase=phases?.[index],phaseInk={urban:'#236f83',nonUrban:'#1c7259',mixed:'#8a621b',unassigned:'#626c7c',total:'#185449'}[phase];
   rect(M,y,A,h,bg);let dx=0;
   cells.forEach((cell,i)=>{
    const x=pos(dx,sizes[i]),center=x+sizes[i]/2;
    if(i)rect(pos(dx),y,.6,h,bold?'#ffffff36':line);
    if(meters?.[index]&&i===heads.length-1)meter(meters[index],x+12,y+h/2-5,sizes[i]-24);
    else if(phase&&(i===0||i===heads.length-1)){
     if(!i)symbol(symbols[index],x+(rtl?sizes[i]-19:19),y+h/2,19,phaseInk);
     cell.forEach((s,j)=>text(s,center+(i?0:rtl?-11:11),y+h/2+(j-(cell.length-1)/2)*step,i?17:size,phaseInk,'center',true,sizes[i]-(i?16:44)));
    }
    else if(Array.isArray(row[i]?.values))spark(row[i].values,x,y+2,sizes[i],Math.min(h-4,56));
    else cell.forEach((s,j)=>text(s,center,y+h/2+(j-(cell.length-1)/2)*step,size,bold?'#fff':ink,'center',bold,sizes[i]-16));
    dx+=sizes[i];
   });y+=h;rect(M,y-1,A,.6,line);
  }
  const hh=height(head),header=()=>paint(head,hh,hc,true);
  await space(hh+Math.min(160,height(lines(rows[0]))));header();
  for(const [index,row] of rows.entries()){
   const cells=lines(row),h=height(cells);
   if(y+h>B&&h<=B-104-hh){await finish();begin();header()}
   while(cells.some(c=>c.length)){
    if(y+step+18>B){await finish();begin();header()}
    const count=Math.max(1,Math.floor((B-y-18)/step)),part=cells.map(c=>c.splice(0,count));
    const bg={urban:'#eff8fc',nonUrban:'#f1faf5',total:'#dfefe8'}[phases?.[index]];
    paint(part,height(part),bg||(index%2?'#f3f8f5':'#fff'),false,row,index);
   }
  }y+=22;
 }
 async function chart(block){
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
 async function analysis(block){
  if(block.rows[0]?.length!==block.heads.length){await table(block);return}
  for(const [i,row] of block.rows.entries()){
   await heading(number(i+1)+' · '+row[0],220);
   await table({heads:['',row[0]],rows:block.heads.slice(1).map((name,j)=>[name,row[j+1]]),widths:[23,77]});
  }
 }
 async function executive(){
  await section(label('executiveSummary','Executive summary'),'executive');
  rect(M,y,A,154,resultTint,17);
  const scoreX=pos(105);text(d.score,scoreX,y+62,47,resultInk,'center',true,145);text(d.out,scoreX,y+103,16,muted);
  rect(pos(210),y+28,1,98,'#ffffff');text(d.result,pos(240),y+48,27,resultInk,start,true,A-268);
  text(d.weight,pos(240),y+91,17,ink,start,false,A-268);
  if(d.provisional)text(d.provisional,pos(240),y+124,14,muted,start,false,A-268);y+=176;
  text(label('classification','Result classification'),pos(0),y+9,16,navy,start,true);
  const bw=(A-24)/4;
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
  const tones={strength:['#246958','#eaf5ee'],review:['#8f661e','#fcf5e6'],weakness:['#a03e51','#fcedf0']};
  groups.forEach((g,i)=>{const x=pos(i*(gw+12),gw),[fg,bg]=tones[g.key];rect(x,y,gw,86,bg,12);text(number(g.count),x+gw/2,y+29,28,fg,'center',true);text(g.label,x+gw/2,y+62,15,fg,'center',true,gw-16)});y+=109;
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
  rect(M,774,A,118,resultTint,16);text(d.score,pos(90),824,38,resultInk,'center',true,130);text(d.out,pos(90),860,14,muted);
  text(d.result,pos(190),815,25,resultInk,start,true,A-214);text(d.provisional||d.weight,pos(190),855,16,muted,start,false,A-214);
  const top=932,cellW=A/3;
  [[label('reportDate','Report date'),d.date],[label('reportPages','Page count'),number(total)],[d.executive?.metrics?.[0]?.[0]||d.final,d.pct||d.score]].forEach(([name,value],i)=>{
   text(name,pos(cellW*(i+.5)),top,14,muted);text(value,pos(cellW*(i+.5)),top+33,20,navy,'center',true,cellW-18);
  });
  y=1012;text(d.specTitle,pos(0),y,18,navy,start,true);y+=24;
  const specs=d.specs||[],sw=A/Math.max(1,specs.length);rect(M,y,A,104,pale,12);
  specs.forEach(([name,value],i)=>{const center=pos(sw*(i+.5));text(name,center,y+25,14,muted,'center',false,sw-12);paragraph(value,center,y+58,sw-14,16,ink,true,'center')});
  await finish();
 }
 async function contents(){
  begin();rect(M,y,A,107,pale,16);text(label('contents','Report contents'),pos(24),y+42,30,navy,start,true,A-48);text(d.title,pos(24),y+78,16,muted,start,false,A-48);y+=137;
  const rowH=Math.min(62,(B-y-30)/Math.max(1,chapters.length));
  for(const chapter of chapters){
   rect(M,y,A,rowH-8,chapter.index%2?pale:'#fff',10);rect(pos(12,38),y+7,38,rowH-22,teal,7);
   text(number(chapter.index).padStart(2,d.lang==='fa'?'۰':'0'),pos(31),y+(rowH-8)/2,16,'#fff','center',true);
   text(chapter.title,pos(65),y+(rowH-8)/2,18,navy,start,true,A-155);
   text(number(chapter.page),pos(A-31),y+(rowH-8)/2,18,teal,'center',true,55);
   links.push({page:chapter.page,rect:[M,y,A,rowH-8]});y+=rowH;
  }await finish();
 }
 await executive();
 for(const [index,b] of d.blocks.entries()){
  if(b.section){await section(b.label,b.section);continue}
  if(b.label){
   const next=d.blocks[index+1],bounds=b.svg?.match(/viewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number);
   const chartHeight=bounds?Math.min(b.height,A*bounds[3]/bounds[2]):b.height;
   await heading(b.label,b.svg?chartHeight+(next?.legend?120:68):b.pictures?380:next?.heads?165:180);
  }
  if(b.kind==='fuelMetrics')await fuelMetrics(b);
  else if(b.heads)await (b.kind==='analysis'?analysis(b):table(b));
  if(b.svg)await chart(b);
  if(b.pictures)await pictures(b.pictures);
  if(b.legend){
   const height=Math.ceil(b.legend.length/3)*28+18;await space(height);
   b.legend.forEach(([name,color],i)=>{const dx=(i%3)*A/3,top=y+12+Math.floor(i/3)*28;rect(pos(dx+4,10),top-5,10,10,color,5);text(name,pos(dx+24),top,14,ink,start,false,A/3-38)});y+=height;
  }
 }
 await finish();pages=frontPages;offset=0;await cover(bodyPages.length+2);await contents();
 return pdfBlob([...frontPages,...bodyPages],canvas.width,canvas.height,chapters,d.subtitle+' - '+d.title);
}
window.BAMCO_REPORT_PDF={create};
})();
