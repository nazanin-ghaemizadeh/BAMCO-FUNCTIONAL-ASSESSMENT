(function(){
'use strict';
const colors=['#2463a5','#b54d66','#128778','#d58a24','#7454b8','#d9673a','#3e8c47','#ad5f99','#2c7d9a','#96733c','#5475b5','#b85c48','#4b9a91','#8f5c6b','#527e50'];
const seriesColors=['#195b8e','#12877e','#7454b8','#d58a24','#b54d66','#2c7d9a'];
const gradeColors=['#c33c55','#d04c5d','#db7358','#df945e','#e8ac55','#d4bc50','#a5bc52','#65b083','#359c89','#168574'];
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const numeric=v=>v!==null&&v!==undefined&&Number.isFinite(Number(v));
function lines(text,width=16){const words=String(text).match(/\S+\s*|./gu)||[],out=[];let line='';for(const word of words){if(line.length+word.length>width&&line){out.push(line.trim());line=''}if(word.length>width){if(line)out.push(line.trim());line='';for(let i=0;i<word.length;i+=width)out.push(word.slice(i,i+width).trim())}else line+=word}if(line.trim())out.push(line.trim());return out.filter(Boolean)}
function textLines(label,x,y,{width=17,size=14,color='#244d70',anchor='middle',dir='rtl'}={}){const chunks=Array.isArray(label)?label:lines(label,width);return '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" direction="'+dir+'" fill="'+color+'" font-size="'+size+'">'+chunks.map((line,i)=>'<tspan x="'+x+'" dy="'+(i?size*1.5:0)+'">'+escape(line)+'</tspan>').join('')+'</text>'}
function svg(body,width,height,label,kind){return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+escape(label)+'" data-report-chart="'+kind+'" style="font-family:inherit;direction:ltr">'+body+'</svg>'}
// Both on-screen SVGs use the same vertical scale at one CSS pixel per unit.
const columnTicks=[0,20,40,60,80,100],columnBase=300,columnHeight=260;
function columnAxis(n){
 const ticks=columnTicks.map(v=>{
  const y=columnBase-v/100*columnHeight;
  return `<path d="M43 ${y}H52" stroke="#92b6ac"/><text x="34" y="${y+5}" text-anchor="end" fill="#46675f" font-size="17">${n(v)}</text>`;
 }).join('');
 return `<svg class="rd-column-axis" aria-hidden="true" width="52" height="320" viewBox="0 0 52 320">
  <path d="M51.5 ${columnBase-columnHeight}V${columnBase}" stroke="#c6dad4"/>${ticks}
 </svg>`;
}
function columns(criteria,{label,n,tx,dir='rtl',screenWidth=0}){
 // Rank the plotted values only. Keep the model's axis order and put unscored criteria last.
 const rank=row=>numeric(row.visual)?Number(row.visual):-1;
 const rows=criteria.slice().sort((a,b)=>rank(b)-rank(a));
 // The printable chart includes its own axis. On screen, only the plot scrolls.
 const width=screenWidth||Math.max(720,rows.length*100+80),gap=(width-(screenWidth?24:90))/Math.max(1,rows.length);
 const size=screenWidth?(dir==='rtl'?18:16):13,baseline=screenWidth?columnBase:328,plotHeight=screenWidth?columnHeight:280;
 // Wrap by available width, allowing a long printed word to fit before splitting it.
 const labels=rows.map(r=>{
  const name=tx(r.name);
  if(screenWidth)return {font:size,lines:axisLines(name,(gap-12)/16)};
  const room=gap-9,longest=Math.max(1,...(name.match(/[a-z]+/gi)||[]).map(axisUnits));
  const font=Math.min(size,Math.max(11,room/longest));
  return {font,lines:axisLines(name,room/font+.001)};
 });
 const height=screenWidth?baseline+48+(Math.max(1,...labels.map(a=>a.lines.length))-1)*size*1.5:510;
 let body='';
 for(const v of columnTicks){
  const y=baseline-v/100*plotHeight;
  body+='<path d="M'+(screenWidth?0:55)+' '+y+' H'+(width-15)+'" stroke="#dfe8ee" stroke-dasharray="4 4"/>';
  if(!screenWidth)body+='<text x="38" y="'+(y+5)+'" text-anchor="middle" fill="#718293" font-size="13">'+n(v)+'</text>';
 }
 rows.forEach((r,i)=>{
  const x=(screenWidth?12:65)+i*gap+gap/2,color=colors[Number(r.id.slice(1))-1]||colors[i%colors.length],value=r.visual;
  const accessibleName=tx(r.name)+(screenWidth&&numeric(value)?' · '+n(value)+' / '+n(100):'');
  body+='<g data-report-detail="'+escape(r.id)+'" role="button" tabindex="0" aria-label="'+escape(accessibleName)+'" class="report-chart-target">';
  if(numeric(value))body+='<rect x="'+(x-19)+'" y="'+(baseline-value/100*plotHeight)+'" width="38" height="'+Math.max(1,value/100*plotHeight)+'" rx="7" fill="'+color+'"/><text x="'+x+'" y="'+(baseline-value/100*plotHeight-12)+'" text-anchor="middle" fill="'+color+'" font-size="'+(screenWidth?19:17)+'">'+n(value)+'</text>';
  else body+='<text x="'+x+'" y="'+(baseline-12)+'" text-anchor="middle" fill="#98a8b4">—</text>';
  body+=textLines(labels[i].lines,x,baseline+28,{size:labels[i].font,color,dir})+'</g>';
 });
 const chart=svg(body,width,height,label,'weighted-columns');
 return screenWidth?chart.replace('role="img"','role="group"'):chart;
}
function qualityRows(counts,labels){
 const max=Math.max(1,...counts);
 return counts.map((count,i)=>({name:labels[i],count,ratio:count/max,color:gradeColors[i]}));
}
function quality(counts,labels,{label,n,dir='rtl'}){
 const width=940,height=420;
 const names=dir==='rtl'?140:205,numbers=62,length=width-names-numbers,x=names;
 const body=qualityRows(counts,labels).map(({name,count,ratio,color},i)=>{
  const y=10+i*41,w=length*ratio;
  return textLines(name,names/2,y+18,{width:24,size:17,dir,color:'#294f47'})+
   `<rect x="${x}" y="${y}" width="${length}" height="23" rx="8" fill="#edf4f1"/>
    <rect x="${x}" y="${y}" width="${w}" height="23" rx="8" fill="${color}"/>
    <text x="${width-numbers/2}" y="${y+18}" text-anchor="middle" font-size="17" font-weight="bold" fill="#1b4941">${n(count)}</text>`;
 }).join('');
 return svg(body,width,height,label,'quality-frequency');
}
function radar(criteria,series,{label,n,tx,dir='rtl',compare=false}){
 criteria=criteria.filter(c=>series.some(s=>s.rows.some(r=>r.id===c.id&&r.visual>0)));
 const width=960,height=770,cx=480,cy=370,radius=222,count=criteria.length,point=(i,r)=>[cx+Math.cos(-Math.PI/2+i*2*Math.PI/count)*r,cy+Math.sin(-Math.PI/2+i*2*Math.PI/count)*r];let body='';
 criteria.forEach((r,i)=>{body+='<polygon points="'+[[cx,cy],point(i,radius),point((i+1)%count,radius)].map(p=>p.join(',')).join(' ')+'" fill="'+colors[i%colors.length]+'" opacity=".065"/>'});
 for(const scale of [.2,.4,.6,.8,1])body+='<polygon points="'+criteria.map((_,i)=>point(i,radius*scale).join(',')).join(' ')+'" fill="none" stroke="#d7e4ec"/>';
 criteria.forEach((r,i)=>{const [x,y]=point(i,radius),[lx,ly]=point(i,radius+74),attr=(compare?'data-compare-detail':'data-report-detail')+'="'+escape(r.id)+'"';body+='<g '+attr+' class="report-chart-target" role="button" tabindex="0" aria-label="'+escape(tx(r.name))+'"><path d="M'+cx+','+cy+' L'+x+','+y+'" stroke="'+colors[i%colors.length]+'66"/><path d="M'+cx+','+cy+' L'+x+','+y+'" stroke="transparent" stroke-width="20"/>'+textLines(tx(r.name),lx,ly,{width:16,size:17,color:colors[i%colors.length],dir})+'</g>';});
 if(count<3&&count)for(const r of [0.2,0.4,0.6,0.8,1])body+='<circle cx="'+cx+'" cy="'+cy+'" r="'+r*radius+'" fill="none" stroke="#d7e4ec"/>';
 series.forEach((s,si)=>{const color=s.color||seriesColors[si%seriesColors.length],values=criteria.map(c=>s.rows.find(r=>r.id===c.id)?.visual??null),complete=values.every(numeric);if(complete&&count>2)body+='<polygon points="'+values.map((v,i)=>point(i,radius*v/100).join(',')).join(' ')+'" stroke="'+color+'" stroke-width="3" fill="'+color+'" fill-opacity=".12"/>';else values.forEach((v,i)=>{const j=(i+1)%count;if(numeric(v)&&numeric(values[j]))body+='<path d="M'+point(i,radius*v/100).join(',')+' L'+point(j,radius*values[j]/100).join(',')+'" stroke="'+color+'" stroke-width="3" fill="none"/>'});values.forEach((v,i)=>{if(!numeric(v))return;const [x,y]=point(i,radius*v/100);body+='<circle cx="'+x+'" cy="'+y+'" r="5" fill="'+color+'" stroke="white" stroke-width="1.5"><title>'+escape(s.title||'')+' · '+escape(tx(criteria[i].name))+' · '+n(v)+'</title></circle>';if(series.length===1){const [vx,vy]=point(i,Math.max(26,radius*v/100+19));body+='<text x="'+vx+'" y="'+vy+'" text-anchor="middle" fill="'+color+'" font-size="15">'+n(v)+'</text>'}})});
 return svg(body,width,height,label,compare?(series.length>1?'comparison-radar-overlay':'comparison-radar-separate'):'weighted-radar');
}
function grouped(items,series,{label,n,dir='rtl',detail=false}){const gap=Math.max(135,series.length*27+40),width=Math.max(740,items.length*gap+70),height=550,base=320,plotHeight=270;let body='';for(let v=0;v<=10;v+=2){const y=base-v/10*plotHeight;body+='<path d="M48 '+y+' H'+(width-10)+'" stroke="#dce7ee" stroke-dasharray="4 4"/><text x="25" y="'+(y+5)+'" text-anchor="middle" fill="#6c8192" font-size="14">'+n(v)+'</text>';}
 items.forEach((item,i)=>{const cx=60+gap*i+gap/2,groupWidth=series.length*27;series.forEach((s,j)=>{const v=s.values[item.id],x=cx-groupWidth/2+j*27,color=s.color||seriesColors[j%seriesColors.length];if(numeric(v))body+='<rect x="'+x+'" y="'+(base-v/10*plotHeight)+'" width="20" height="'+Math.max(1,v/10*plotHeight)+'" rx="4" fill="'+color+'"><title>'+escape(s.title)+' · '+escape(item.name)+' · '+n(v)+'</title></rect><text x="'+(x+10)+'" y="'+(base-v/10*plotHeight-9)+'" text-anchor="middle" fill="'+color+'" font-size="13">'+n(v)+'</text>';else body+='<text x="'+(x+10)+'" y="'+(base-9)+'" text-anchor="middle" fill="#8e9da6">—</text>'});body+='<g '+(!detail?'data-compare-detail="'+escape(item.id)+'" role="button" tabindex="0" class="report-chart-target"':'')+'>'+textLines(item.name,cx,base+31,{width:detail?20:16,size:14,dir})+'</g>';});return svg(body,width,height,label,detail?'comparison-test-columns':'comparison-criterion-columns').replace('style="','style="min-width:'+width+'px;')}
// Wrap localized names at word boundaries, or individual characters for CJK labels.
const axisUnits=s=>Array.from(s).reduce((w,ch)=>w+(/[\u3400-\u9fff]/.test(ch)?1.05:/[\u200c\u200d]/.test(ch)?0:/[ .ilI1]/.test(ch)?0.32:/[a-z]/.test(ch)?0.51:/[A-Z]/.test(ch)?0.67:0.58),0);
function axisLines(name,limit){
 const words=String(name).match(/\s*(?:[\u3400-\u9fff]|[^\s\u3400-\u9fff]+)/gu)||[],lines=[];
 let line='';
 for(const word of words){
  const next=line+word;
  if(line&&axisUnits(next)>limit){lines.push(line);line=''}
  if(line){line=next;continue}
  for(const ch of word.trimStart()){
   if(axisUnits(line+ch)>limit){lines.push(line);line=''}
   line+=ch;
  }
 }
 if(line)lines.push(line);
 return lines;
}
// The dashboard uses the same scale, frame and hit targets at both levels.
// Comparison plots and printable charts are independent of the dashboard selection.
const radarColors=['#2161a5','#b14261','#087e70','#aa6711','#7354b2','#bf5225','#358043','#a3488c','#19768e','#916729','#506eb2','#a34a3a','#267d79','#95576c','#55783f','#873fa5','#1473b4','#b64c7b','#8b7414','#0d8060','#6b5ba7','#b7443c'];
function subRadar(rows,{label,n,dir='rtl',overview=false}){
 const count=rows.length,kind=overview?'weighted-radar':count<3?'weighted-subcriteria-bars':'weighted-subcriteria-radar';
 const color=seriesColors[0],grid='#d4e2e8';
 const axes=rows.map((row,i)=>{
  const ink=row.ink||radarColors[i%radarColors.length];
  const attr=overview?'data-radar-criterion="'+escape(row.id)+'"':'data-point-group="'+i+'" aria-haspopup="dialog"';
  const title=escape(row.hint||row.name+' · '+n(row.visual,2)+' / '+n(100));
  const open='<g class="rd-axis-target" role="button" tabindex="0" '+attr+' aria-label="'+title+'"><title>'+title+'</title>';
  return {row,ink,open,index:i};
 });
 const result=(markup,w,h)=>svg(markup,w,h,label,kind).replace('role="img"','role="group"');
 const caption=(a,x,y,w,h,side,fontSize)=>{
  const {ink,row,chunks}=a,sign=side||-1;
  const badge=sign<0?x+w-36:x+36,tx=badge+sign*44;
  const anchor=(sign<0)===(dir==='rtl')?'start':'end';
  const leading=Math.min(fontSize*1.26,(h-4)/chunks.length);
  const size=Math.min(fontSize,leading*.86);
  const lines=chunks.map((s,k)=>'<tspan x="'+tx+'" y="'+(y+(k-(chunks.length-1)/2)*leading+size*.32)+'">'+escape(s)+'</tspan>').join('');
  return `<g class="rd-axis-caption">
    <rect class="rd-axis-hit" x="${x}" y="${y-h/2}" width="${w}" height="${h}" rx="12" fill="${ink}" fill-opacity="0"/>
    <text class="rd-axis-name" fill="${ink}" font-size="${size}" font-weight="bold" direction="${dir}" text-anchor="${anchor}">${lines}</text>
    <rect class="rd-axis-chip" x="${badge-30}" y="${y-17}" width="60" height="34" rx="10" fill="${ink}" fill-opacity=".09"/>
    <text class="rd-axis-value" x="${badge}" y="${y+6.5}" fill="${ink}" font-size="20" font-weight="bold" text-anchor="middle">${n(row.visual,1)}</text>
   </g>`;
 };
 // A single score or a pair cannot define a polygon. Keep the same color and value controls.
 if(count<3){
  let top=6;
  const tracks=axes.map(a=>{
   a.chunks=axisLines(a.row.name,32);
   const h=Math.max(46,a.chunks.length*25+8),y=top+h/2,line=top+h+8;
   const end=20+740*a.row.visual/100;
   top=line+28;
   return a.open+caption(a,8,y,764,h,dir==='rtl'?1:-1,20)+
    `<path d="M20 ${line}H760" stroke="${a.ink}" stroke-opacity=".12" stroke-linecap="round" stroke-width="11"/>
     <path d="M20 ${line}H${end}" stroke="${a.ink}" stroke-linecap="round" stroke-width="11"/>
     <circle cx="${end}" cy="${line}" r="8" fill="${a.ink}" stroke="#fff" stroke-width="2"/></g>`;
  }).join('');
  return result(tracks,780,top);
 }
 const width=1200,height=680,cx=600,cy=352,radius=250;
 const point=(a,r)=>[cx+a.s*r,cy+a.c*r];
 const polygon=f=>axes.map(a=>point(a,f(a)).join(',')).join(' ');
 // A half-step for even counts gives each side the same number of captions.
 const pairs=Math.floor(count/2),odd=count%2;
 axes.forEach((a,i)=>{
  const angle=(i+(odd?0:.5))*2*Math.PI/count;
  a.s=Math.sin(angle);a.c=-Math.cos(angle);
  a.side=odd&&i===0?0:Math.sign(a.s);
  a.chunks=axisLines(a.row.name,a.side?12.4:20);
 });
 const mid=(a,b)=>[cx+(a.s+b.s)*radius/2,cy+(a.c+b.c)*radius/2];
 // Align the two columns by row. Long names wrap inside their own slot;
 // their scores never shrink towards the center or collide with other points.
 const gap=Math.min(105,(height-16)/pairs);
 for(const side of [-1,1]){
  const ordered=axes.filter(a=>a.side===side).sort((a,b)=>a.c-b.c);
  ordered.forEach((a,i)=>{
   a.y=pairs<5?cy+a.c*(radius+27):height/2+(i-(pairs-1)/2)*gap;
   a.h=Math.min(gap-2,Math.max(46,a.chunks.length*24+8));
  });
 }
 const areas=axes.map((a,i)=>{
  const before=axes[(i+count-1)%count],after=axes[(i+1)%count];
  return `<polygon points="${cx},${cy} ${mid(before,a)} ${point(a,radius)} ${mid(a,after)}" fill="${a.ink}" opacity=".085"/>`;
 }).join('');
 const rings=[1,.8,.6,.4,.2].map(v=>`<polygon points="${polygon(()=>v*radius)}" fill="none" stroke="${grid}" stroke-width="${v===1?1.6:1}"/>`).join('');
 const shape=`<polygon class="rd-radar-trace" points="${polygon(a=>radius*a.row.visual/100)}" stroke="${color}" stroke-width="3.5" stroke-linejoin="round" fill="${color}" fill-opacity=".13"/>`;
 const labels=axes.map(a=>{
  const [dx,dy]=point(a,radius*a.row.visual/100),[x,y]=point(a,radius),[mx,my]=point(a,290);
  const {side,ink}=a;
  const end=cx+side*270;
  const path=side?`M${x} ${y} C${(x+end)/2} ${y} ${(x+end)/2} ${a.y} ${end} ${a.y}`:`M${x} ${y}V81`;
  const topWidth=side?0:Math.min(470,88+Math.max(...a.chunks.map(axisUnits))*19);
  const name=side?caption(a,side<0?5:875,a.y,320,a.h,side,pairs>9?18:19):
   caption(a,cx-topWidth/2,43,topWidth,72,dir==='rtl'?1:-1,19);
  return a.open+`
    <path class="rd-axis-ray" d="M${cx} ${cy}L${x} ${y}" stroke="${ink}" stroke-opacity=".34"/>
    <circle cx="${x}" cy="${y}" r="3.3" fill="${ink}"/>
    <g class="rd-axis-full">
      <path class="rd-axis-link" d="${path}" fill="none" stroke="${ink}" stroke-width="1.5" stroke-opacity=".5"/>
      ${name}
    </g>
    <g class="rd-axis-index" display="none">
      <circle cx="${mx}" cy="${my}" r="21" fill="${ink}"/>
      <text x="${mx}" y="${my+9}" font-size="26" text-anchor="middle" font-weight="bold" fill="#fff">${n(a.index+1)}</text>
    </g>
    <circle cx="${dx}" cy="${dy}" r="14" fill="transparent"/>
    <circle class="rd-axis-dot" cx="${dx}" cy="${dy}" r="6.8" fill="${ink}" stroke="#fff" stroke-width="2.4"/>
   </g>`;
 }).join('');
 return result(areas+rings+shape+labels,width,height);
}
window.BAMCO_REPORT_CHARTS={columns,columnAxis,quality,qualityRows,radar,subRadar,grouped,colors,radarColors,seriesColors,gradeColors};
})();
