(function(){
'use strict';
const colors=['#2463a5','#b54d66','#128778','#d58a24','#7454b8','#d9673a','#3e8c47','#ad5f99','#2c7d9a','#96733c','#5475b5','#b85c48','#4b9a91','#8f5c6b','#527e50'];
const seriesColors=['#195b8e','#12877e','#7454b8','#d58a24','#b54d66','#2c7d9a'];
const gradeColors=['#c33c55','#d04c5d','#db7358','#df945e','#e8ac55','#d4bc50','#a5bc52','#65b083','#359c89','#168574'];
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const numeric=v=>v!==null&&v!==undefined&&Number.isFinite(Number(v));
function lines(text,width=16){const words=String(text).match(/\S+\s*|./gu)||[],out=[];let line='';for(const word of words){if(line.length+word.length>width&&line){out.push(line.trim());line=''}if(word.length>width){if(line)out.push(line.trim());line='';for(let i=0;i<word.length;i+=width)out.push(word.slice(i,i+width).trim())}else line+=word}if(line.trim())out.push(line.trim());return out.filter(Boolean)}
function textLines(label,x,y,{width=17,size=14,color='#244d70',anchor='middle',dir='rtl'}={}){const chunks=lines(label,width);return '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" direction="'+dir+'" fill="'+color+'" font-size="'+size+'">'+chunks.map((line,i)=>'<tspan x="'+x+'" dy="'+(i?size*1.5:0)+'">'+escape(line)+'</tspan>').join('')+'</text>'}
function svg(body,width,height,label,kind){return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+escape(label)+'" data-report-chart="'+kind+'" style="font-family:inherit;direction:ltr">'+body+'</svg>'}
function columns(rows,{label,n,tx,dir='rtl'}){
 const width=Math.max(720,rows.length*100+80),height=510,baseline=328,plotHeight=280,gap=(width-90)/Math.max(1,rows.length);let body='';
 for(let v=0;v<=100;v+=20){const y=baseline-v/100*plotHeight;body+='<path d="M55 '+y+' H'+(width-15)+'" stroke="#dfe8ee" stroke-dasharray="4 4"/><text x="38" y="'+(y+5)+'" text-anchor="middle" fill="#718293" font-size="13">'+n(v)+'</text>';}
 rows.forEach((r,i)=>{const x=65+i*gap+gap/2,color=colors[Number(r.id.slice(1))-1]||colors[i%colors.length],value=r.visual;body+='<g data-report-detail="'+escape(r.id)+'" role="button" tabindex="0" aria-label="'+escape(tx(r.name))+'" class="report-chart-target">';if(numeric(value))body+='<rect x="'+(x-19)+'" y="'+(baseline-value/100*plotHeight)+'" width="38" height="'+Math.max(1,value/100*plotHeight)+'" rx="7" fill="'+color+'"/><text x="'+x+'" y="'+(baseline-value/100*plotHeight-12)+'" text-anchor="middle" fill="'+color+'" font-size="17">'+n(value)+'</text>';else body+='<text x="'+x+'" y="'+(baseline-12)+'" text-anchor="middle" fill="#98a8b4">—</text>';body+=textLines(tx(r.name),x,baseline+28,{width:12,size:13,color,dir})+'</g>';});
 return svg(body,width,height,label,'weighted-columns');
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
function axisLines(name,limit){
 const words=String(name).match(/\s*(?:[\u3400-\u9fff]|[^\s\u3400-\u9fff]+)/gu)||[],lines=[];
 const units=s=>Array.from(s).reduce((w,ch)=>w+(/[\u3400-\u9fff]/.test(ch)?1.05:/[\u200c\u200d]/.test(ch)?0:/[ .ilI1]/.test(ch)?0.32:0.58),0);
 let line='';
 for(const word of words){
  const next=line+word;
  if(line&&units(next)>limit){lines.push(line);line=''}
  if(line){line=next;continue}
  for(const ch of word.trimStart()){
   if(units(line+ch)>limit){lines.push(line);line=''}
   line+=ch;
  }
 }
 if(line)lines.push(line);
 return lines;
}
function subRadar(rows,{label,n,dir='rtl'}){
 const count=rows.length,color=seriesColors[0],grid='#d7e4ec',scales=[20,40,60,80,100];
 const axisColor=i=>colors[i%colors.length];
 const target=(r,i)=>{
  const title=escape(r.name)+' · '+n(r.visual,2)+' / '+n(100);
  return `<g class="rd-axis-target" role="button" tabindex="0" aria-haspopup="dialog" data-point-group="${i}" aria-label="${title}"><title>${title}</title>`;
 };
 const text=(chunks,x,y,ink,size)=>`<text fill="${ink}" font-size="${size}" font-weight="600" direction="${dir}" text-anchor="middle">`+
   chunks.map((part,k)=>`<tspan x="${x}" y="${y+(k-(chunks.length-1)/2)*25+6}">${escape(part)}</tspan>`).join('')+'</text>';
 const result=(markup,w,h,kind)=>svg(markup,w,h,label,kind).replace('role="img"','role="group"');
 // Fewer than three observations cannot define a radar polygon.
 if(count<3){
  let y=12;
  const tracks=rows.map((r,i)=>{
   const lines=axisLines(r.name,26),ink=axisColor(i),end=36+5.52*r.visual;
   const title=text(lines,312,y+lines.length*12.5,ink,19);
   const mid=y+lines.length*25+27;y=mid+42;
   return target(r,i)+title+`<path d="M36 ${mid}H588" stroke="${ink}" opacity=".13" stroke-width="12" stroke-linecap="round"/>
     <path d="M36 ${mid}H${end}" stroke="${ink}" stroke-width="12" stroke-linecap="round"/>
     <circle cx="${end}" cy="${mid}" r="8" fill="${ink}" stroke="white" stroke-width="2"/>
     <text x="637" y="${mid+6}" fill="${color}" font-size="21" font-weight="bold" text-anchor="middle">${n(r.visual,1)}</text></g>`;
  }).join('');
  return result(tracks,680,y,'weighted-subcriteria-bars');
 }
 // Pack each side in angular order. Reserve actual line heights before placing the spokes;
 // the 22-axis groups can grow vertically without reducing the chart or clipping long labels.
 const axes=rows.map((r,i)=>{
  const angle=i*2*Math.PI/count,s=Math.sin(angle),c=-Math.cos(angle);
  const side=Math.abs(s)<1e-6?0:Math.sign(s);
  const lines=axisLines(r.name,side?12:21);
  return {s,c,side,lines,h:lines.length*25+12,ink:axisColor(i)};
 });
 const sides=[-1,1].map(side=>axes.filter(a=>a.side===side).sort((a,b)=>a.c-b.c));
 const extent=side=>side.reduce((sum,a)=>sum+a.h,0);
 const radius=238,span=Math.max(2*(radius+42),...sides.map(extent));
 const cap=Math.max(...axes.filter(a=>!a.side).map(a=>a.h));
 const cx=565,cy=span/2+cap+8;
 for(const side of sides){
  let top=-span/2,left=extent(side);
  for(const a of side){
   const desired=a.c*(radius+24);
   const y=Math.min(span/2-left,Math.max(top,desired-a.h/2));
   a.y=cy+y+a.h/2;
   // Pull labels near the poles inward, keeping the complete box outside the grid.
   const dy=Math.max(0,Math.abs(a.y-cy)-a.h/2);
   const edge=Math.sqrt(Math.max(0,radius*radius-dy*dy));
   a.x=cx+a.side*(Math.max(edge,radius*Math.abs(a.s))+191);
   top=y+a.h;left-=a.h;
  }
 }
 for(const a of axes)if(!a.side){a.x=cx;a.y=cy+a.c*(span/2+a.h/2)}
 const point=(i,r)=>[cx+axes[i].s*r,cy+axes[i].c*r];
 const vertices=fn=>rows.map((r,i)=>point(i,radius*fn(r)/100).join(',')).join(' ');
 const sectors=axes.map(({ink},i)=>`<polygon points="${cx},${cy} ${point(i,radius).join(',')} ${point((i+1)%count,radius).join(',')}" fill="${ink}" opacity=".095"/>`).join('');
 const rings=scales.map(v=>`<polygon points="${vertices(()=>v)}" stroke="${grid}" fill="none"/>`).join('');
 const spokes=axes.map(({ink},i)=>`<path d="M${cx} ${cy}L${point(i,radius).join(' ')}" stroke="${ink}" stroke-opacity=".42"/>`).join('');
 const shape=`<polygon points="${vertices(r=>r.visual)}" stroke="${color}" stroke-width="3.3" stroke-linejoin="round" fill="${color}" fill-opacity=".12"/>`;
 const labels=rows.map((r,i)=>{
  const {side,x,y,lines,h,ink}=axes[i],w=side?248:430;
  const valueRadius=radius*r.visual/100;
  const [dx,dy]=point(i,valueRadius),[mx,my]=point(i,radius+34);
  // A minimum chord between numbers keeps small weighted scores readable near the origin.
  const [vx,vy]=point(i,Math.max(valueRadius+28,28/Math.sin(Math.PI/count)));
  const leader=side?`<path d="M${point(i,radius+3).join(' ')} L${x-side*(w/2+10)} ${y}" stroke="${ink}" stroke-opacity=".5" fill="none"/>`:'';
  return target(r,i)+`<circle cx="${dx}" cy="${dy}" r="5.5" stroke="white" stroke-width="1.8" fill="${color}"/>
   <g class="rd-axis-full">${leader}
    <rect x="${x-w/2}" y="${y-h/2}" width="${w}" height="${h}" rx="9" fill="${ink}" fill-opacity="0"/>
    ${text(lines,x,y,ink,18)}
    <text x="${vx}" y="${vy+6}" text-anchor="middle" fill="${color}" font-size="16" stroke="white" stroke-width="4" paint-order="stroke">${n(r.visual,1)}</text>
   </g>
   <g class="rd-axis-index" display="none"><circle cx="${mx}" cy="${my}" r="19" fill="${ink}"/>
    <text x="${mx}" y="${my+8}" font-size="23" text-anchor="middle" font-weight="bold" fill="white">${n(i+1)}</text>
   </g></g>`;
 }).join('');
 return result(sectors+rings+spokes+shape+labels,cx*2,cy*2,'weighted-subcriteria-radar');
}
window.BAMCO_REPORT_CHARTS={columns,quality,qualityRows,radar,subRadar,grouped,colors,seriesColors,gradeColors};
})();
