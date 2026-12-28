(() => {
 'use strict';
 // The progress view determines the permitted sections. The dashboard owns the
 // rules for readings, saved drafts, multi-leg distances and fuel consumption.
 const report=()=>window.BAMCO_REPORT;
 const eligible=groups=>groups.filter(g=>['drive','durability','comprehensive'].includes(g.tab)&&g.days.length);
 function dailyRows({tab,days},context){
  const visible=new Map(days.map(d=>[Number(d.day),d]));
  const trip=report().journey(context.snapshot,tab,context[tab+'Plan']);
  const entries=trip.days.filter(d=>visible.has(d.day));
  const fuel=trip.fuel.filter(d=>visible.has(d.day));
  const volumes=new Map(fuel.map(d=>[d.day,d.liters]));
  const tank=report().fuelSummary([{tab,days:entries,fuel}]);
  const binary=report().binaryFuelStatus(tab,context.snapshot.missions?.['readingPolicy:general']);
  const rows=entries.map(d=>{
   const status=visible.get(d.day).report;
   const partial=status==='saved'||status==='draft'||(status!=='complete'&&Boolean(d.m.dailyFormDraft));
   const noFill=binary||(!partial&&(status==='complete'||d.m.refueled===false));
   const liters=volumes.get(d.day);
   return {
    ...d,partial,reference:d.km>0?d.km:null,
    filled:d.hasFill?true:noFill?false:null,
    volume:liters>0&&Number.isFinite(liters)?liters:null
   };
  });
  return {rows,tank};
 }
 function routeParts(leg){
  if(leg.route||leg.name)return [leg.route||leg.name];
  const places=[leg.origin,leg.destination].filter(Boolean);
  return places.length?places:[leg.type||'—'];
 }
 function routeText(source,language){
  if(language==='fa')return source;
  return window.BAMCO_COMMENTS?.reviewed?.(source,language) ?? window.BAMCO_I18N?.text?.(source,language) ?? source;
 }
 const sections=(groups,context)=>eligible(groups).map(group=>({tab:group.tab,...dailyRows(group,context)}));
 // Capture the same permitted rows used for the workbook before waiting on any
 // unmatched place names. An itinerary can share endpoints with other days.
 async function buildLocalized(Excel,groups,context,{language='fa'}={}){
  const data=sections(groups,context);
  const places=new Map();
  if(language!=='fa'){
   for(const {rows} of data)for(const {legs} of rows)for(const leg of legs){
    for(const source of routeParts(leg))places.set(source,routeText(source,language));
   }
   await Promise.all([...places].map(async([source,label])=>{
    const unresolved=language==='zh'?/\p{Script=Arabic}/u:/[\p{Script=Arabic}\p{Script=Han}]/u;
    if(unresolved.test(label)&&window.BAMCO_COMMENTS?.translate){
     places.set(source,await window.BAMCO_COMMENTS.translate(source,language));
    }
   }));
  }
  return workbook(Excel,data,language,places);
 }
 function build(Excel,groups,context,{language='fa'}={}){
  return workbook(Excel,sections(groups,context),language);
 }
 function workbook(Excel,data,language,places){
  const fa=language==='fa',zh=language==='zh';
  const t=(faLabel,en,cn)=>fa?faLabel:zh?cn:en;
  const book=new Excel.Workbook();
  book.creator='BAMCO';book.calcProperties.fullCalcOnLoad=true;
  const labels={
   drive:t('قابلیت رانندگی','Drivability','驾驶性能'),
   durability:t('دوام','Durability','耐久性'),
   comprehensive:t('ارزیابی جامع','Comprehensive assessment','综合评估')
  };
  const yes=t('بله','Yes','是'),no=t('خیر','No','否'),unknown=t('نامشخص','Unknown','未知');
  const draft=t('پیش‌نویس','Draft','草稿');
  const headers=[
   t('روز','Day','天'),t('مسیر','Route','路线'),t('مسافت مرجع (کیلومتر)','Reference distance (km)','参考里程（公里）'),
   t('کیلومتر شروع پیمایش','Start odometer (km)','起始里程表读数（公里）'),t('کیلومتر پایان پیمایش','End odometer (km)','结束时里程表读数（公里）'),
   t('اختلاف میزان پیمایش (کیلومتر)','Daily distance (km)','当日行驶里程（公里）'),t('سوخت‌گیری','Refueled','是否加油'),t('حجم سوخت‌گیری (لیتر)','Fuel added (L)','加油量（升）')
  ];
  const color=hex=>({argb:'FF'+hex});
  const metric=(cell,pattern,status='')=>{
   cell.numFmt=(fa?'[$-3020429]':'')+pattern+(status?' " '+status+'"':'');
  };
  function style(cell,bg,fg,bold=false,size=fa?13:11,align='center'){
   cell.fill={type:'pattern',pattern:'solid',fgColor:color(bg)};
   cell.font={name:t('B Nazanin','Times New Roman','Microsoft YaHei'),size,bold,color:color(fg)};
   cell.alignment={horizontal:align,vertical:'middle',wrapText:true,readingOrder:fa?'rtl':'ltr'};
   const edge={style:'thin',color:color('DCE9E8')};
   cell.border={bottom:edge,left:edge,right:edge};
   return cell;
  }
  const km='#,##0.0##',liters='#,##0.00';
  for(const group of data){
   const {rows,tank}=group;
   if(!rows.length)continue;
   const ws=book.addWorksheet(labels[group.tab],{
    properties:{tabColor:color('256E62')},
    views:[{state:'frozen',rightToLeft:fa,ySplit:1,showGridLines:false,zoomScale:85}],
    pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:1',horizontalCentered:true,
     margins:{left:.25,right:.25,top:.4,bottom:.4,header:.15,footer:.15}}
   });
   ws.columns=[18,41,20,23,23,22,18,22].map(width=>({width}));
   function band(row,from,to,value,bg,fg,bold=true,size=fa?14:11){
    if(to>from)ws.mergeCells(row,from,row,to);
    const cell=style(ws.getCell(row,from),bg,fg,bold,size);
    cell.value=value;
    return cell;
   }
   const header=ws.getRow(1);header.values=headers;header.height=44;
   header.eachCell((cell,col)=>style(cell,col<4?'2F7568':col<7?'37677B':'655789','FFFFFF',true));
   const first=header.number+1,last=first+rows.length-1,total=last+1,summary=total+1;
   const indices=new Map();
   for(const [i,d] of rows.entries()){
    const index=first+i,row=ws.getRow(index);
    indices.set(d.day,index);
    const route=d.legs.map(leg=>routeParts(leg).map(source=>
     places?.get(source)??routeText(source,language)).join(' — ')).join('\n');
    const diff=d.start!==null&&d.end!==null&&d.actual!==null
     ?{formula:'IF(AND(COUNT(D'+index+':E'+index+')=2,E'+index+'>=D'+index+'),ROUND(E'+index+'-D'+index+',3),"")',result:d.actual}
     :d.actual;
    row.values=[d.day,route,d.reference,d.start,d.end,diff,d.filled===null?unknown:d.filled?yes:no,d.volume];
    const lines=route.split('\n').reduce((n,s)=>n+Math.max(1,Math.ceil(s.length/(zh?18:32))),0);
    row.height=Math.min(409,Math.max(27,lines*18+8));
    for(let col=1;col<=8;col++){
     const cell=row.getCell(col),status=col===1&&d.partial&&group.tab!=='drive'?draft:'';
     let bg=i%2?'F4F8FA':'FFFFFF',fg='214353';
     if(col===1){bg='E8F4F1';fg='195E52'}
     if(col===6&&d.actual!==null){bg='E7F2FA';fg='235977'}
     if(col===7&&d.filled){bg='E6F5ED';fg='1C654F'}
     if((col===7&&d.filled===null)||(col===8&&d.hasFill&&d.volume===null)){bg='FFF2F1';fg='A03D41'}
     if(status){bg='FFF5DE';fg='85530E'}
     style(cell,bg,fg,[1,6,7].includes(col),undefined,col===2?(fa?'right':'left'):'center');
     if(cell.value!==null&&col!==2&&col!==7)metric(cell,col===1?'0':col===8?liters:km,status);
    }
   }
   const range=col=>col+first+':'+col+last;
   ws.getRow(total).height=32;
   band(total,1,2,t('جمع','Total','合计'),'D8EEE8','164F50');
   band(total,4,5,'—','E4EFF3','325D6D');
   const sum=(col,letter,field,format)=>{
    const recorded=rows.filter(d=>d[field]!==null);
    const result=recorded.reduce((acc,d)=>acc+d[field],0);
    const formula='IF(COUNT('+range(letter)+'),SUM('+range(letter)+'),"")';
    const value=recorded.length?{formula,result}:'—';
    const cell=band(total,col,col,value,'D8EEE8','164F50');
    if(recorded.length)metric(cell,format);
   };
   sum(3,'C','reference',km);
   sum(6,'F','actual',km);
   const count=band(total,7,7,{formula:'COUNTIF('+range('G')+',"'+yes+'")',result:tank.fills},'D8EEE8','164F50');
   metric(count,'0" '+t('بار','fills','次')+'"');
   if(rows.every(d=>d.filled===false)){
    const empty=band(total,8,8,{formula:'SUM('+range('H')+')',result:0},'D8EEE8','164F50');
    metric(empty,liters);
   }else sum(8,'H','volume',liters);
   // Do not use SUM(F) for consumption. The dashboard also counts gaps in the odometer.
   const span=tank.ranges[0],start=span&&'D'+indices.get(span.first),end=span&&'E'+indices.get(span.last);
   ws.getRow(summary).height=38;
   band(summary,1,2,t('پیمایش مبنای مصرف (کیلومتر)','Distance for consumption (km)','油耗计算里程（公里）'),'E3EFF6','285874');
   const distance=band(summary,3,4,tank.actual===null?'—':{
    formula:'IF(AND(COUNT('+start+','+end+')=2,'+end+'>='+start+'),ROUND('+end+'-'+start+',3),"")',result:tank.actual
   },'E3EFF6','194C63');
   if(tank.actual!==null)metric(distance,km);
   band(summary,5,7,t('مصرف سوخت (لیتر در ۱۰۰ کیلومتر)','Fuel consumption (L/100 km)','百公里油耗（升）'),'EEE9F8','514479');
   const rate=band(summary,8,8,tank.rate===null?'—':{
    formula:'IF(AND(ISNUMBER(C'+summary+'),C'+summary+'>0,H'+total+'>0),100*H'+total+'/C'+summary+',"")',result:tank.rate
   },'DCD4F2','473774',true,fa?16:13);
   if(tank.rate!==null)metric(rate,'0.00');
   ws.pageSetup.printArea='A1:H'+summary;
  }
  return window.BAMCO_EXCEL_FONTS.apply(book,language);
 }
 window.BAMCO_PROGRESS_EXPORT={build,buildLocalized};
})();
