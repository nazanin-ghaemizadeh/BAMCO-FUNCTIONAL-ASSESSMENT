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
 const width=940,height=420,rtl=dir==='rtl';
 const names=rtl?140:205,numbers=62,length=width-names-numbers,x=rtl?numbers:names;
 const body=qualityRows(counts,labels).map(({name,count,ratio,color},i)=>{
  const y=10+i*41,w=length*ratio;
  return textLines(name,rtl?width-names/2:names/2,y+18,{width:24,size:17,dir,color:'#294f47'})+
   `<rect x="${x}" y="${y}" width="${length}" height="23" rx="8" fill="#edf4f1"/>
    <rect x="${rtl?x+length-w:x}" y="${y}" width="${w}" height="23" rx="8" fill="${color}"/>
    <text x="${rtl?numbers/2:width-numbers/2}" y="${y+18}" text-anchor="middle" font-size="17" font-weight="bold" fill="#1b4941">${n(count)}</text>`;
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
window.BAMCO_REPORT_CHARTS={columns,quality,qualityRows,radar,grouped,colors,seriesColors,gradeColors};
})();
