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
  const rows=entries.map(d=>{
   const status=visible.get(d.day).report;
   const partial=status==='saved'||status==='draft'||(status!=='complete'&&Boolean(d.m.dailyFormDraft));
   const noFill=!partial&&(status==='complete'||d.m.refueled===false);
   const liters=volumes.get(d.day);
   return {
    ...d,partial,reference:d.km>0?d.km:null,
    filled:d.hasFill?true:noFill?false:null,
    volume:liters>0&&Number.isFinite(liters)?liters:null
   };
  });
  return {rows,tank};
 }
 function build(Excel,groups,context,{language='fa',title=''}={}){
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
  const savedNote=t('فرم روزانه ذخیره شده است. موارد باقی‌مانده را در فرم همان روز ببینید.',
    'Daily form saved. Open the form for this day to see the remaining fields.','每日表单已保存。打开当天的表单可查看待填写项。');
  const headers=[
   t('روز','Day','天'),t('مسیر','Route','路线'),t('مسافت مرجع','Reference distance','参考里程'),
   t('کیلومتر شروع پیمایش','Start odometer','起始里程'),t('کیلومتر پایان پیمایش','End odometer','结束里程'),
   t('اختلاف میزان پیمایش','Daily distance','当日行驶里程'),t('سوخت‌گیری','Refueled','是否加油'),t('حجم سوخت‌گیری','Fuel added','加油量')
  ];
  const color=hex=>({argb:'FF'+hex});
  const sourceNote=report().simulationNote(language);
  const metric=(cell,pattern,simulated=false,status='')=>{
   cell.numFmt=(fa?'[$-3020429]':'')+pattern+(status?' " '+status+'"':'');
   if(simulated||status)cell.note=simulated?sourceNote:status;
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
  for(const group of eligible(groups)){
   const {rows,tank}=dailyRows(group,context);
   if(!rows.length)continue;
   const name=labels[group.tab],ws=book.addWorksheet(name,{
    properties:{tabColor:color('256E62')},
    views:[{state:'frozen',rightToLeft:fa,ySplit:3,showGridLines:false,zoomScale:85}],
    pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:3',horizontalCentered:true,
     margins:{left:.25,right:.25,top:.4,bottom:.4,header:.15,footer:.15}}
   });
   ws.columns=[18,41,20,23,23,22,18,22].map(width=>({width}));
   function band(row,from,to,value,bg,fg,bold=true,size=fa?14:11){
    if(to>from)ws.mergeCells(row,from,row,to);
    const cell=style(ws.getCell(row,from),bg,fg,bold,size);
    cell.value=value;
    return cell;
   }
   band(1,1,8,[t('کنترل پیشرفت','Progress','进度跟踪'),title,name].filter(Boolean).join('   ·   '),'164F50','FFFFFF',true,fa?18:15);
   ws.getRow(1).height=37;
   band(2,1,8,t('مسافت‌ها به کیلومتر و حجم سوخت به لیتر است. اختلاف پیمایش هر روز از تفاضل کیلومتر پایان و شروع همان روز به دست می‌آید.',
    'Distances in km and fuel in liters. Daily distance is the end reading minus the start reading for that day.',
    '里程单位为公里，加油量单位为升。当日行驶里程为结束里程减去起始里程。'),'E6F3F0','265B55',false);
   ws.getRow(2).height=26;
   const header=ws.getRow(3);header.values=headers;header.height=38;
   header.eachCell((cell,col)=>style(cell,col<4?'2F7568':col<7?'37677B':'655789','FFFFFF',true));
   const first=4,last=3+rows.length,total=last+1,summary=total+1;
   const indices=new Map();
   for(const [i,d] of rows.entries()){
    const index=first+i,row=ws.getRow(index),mark=d.simulated;
    indices.set(d.day,index);
    const route=d.legs.map(leg=>{
     const text=leg.route||leg.name||[leg.origin,leg.destination].filter(Boolean).join(' — ')||leg.type||'—';
     return fa?text:window.BAMCO_I18N?.text?.(text)||text;
    }).join('\n');
    const diff=d.start!==null&&d.end!==null&&d.actual!==null
     ?{formula:'IF(AND(COUNT(D'+index+':E'+index+')=2,E'+index+'>=D'+index+'),ROUND(E'+index+'-D'+index+',3),"")',result:d.actual}
     :d.actual;
    row.values=[d.day,route,d.reference,d.start,d.end,diff,d.filled===null?unknown:d.filled?yes:no,d.volume];
    const lines=route.split('\n').reduce((n,s)=>n+Math.max(1,Math.ceil(s.length/(zh?18:32))),0);
    row.height=Math.min(409,Math.max(27,lines*18+8));
    const simulated={4:mark.startKm,5:mark.endKm,6:mark.distanceKm,8:mark.fuelLiters};
    for(let col=1;col<=8;col++){
     const cell=row.getCell(col),partialDay=col===1&&d.partial;
     const status=partialDay&&group.tab!=='drive'?draft:'';
     let bg=i%2?'F4F8FA':'FFFFFF',fg='214353';
     if(col===1){bg='E8F4F1';fg='195E52'}
     if(col===6&&d.actual!==null){bg='E7F2FA';fg='235977'}
     if(col===7&&d.filled){bg='E6F5ED';fg='1C654F'}
     if((col===7&&d.filled===null)||(col===8&&d.hasFill&&d.volume===null)){bg='FFF2F1';fg='A03D41'}
     if(status){bg='FFF5DE';fg='85530E'}
     style(cell,bg,fg,[1,6,7].includes(col),undefined,col===2?(fa?'right':'left'):'center');
     if(cell.value!==null&&col!==2&&col!==7)metric(cell,col===1?'0':col===8?liters:km,simulated[col],status);
     if(partialDay&&group.tab==='drive')cell.note=savedNote;
    }
   }
   const range=col=>col+first+':'+col+last;
   ws.getRow(total).height=32;
   band(total,1,2,t('جمع','Total','合计'),'D8EEE8','164F50');
   band(total,4,5,'—','E4EFF3','325D6D');
   const sum=(col,letter,field,format,simulated)=>{
    const recorded=rows.filter(d=>d[field]!==null);
    const result=recorded.reduce((acc,d)=>acc+d[field],0);
    const formula='IF(COUNT('+range(letter)+'),SUM('+range(letter)+'),"")';
    const value=recorded.length?{formula,result}:'—';
    const cell=band(total,col,col,value,'D8EEE8','164F50');
    if(recorded.length)metric(cell,format,simulated);
   };
   sum(3,'C','reference',km);
   sum(6,'F','actual',km,rows.some(d=>d.simulated.distanceKm));
   const count=band(total,7,7,{formula:'COUNTIF('+range('G')+',"'+yes+'")',result:tank.fills},'D8EEE8','164F50');
   metric(count,'0" '+t('بار','fills','次')+'"');
   if(rows.every(d=>d.filled===false)){
    const empty=band(total,8,8,{formula:'SUM('+range('H')+')',result:0},'D8EEE8','164F50');
    metric(empty,liters);
   }else sum(8,'H','volume',liters,tank.simulatedLiters);
   // Do not use SUM(F) for consumption. The dashboard also counts gaps in the odometer.
   const span=tank.ranges[0],start=span&&'D'+indices.get(span.first),end=span&&'E'+indices.get(span.last);
   ws.getRow(summary).height=38;
   band(summary,1,2,t('پیمایش مبنای مصرف (کیلومتر)','Distance for consumption (km)','油耗计算里程（公里）'),'E3EFF6','285874');
   const distance=band(summary,3,4,tank.actual===null?'—':{
    formula:'IF(AND(COUNT('+start+','+end+')=2,'+end+'>='+start+'),ROUND('+end+'-'+start+',3),"")',result:tank.actual
   },'E3EFF6','194C63');
   if(tank.actual!==null)metric(distance,km,tank.simulatedDistance);
   band(summary,5,7,t('مصرف سوخت (لیتر در ۱۰۰ کیلومتر)','Fuel consumption (L/100 km)','百公里油耗（升）'),'EEE9F8','514479');
   const rate=band(summary,8,8,tank.rate===null?'—':{
    formula:'IF(AND(ISNUMBER(C'+summary+'),C'+summary+'>0,H'+total+'>0),100*H'+total+'/C'+summary+',"")',result:tank.rate
   },'DCD4F2','473774',true,fa?16:13);
   if(tank.rate!==null)metric(rate,'0.00',tank.simulatedDistance||tank.simulatedLiters);
   let foot=summary;
   function note(text,warning=false){
    band(++foot,1,8,text,warning?'FFF3DB':'F3F7F9',warning?'824D14':'39596A',false,fa?13:11);
    ws.getRow(foot).height=27;
   }
   note(t('مبنای مصرف، فاصله از اولین کیلومتر شروع ثبت‌شده تا کیلومتر پایان آخرین روز دارای ثبت است. این مقدار می‌تواند با جمع پیمایش روزانه متفاوت باشد.',
    'Consumption uses the first recorded start and the last recorded day’s end. This distance can differ from the sum of daily distances.',
    '油耗依据首次记录的起始里程和最后记录日的结束里程计算，可能与每日行驶里程总和不同。'));
   if(rows.some(d=>d.actual!==null&&(d.start===null||d.end===null)))
    note(t('برای روزهای بدون عدد کیلومترشمار، اگر مسافت روزانه جداگانه ثبت شده باشد، همان عدد در ستون اختلاف پیمایش آمده است.',
     'Where odometer readings are absent, the daily distance column uses the recorded trip distance if available.',
     '若无里程表读数，当日行驶里程采用已记录的行驶距离（如有）。'));
   if(group.tab!=='drive'&&rows.some(d=>d.partial))note(t('ردیف‌های دارای برچسب «پیش‌نویس» مانند داشبورد با آخرین اطلاعات ذخیره‌شده در محاسبات آمده‌اند.',
    'As on the dashboard, draft rows use the latest saved readings.','与仪表板一致，草稿行采用最近保存的数据。'),true);
   if(rows.some(d=>d.hasFill&&d.volume===null||d.filled===null&&(d.start!==null||d.end!==null)))
    note(t('اطلاعات سوخت‌گیری بعضی روزها ناقص است. جمع سوخت و مصرف فقط بر اساس حجم‌های ثبت‌شده محاسبه شده‌اند.',
     'Some refueling data is incomplete. Only recorded volumes are included in totals and consumption.',
     '部分加油记录不完整，合计及油耗仅计入已记录的加油量。'),true);
   if(tank.rate===null)note(t('برای محاسبه مصرف، پیمایش مبنا و مجموع حجم سوخت باید مشخص و بیشتر از صفر باشند.',
    'A positive distance and a positive recorded fuel volume are needed to calculate consumption.',
    '计算油耗需有大于零的行驶里程和已记录加油量。'));
   ws.pageSetup.printArea='A1:H'+foot;
  }
  return book;
 }
 window.BAMCO_PROGRESS_EXPORT={build};
})();
