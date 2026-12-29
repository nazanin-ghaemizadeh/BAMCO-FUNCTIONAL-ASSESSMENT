// Exercise pagination and PDF destinations without a native canvas dependency.
// Real canvas output is also rendered for visual review before publishing.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const encoded=[],drawn=[],context={font:'16px sans-serif',textAlign:'center',direction:'rtl',fillStyle:'#000',
 scale(){},beginPath(){},roundRect(){},clip(){},fill(){},stroke(){},arc(){},ellipse(){},moveTo(){},lineTo(){},save(){},restore(){},drawImage(){},
 createLinearGradient(){return {addColorStop(){}}},
 measureText(s){return {width:[...String(s)].length*(parseFloat(this.font.match(/(\d+)px/)?.[1]||16)*.5)}},
 fillRect(x,y,w,h){if(x===0&&y===0&&w===900&&h===1273)drawn.length=0},
 fillText(value,x,y,size){assert(Number.isFinite(x)&&Number.isFinite(y));assert(x>=0&&x<=900&&y>=0&&y<1273,`Text outside page: ${value}`);drawn.push({value:String(value),x,y,size})}
};
const canvas={width:0,height:0,getContext:()=>context,toBlob(cb){const page=structuredClone(drawn);encoded.push(page);cb(new Blob(['MOCK JPEG '+encoded.length]))}};
const env={window:{},document:{createElement:()=>canvas,fonts:{ready:Promise.resolve()}},Blob,URL,Image:class{naturalWidth=1200;naturalHeight=800;async decode(){}}};
vm.runInNewContext(fs.readFileSync('report-pdf.js','utf8'),env);
const create=env.window.BAMCO_REPORT_PDF.create;
const data={lang:'fa',rtl:true,font:'sans-serif',brand:'خودروسازان بم',subtitle:'گزارش ارزیابی',title:'خودروی آزمایشی',date:'۱۴۰۵/۰۹/۲۵',score:'۷۹٫۵',rawScore:79.5,decision:'conditional',result:'عبور مشروط',weight:'وزن تجمیعی',out:'از ۱۰۰',final:'نمره نهایی',provisional:'نتیجه موقت',progress:.75,answered:'پرسش‌های پاسخ‌داده‌شده ۳ از ۴',pct:'۷۵٪',specTitle:'مشخصات خودرو',specs:[['نوع بدنه','سدان'],['قوای محرکه','بنزینی']],pictures:[],bands:[['۸۵ تا ۱۰۰','عبور','pass'],['۷۵ تا ۸۵','مشروط','conditional'],['۴۵ تا ۷۵','اصلاح','revise'],['کمتر از ۴۵','رد','reject']],reportLabels:{executiveSummary:'خلاصه مدیریتی',contents:'فهرست گزارش'},executive:{metrics:[['پاسخ‌گویی','۷۵٪'],['تعداد ثبت','۳'],['شاخص‌ها','۲']],groups:[{key:'strength',label:'قوت',count:1},{key:'review',label:'بهبود',count:1},{key:'weakness',label:'ضعف',count:0}],attentionHeads:['شاخص','زیرشاخص','نمره'],attention:[['آسایش','تجهیزات جانبی','۵٫۵']]},blocks:[
 {section:'notes',label:'نظرات ارزیابان'},
 {kind:'notes',notes:[{art:{ink:'#286652',wash:'#eef6f4'},score:'۸',band:'strength'}],roadColumn:{index:1,keys:[['urban']]},
  heads:['روز','مسیر','آزمون','نظر'],widths:[15,15,25,45],rows:[['روز اول','شهری','آزمون نخست',Array.from({length:650},(_,i)=>'word'+i).join(' ')]]},
 {section:'records',label:'سوابق ثبت آزمون'},
 {heads:['آزمون','امتیاز','نظر'],rows:Array.from({length:85},(_,i)=>['TEST_'+i,8,'NOTE_'+i])},
 {section:'photos',label:'تصاویر'},
 {pictures:[['ثبت نخست','fixture:image'],['ثبت دوم','fixture:image']]},
 {section:'prompt',label:'پرامپت'},
 {heads:['پرامپت'],rows:[['Prompt supplied by the user.']]}
]};
(async()=>{
const original=JSON.stringify(data),pdf=await create(data),body=await pdf.text();assert.equal(JSON.stringify(data),original,'Export cannot mutate assessment data');
assert.equal(pdf.type,'application/pdf');
const objects=new Map([...body.matchAll(/(\d+) 0 obj\n<< ([\s\S]*?)\nendobj/g)].map(m=>[+m[1],m[2]]));
const pages=[...objects].filter(([,v])=>/\/Type \/Page\b/.test(v)),pageIds=pages.map(([id])=>id);
assert(pages.length>8,'Long comments and records need multiple pages');assert.equal(pages.length,encoded.length);
const outlines=[...objects.values()].filter(v=>v.includes('/Title')&&v.includes('/Dest'));
assert.equal(outlines.length,3,'Only notes, records and photos create chapters; the prompt appendix is excluded');
const cover=encoded.at(-2),contents=encoded.at(-1),documentPages=[cover,contents,...encoded.slice(0,-2)];
assert(cover.some(t=>t.value==='BAMCO'),'A missing photo uses a branded cover');
assert(cover.some(t=>t.value===data.pct)&&cover.some(t=>t.value===data.score),'Persian coverage and score are retained on the cover');
const tocAnnots=[...objects.values()].filter(v=>/\/Subtype \/Link/.test(v));
assert.equal(tocAnnots.length,outlines.length+pages.length-2,'Contents entries and body footers have links');
const decode=h=>Buffer.from(h.slice(4),'hex').swap16().toString('utf16le');
for(const o of outlines){
 const dest=+o.match(/\/Dest \[(\d+) 0 R/)[1],index=pageIds.indexOf(dest),title=decode(o.match(/\/Title <([a-fA-F0-9]+)>/)[1]);
 assert(index>=2);assert(documentPages[index].some(t=>t.value===title),'Bookmark opens its actual chapter');
 assert(contents.some(t=>t.value===title),'Chapter is visible in contents');
 assert(tocAnnots.some(a=>a.includes(`/Dest [${dest} 0 R`)),'Contents link shares the bookmark destination');
 assert(documentPages[index].at(-1).value===(index+1).toLocaleString('fa-IR'),'Printed page matches the PDF destination');
}
const drawnText=documentPages.flatMap(p=>p.map(t=>t.value)).join(' ');
assert(!drawnText.includes('Prompt supplied by the user.')&&!drawnText.includes('پرامپت'));
for(let i=0;i<650;i++)assert.equal((drawnText.match(new RegExp('\\bword'+i+'\\b','g'))||[]).length,1,'Long notes preserve every word');
for(let i=0;i<85;i++)for(const type of ['TEST','NOTE'])assert.equal((drawnText.match(new RegExp('\\b'+type+'_'+i+'\\b','g'))||[]).length,1,'Record preserved exactly once');
const records=outlines.find(o=>decode(o.match(/\/Title <([a-fA-F0-9]+)>/)[1])==='سوابق ثبت آزمون');
const start=pageIds.indexOf(+records.match(/\/Dest \[(\d+) 0 R/)[1]);
let repeated=0;for(const p of documentPages.slice(start)){if(p.some(t=>t.value.startsWith('TEST_'))){assert(p.some(t=>t.value==='امتیاز'),'Every continued table page repeats its header');repeated++}}assert(repeated>=3);
const xref=Number(body.match(/startxref\n(\d+)/)[1]);assert.equal(body.slice(xref,xref+4),'xref');
for(const [id] of objects){const lines=body.slice(xref).split('\n'),offset=Number(lines[id+2].slice(0,10));assert(body.slice(offset).startsWith(id+' 0 obj'))}
// Standard gets one independently previewable grade page before Overview.
// The ordinary and full reports still go directly from contents to Overview.
const engine=env.window.BAMCO_REPORT_PDF;
const gradeRows=[
 ['90–100','A · Final Approval','approval','A','Final Approval'],
 ['80–<90','B · Preliminary Pass','pass','B','Preliminary Pass'],
 ['70–<80','C · Conditional Pass','conditional','C','Conditional Pass'],
 ['>60–<70','D · Revise and Reassess','revise','D','Revise and Reassess'],
 ['≤60','E · Preliminary Rejection','reject','E','Preliminary Rejection']
];
const standard={...data,lang:'en',rtl:false,gradeGuide:true,score:'71.63',rawScore:71.63,
 provisional:'',result:gradeRows[2][1],bands:gradeRows,blocks:[{section:'overview',label:'Overview'},{label:'Score chart',part:'chart'}]};
const layout=await engine.paginate(standard),ordinary=await engine.paginate({...standard,gradeGuide:false});
assert.equal(layout.total,ordinary.total+1);
assert.equal(ordinary.chapters[0].page,3);
assert.deepEqual(Array.from(layout.chapters,c=>[c.id,c.page]),[['gradeGuide',3],['overview',4]]);
assert.equal(layout.anchors['overview.chart'],4);
await engine.preview(standard,layout,3);
assert(drawn.some(t=>t.value==='8.37 points to grade B'));
assert.equal(drawn.filter(t=>t.value==='Conditional Pass').length,2);
assert.equal(drawn.filter(t=>t.value==='This vehicle').length,1);
const previewText=drawn.map(t=>t.value),firstGuide=encoded.length;
await create(standard);
assert.deepEqual(encoded[firstGuide].map(t=>t.value),previewText);
assert(encoded.at(-1).some(t=>t.value===layout.chapters[0].title));
await engine.preview(standard,layout,4);
assert(drawn.some(t=>t.value==='Overview')&&!drawn.some(t=>t.value==='This vehicle'));
for(const [rawScore,decision] of [[90,'approval'],[80,'pass'],[70,'conditional'],[60.01,'revise'],[60,'reject'],[null,'unrated']]){
 const row=gradeRows.find(b=>b[2]===decision);
 const d={...standard,rawScore,decision,score:row?String(rawScore):'—',result:row?.[1]||'Not assessed'};
 await engine.preview(d,layout,3);
 assert.equal(drawn.filter(t=>t.value==='This vehicle').length,row?1:0);
 if(row)assert.equal(drawn.filter(t=>t.value===row[4]).length,2);
 else assert(drawn.some(t=>t.value==='Not assessed'));
 assert(!drawn.some(t=>/undefined|NaN/.test(t.value)));
}
for(const [rawScore,decision,score,shown] of [[79.999,'conditional','80','< 80'],[60.001,'revise','60','> 60']]){
 await engine.preview({...standard,rawScore,decision,score},layout,3);
 assert.equal(drawn.filter(t=>t.value.includes(shown) && t.value.startsWith('\u2066')).length,2,'Both guide markers respect the open boundary');
}
// Pair pagination must keep the mileage and the complete route name together.
const routes=Array.from({length:27},(_,i)=>['TRIP_'+i+' '+('مسیر طولانی '.repeat(i%4)), 'شهری', '۲','۳۰۰','۴۹۵','۰','RATE_'+i]);
const routeData={...data,roads:{urban:{ink:'#143f48',wash:'#eef6f4',svg:'<svg/>',scene:'<svg/>'}},blocks:[
 {section:'routes',label:'مسیرها'},{label:'برنامه مسیرها'},
 {kind:'roadPanels',caption:'برنامه مسیرها',group:'routes',heads:['مسیر','نوع','روز','هدف','پیمایش','باقی‌مانده','تحقق'],rows:routes,
  panels:routes.map(()=>({kind:'urban',dayLabel:'۲ روز',coverage:1})),symbols:[]}
]};
const offset=encoded.length;
await create(routeData);
const tripPages=encoded.slice(offset,-2);
assert(tripPages.length>=3);
for(const [i] of routes.entries()){
 const matches=tripPages.filter(page=>page.some(t=>t.value.split(' ')[0]==='TRIP_'+i));
 assert.equal(matches.length,1);
 assert(matches[0].some(t=>t.value==='RATE_'+i));
}
// The last indicator may be unpaired. Its label, score and meter must stay together.
const indicators=Array.from({length:15},(_,i)=>({id:'C'+(i+1),ink:'#156853',wash:'#e5f8ee'}));
for(const [lang,rtl] of [['fa',true],['en',false],['zh',false]]){
 const first=encoded.length;
 await create({...data,lang,rtl,artwork:Object.fromEntries(indicators.map(c=>[c.id,'<svg/>'])),blocks:[
  {section:'summary',label:'Summary'},
  {kind:'criteria',criteria:indicators,heads:['Criterion','Score','Weight','Contribution','Completed'],
   rows:indicators.map(c=>[c.id+' '+('شاخص '.repeat(11)),'SCORE_'+c.id,'15%','4.5','2/5']),
   grades:indicators.map(()=> 'strength'),
   meters:indicators.map(c=>({percent:'PROGRESS_'+c.id,count:'2/5',value:40,colors:['#124','#456','#444','#eee']}))}
 ]});
 const pages=encoded.slice(first,-2);
 for(const {id} of indicators){
  const found=pages.filter(page=>page.some(t=>t.value.split(' ')[0]===id));
  assert.equal(found.length,1);
  for(const label of ['SCORE_','PROGRESS_'])assert(found[0].some(t=>t.value===label+id));
 }
}
await assert.rejects(create(data,()=>false),/Case changed/,'Changing cases cancels the download');
for(const [lang,rtl] of [['en',false],['zh',false]]){const empty={...data,lang,rtl,blocks:[],pictures:[],title:lang==='zh'?'车辆评估':'Vehicle assessment',executive:{metrics:[],groups:[],attention:[]},score:'—',decision:'unrated',progress:0};const generated=await create(empty);assert(generated.size>0)}
// Text from a reviewed translation may still include both Arabic digit sets.
// Check the actual canvas, chart, preview, bookmark and document title paths.
const browser=new (require('jsdom').JSDOM)('').window;
Object.assign(env,{DOMParser:browser.DOMParser,XMLSerializer:browser.XMLSerializer});
const mixed='۰١۲٣۴٥۶٧۸٩',digits='0123456789';
for(const lang of ['en','zh']){
 const at=encoded.length,chartLabels=[];
 env.window.BAMCO_TYPE={family:()=>'"B Nazanin",serif',embedChart(root,font,locale){
  assert.equal(locale,lang);assert(font.startsWith('"Times New Roman"'));
  chartLabels.push(root.querySelector('text').textContent);
  assert.equal(root.querySelector('tspan').getAttribute('x'),'20');
 }};
 const src={...data,lang,rtl:false,title:'R'+mixed,subtitle:'Report '+mixed,date:'۲۰۲۶/١۲/٢۸',blocks:[
  {section:'summary',label:'Chapter '+mixed},
  {heads:['Issue'],rows:[['Fuel ۹٫۵٪ '+mixed]]},
  {height:140,svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 50"><text>۴۲ <tspan x="20">'+mixed+'</tspan></text></svg>'}
 ]};
 const before=JSON.stringify(src);
 const layout=await env.window.BAMCO_REPORT_PDF.paginate(src);
 assert.equal(layout.chapters[0].title,'Chapter '+digits);
 await env.window.BAMCO_REPORT_PDF.preview(src,layout,3);
 assert(drawn.some(x=>x.value.includes('Fuel 9.5% '+digits)));
 const pdfText=await (await create(src)).text();
 const labels=encoded.slice(at).flat().map(x=>x.value);
 assert(labels.includes('2026/12/28'));
 assert(!/[۰-۹٠-٩]/.test(labels.join('')));
 assert(chartLabels.length&&chartLabels.every(label=>label==='42 '+digits));
 const titles=Array.from(pdfText.matchAll(/\/Title <([a-fA-F0-9]+)>/g),m=>decode(m[1]));
 assert(titles.includes('Chapter '+digits)&&titles.includes('Report '+digits+' - R'+digits));
 assert.equal(JSON.stringify(src),before);
}
browser.close();
console.log('PASS report PDF: clickable contents, Unicode bookmarks, exact page destinations, long-note pagination, all records, repeated headers, coverage, images, empty cases, cancellation and three languages.');
})().catch(error=>{console.error(error);process.exit(1)});
