// Produce the entire report locally. Canvas preserves Persian shaping and
// embedded photographs. Each page is compressed before the next page is drawn.
(()=>{
'use strict';
function pdfBlob(images,width,height){
 const parts=[],offsets=[0];let position=0;
 function write(part){parts.push(part);position+=typeof part==='string'?part.length:part.size}
 function object(id,dictionary,stream){
  offsets[id]=position;write(id+' 0 obj\n<< '+dictionary);
  if(stream){
   write(' /Length '+(typeof stream==='string'?stream.length:stream.size)+' >>\nstream\n');
   write(stream);write('\nendstream');
  }else write(' >>');
  write('\nendobj\n');
 }
 write('%PDF-1.4\n');
 object(1,'/Type /Catalog /Pages 2 0 R');
 object(2,'/Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(i*3+3)+' 0 R').join(' ')+']');
 images.forEach((image,i)=>{
  const page=3*i+3;
  object(page,'/Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /P '+(page+1)+' 0 R >> >> /Contents '+(page+2)+' 0 R');
  object(page+1,'/Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',image);
  object(page+2,'','q 595.28 0 0 841.89 0 0 cm /P Do Q');
 });
 const start=position;
 write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(const offset of offsets.slice(1))write(String(offset).padStart(10,'0')+' 00000 n \n');
 write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'});
}
async function create(d,valid=()=>true){
 await document.fonts?.ready;
 const W=900,H=1273,M=42,B=H-62,A=W-M*2,scale=2,images=[];
 const canvas=document.createElement('canvas');canvas.width=W*scale;canvas.height=H*scale;
 const ctx=canvas.getContext('2d',{alpha:false});ctx.scale(scale,scale);
 const teal='#226c54',navy='#143f48',muted='#54756c',pale='#edf6f1',ink='#213f39',line='#d6e7de',rtl=d.rtl;
 const number=x=>x.toLocaleString(d.lang==='fa'?'fa-IR':'en-US'),start=rtl?'right':'left',end=rtl?'left':'right';
 const pos=(x,w=0)=>rtl?W-M-x-w:M+x;
 let y=0;
 function rect(x,y,w,h,color,r=0){
  ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
 }
 function font(size,bold){ctx.font=(bold?'bold ':'')+size+'px '+d.font}
 function text(value,x,y,size,color=ink,align='center',bold=false,max=A){
  font(size,bold);ctx.fillStyle=color;ctx.textAlign=align;ctx.direction=rtl?'rtl':'ltr';ctx.textBaseline='middle';
  ctx.fillText(String(value??'—'),x,y,max);
 }
 function wrap(value,width,size,bold=false){
  font(size,bold);
  const out=[];
  for(const para of String(value??'—').split('\n')){
   let line='';
   for(const word of para.split(/\s+/)){
    const next=line?line+' '+word:word;
    if(ctx.measureText(next).width<=width){line=next;continue}
    if(line)out.push(line);line='';
    for(const ch of word){
     if(line&&ctx.measureText(line+ch).width>width){out.push(line);line=''}
     line+=ch;
    }
   }
   out.push(line);
  }
  return out;
 }
 function gradient(){
  const g=ctx.createLinearGradient(M,0,W-M,0);g.addColorStop(0,'#102d3e');g.addColorStop(.6,'#144752');g.addColorStop(1,'#1c6256');return g;
 }
 function begin(){
  ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);rect(0,0,W,7,gradient());
  text(d.brand,pos(0),35,20,navy,start,true,380);text(d.subtitle,pos(A),35,17,teal,end,true,340);
  text(d.title,pos(0),66,17,muted,start,false,590);text(d.date,pos(A),66,15,muted,end);
  rect(M,88,A,1,line);y=106;
 }
 async function finish(){
  if(!valid())throw Error('Case changed');
  rect(M,H-47,A,1,line);text('BAMCO    /    '+d.title,pos(0),H-25,13,muted,start,false,650);
  rect(pos(A-42,42),H-38,42,26,pale,9);text(number(images.length+1),pos(A-21),H-24,15,teal,'center',true);
  images.push(await new Promise((ok,fail)=>canvas.toBlob(blob=>blob?ok(blob):fail(Error('Page encoding failed')),'image/jpeg',.91)));
 }
 async function space(height){
  if(y+height>B){await finish();begin();return true}return false;
 }
 async function image(src,x,top,w,h){
  if(!src){text('—',x+w/2,top+h/2,20,muted);return}
  const img=new Image();img.src=src;await img.decode();
  const fit=Math.min(w/img.naturalWidth,h/img.naturalHeight);
  const dw=img.naturalWidth*fit,dh=img.naturalHeight*fit;
  ctx.drawImage(img,x+(w-dw)/2,top+(h-dh)/2,dw,dh);
 }
 async function pictures(list,count,h){
  const gap=10,w=(A-gap*(count-1))/count;
  for(let i=0;i<list.length;i+=count){
   await space(h+44);
   for(const [j,[name,src]] of list.slice(i,i+count).entries()){
    const x=pos(j*(w+gap),w);rect(x,y,w,h+32,pale,11);
    await image(src,x+6,y+5,w-12,h-6);
    text(name,x+w/2,y+h+16,15,navy,'center',true,w-12);
   }
   y+=h+44;
  }
 }
 async function cover(){
  const colors={
   pass:['#138662','#105e44','#e4f6ed'],conditional:['#bf8b19','#80590e','#fff6d8'],
   revise:['#da7029','#984015','#ffeddf'],reject:['#cb485e','#9b3045','#ffeaef'],
   unrated:['#6f8985','#3b5f5a','#edf4f2']
  };
  const [accent,label,tint]=colors[d.decision]||colors.unrated;
  const photo=d.pictures[0]?.[1],photoWidth=photo?300:0,mid=pos(185+(A-photoWidth-185)/2);
  rect(M,y,A,186,line,17);rect(M+1,y+1,A-2,184,'#f9fcfa',16);
  const cx=pos(96),cy=y+94,r=68,arc=Math.PI*1.5,zero=Math.PI*.75;
  const progress=Math.min(100,Math.max(0,d.rawScore||0))/100;
  ctx.save();ctx.translate(cx,cy);ctx.lineCap='round';
  function gauge(f,color){
   ctx.strokeStyle=color;ctx.lineWidth=9;ctx.beginPath();
   ctx.arc(0,0,r,zero,zero+f*arc);ctx.stroke();
  }
  gauge(1,'#e1ede7');
  if(progress){
   gauge(progress,accent);
   const angle=zero+progress*arc;
   ctx.beginPath();ctx.arc(r*Math.cos(angle),r*Math.sin(angle),5.5,0,Math.PI*2);
   ctx.fillStyle=accent;ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
  }
  ctx.lineWidth=1.5;ctx.strokeStyle='#91aba2';
  for(let i=0;i<=20;i++){
   const a=zero+arc*i/20,x=Math.cos(a),z=Math.sin(a),s=i%5?54:51;
   ctx.beginPath();ctx.moveTo(s*x,s*z);ctx.lineTo(57*x,57*z);ctx.stroke();
  }
  ctx.restore();
  text(d.score,cx,cy-7,30,label,'center',true,90);text(d.out,cx,cy+21,14,muted,'center',false,80);
  text(d.final,cx,y+158,16,navy,'center',true,171);
  rect(pos(185),y+33,1,120,line);
  const span=A-photoWidth-222,verdictW=Math.min(282,span);
  rect(mid-verdictW/2,y+(d.provisional?37:49),verdictW,53,tint,15);
  text(d.result,mid,y+(d.provisional?64:76),23,label,'center',true,verdictW-20);
  if(d.provisional)text(d.provisional,mid,y+109,15,muted);
  text(d.weight,mid,y+(d.provisional?141:130),17,navy,'center',true,span);
  if(photo){
   const x=pos(A-photoWidth,photoWidth-12);
   rect(x,y+12,photoWidth-12,162,pale,11);
   await image(photo,x+4,y+16,photoWidth-20,154);
  }
  y+=198;
  const tw=(A-30)/4;
  d.bands.forEach(([range,name,key],i)=>{
   const [outline,ink,bg]=colors[key],x=pos(i*(tw+10),tw);
   const active=d.decision===key;
   if(active)rect(x,y,tw,70,outline,11);
   const inset=active?2:0;
   rect(x+inset,y+inset,tw-inset*2,70-inset*2,bg,11-inset);
   text(name,x+tw/2,y+22,16,ink,'center',true,tw-12);
   text(range,x+tw/2,y+48,15,ink,'center',false,tw-16);
  });
  y+=86;
  text(d.answered,pos(0),y+14,17,navy,start,true);text(d.pct,pos(A),y+14,18,teal,end,true);
  rect(M,y+34,A,9,pale,5);if(d.progress)rect(pos(0,A*d.progress),y+34,A*d.progress,9,teal,5);y+=60;
  text(d.specTitle,W/2,y+17,19,navy,'center',true);
  rect(W/2-145,y+16,55,2,line);rect(W/2+90,y+16,55,2,line);
  y+=39;
  const w=A/d.specs.length;
  rect(M,y,A,82,line,12);rect(M+1,y+1,A-2,80,'#fff',11);rect(M+1,y+1,A-2,37,pale,11);rect(M+1,y+21,A-2,17,pale);
  d.specs.forEach(([key,value],i)=>{
   const x=pos(w*(i+.5));if(i)rect(pos(w*i),y,1,82,line);
   text(key,x,y+20,15,teal,'center',true,w-8);
   text(value,x,y+60,17,navy,'center',true,w-10);
  });
  y+=102;
 }
 function spark(values,x,top,w,h){
  if(!values.length){text('—',x+w/2,top+h/2,13,muted);return}
  const xy=values.map((v,i)=>[x+8+(w-16)*(values.length===1?.5:i/(values.length-1)),top+h-6-(h-12)*v/10]);
  ctx.beginPath();ctx.strokeStyle=teal;ctx.lineWidth=1.6;xy.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.stroke();
  xy.forEach(([a,b],i)=>{ctx.beginPath();ctx.fillStyle=values[i]<4?'#b74e60':values[i]<8?'#d6983c':teal;ctx.arc(a,b,values.length>22?1.2:2.6,0,Math.PI*2);ctx.fill()});
 }
 async function table({heads,rows,widths,band}){
  const headerColor={strength:'#246958',review:'#896218',weakness:'#a13e51'}[band]||'#246958';
  if(rows.length===1&&rows[0].length===1&&heads.length!==1){text(rows[0][0],W/2,y+15,16,muted);y+=45;return}
  const sizes=heads.map((_,i)=>widths?widths[i]*A/100:A/heads.length),size=heads.length>=7?13:14,step=21;
  const lines=(row,bold=false)=>row.map((v,i)=>typeof v==='object'&&v?.values?['']:wrap(v,sizes[i]-14,size,bold));
  const head=lines(heads,true),height=cells=>Math.max(1,...cells.map(l=>l.length))*step+14;
  function paint(cells,h,bg,bold=false,row=[]){
   rect(M,y,A,h,bg);let dx=0;
   cells.forEach((cell,i)=>{
    const x=pos(dx,sizes[i]),center=x+sizes[i]/2;
    if(i)rect(pos(dx),y,.7,h,bold?'#ffffff52':line);
    if(Array.isArray(row[i]?.values))spark(row[i].values,x,y+2,sizes[i],Math.min(h-4,56));
    else cell.forEach((s,j)=>text(s,center,y+h/2+(j-(cell.length-1)/2)*step,size,bold?'#fff':ink,'center',bold,sizes[i]-10));
    dx+=sizes[i];
   });
   y+=h;rect(M,y-1,A,.7,line);
  }
  const hh=height(head),header=()=>paint(head,hh,headerColor,true);
  await space(hh+Math.min(180,height(lines(rows[0]))));header();
  for(const [index,row] of rows.entries()){
   const cells=lines(row),h=height(cells);
   if(y+h>B&&h<=B-106-hh){await finish();begin();header()}
   while(cells.some(c=>c.length)){
    if(y+step+14>B){await finish();begin();header()}
    const num=Math.max(1,Math.floor((B-y-14)/step)),part=cells.map(c=>c.splice(0,num));
    paint(part,height(part),index%2?'#f8fbf9':'#eff6f2',false,row);
   }
  }
  y+=19;
 }
 async function chart(block){
  const doc=new DOMParser().parseFromString(block.svg,'image/svg+xml'),root=doc.documentElement;
  if(doc.querySelector('parsererror'))throw Error('Chart encoding failed');
  const [,,w,h]=root.getAttribute('viewBox').split(' ').map(Number);
  root.setAttribute('width',w*2);root.setAttribute('height',h*2);root.style.fontFamily=d.font;root.style.minWidth='';
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'}));
  const height=Math.min(block.height,A*h/w);
  try{await image(url,M,y,A,height)}finally{URL.revokeObjectURL(url)}
  y+=height+15;
 }
 begin();await cover();
 for(const [index,b] of d.blocks.entries()){
  if(b.label){
   const next=d.blocks[index+1];
   const room=b.svg?b.height+(next?.legend?125:60):b.pictures?330:next?.heads?155:200;
   await space(room);
   rect(pos(0,5),y+4,5,24,teal,2);
   text(b.label,pos(15),y+16,19,navy,start,true,A-17);y+=42;
  }
  if(b.heads)await table(b);
  if(b.svg)await chart(b);
  if(b.pictures)await pictures(b.pictures,2,225);
  if(b.legend){
   await space(65);
   b.legend.forEach(([s,color],i)=>{const x=pos((i%3)*A/3+9),top=y+12+Math.floor(i/3)*26;rect(x-5,top-5,10,10,color,5);text(s,pos((i%3)*A/3+23),top,15,ink,start,false,A/3-33)});
   y+=Math.ceil(b.legend.length/3)*26+12;
  }
 }
 await finish();return pdfBlob(images,canvas.width,canvas.height);
}
window.BAMCO_REPORT_PDF={create};
})();
