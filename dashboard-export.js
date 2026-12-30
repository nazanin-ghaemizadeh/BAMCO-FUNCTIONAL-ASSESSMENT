(() => {
 'use strict';
 const canonical=v=>String(v||'').replace(/ي/g,'ی').replace(/ك/g,'ک').trim();
 const sum=values=>values.reduce((a,b)=>a+b,0);
 const mean=values=>values.length?sum(values)/values.length:null;
 const fx=(formula,result)=>({formula,result:result??''});
 const scoreFormat='0.0000',percentFormat='0.0000%',weightFormat='0.000000';
 const color=hex=>({argb:'FF'+hex});
 const fill=hex=>({type:'pattern',pattern:'solid',fgColor:color(hex)});

 // A mileage checkpoint may have several scores under one planned key.
 // Preserve every occurrence. Daily records superseded by phase scores stay
 // in the trace sheet only, exactly as in report-model.questionValues.
 function occurrences(unit){
  const current=unit.entries.filter(e=>!e.legacy),effective=current.length?current:unit.entries;
  const byKey=new Map(Array.from(unit.expected,key=>[key,[]]));
  for(const entry of effective){
   if(!byKey.has(entry.key))byKey.set(entry.key,[]);
   byKey.get(entry.key).push(entry);
  }
  const slots=[];
  for(const [key,entries] of byKey){
   if(!entries.length)slots.push({tab:unit.tab,key});
   for(const entry of entries)slots.push({tab:unit.tab,key,entry});
  }
  return {slots,old:current.length?unit.entries.filter(e=>e.legacy):[]};
 }

 function prepare(model){
  const questions=[],subs=[],criteria=[];
  const unclassified=model.units.filter(u=>!model.rows.some(c=>c.id===u.categoryId));
  const rows=unclassified.length?[...model.rows,{id:'',name:'',units:unclassified}]:model.rows;
  for(const row of rows){
   const units=new Map();
   for(const unit of row.units){
    const id=unit.test.id;
    if(!units.has(id))units.set(id,{test:unit.test,criterion:row,slots:[],old:[],tabs:new Set(),planned:0});
    const q=units.get(id),part=occurrences(unit);
    q.tabs.add(unit.tab);q.planned+=unit.expected.size;
    q.slots.push(...part.slots);q.old.push(...part.old);
   }
   const list=Array.from(units.values()),members=new Map();
   for(const q of list){
    const values=q.slots.map(s=>s.entry?.score).filter(Number.isFinite);
    q.count=values.length;q.avg=mean(values);q.key=questions.length+1;
    q.sub=canonical(q.test.sub||q.test.id);
    if(!members.has(q.sub))members.set(q.sub,[]);
    members.get(q.sub).push(q);questions.push(q);
   }
   if(!row.id)continue;
   const group=Number(row.id.slice(1));
   const {groups}=window.BAMCO_WEIGHTING_POLICY.subcriterionGroups(list.map(q=>({sub:q.sub,value:q.avg??0})),group,model.weighting);
   const item={row,subs:[]};
   for(const g of groups){
    const qs=members.get(g.name),rated=qs.filter(q=>q.avg!=null);
    const sub={id:subs.length+1,row,name:g.name,questions:qs,count:rated.length,
     avg:mean(rated.map(q=>q.avg)),raw:model.weighting?g.weight:rated.length};
    for(const q of qs)q.subId=sub.id;
    item.subs.push(sub);subs.push(sub);
   }
   const total=sum(item.subs.map(s=>s.count?s.raw:0));
   for(const s of item.subs)s.share=total&&s.count?s.raw/total:0;
   item.avg=total?sum(item.subs.map(s=>s.share*(s.avg??0))):null;
   criteria.push(item);
  }
  const total=sum(criteria.map(c=>c.avg==null?0:c.row.rawWeight));
  for(const c of criteria){
   c.share=total&&c.avg!=null?c.row.rawWeight/total:0;
   c.contribution=c.avg==null?null:c.avg*10*c.share;
  }
  const final=total?sum(criteria.map(c=>c.contribution??0)):null;
  // Keep questions of each subcriterion contiguous for the grouped average columns.
  questions.sort((a,b)=>(a.subId??Number.MAX_SAFE_INTEGER)-(b.subId??Number.MAX_SAFE_INTEGER)||a.key-b.key);
  return {criteria,subs,questions,final,repeats:Math.max(1,...questions.map(q=>q.slots.length))};
 }

 function build(Excel,model,{title='',language='fa'}={}){
  const fa=language==='fa',zh=language==='zh',li=fa?0:zh?2:1;
  const t=(...values)=>values[li],label=key=>window.BAMCO_DASHBOARD_TEXT?.[key]?.[li]||key;
  const tx=value=>fa?canonical(value):window.BAMCO_I18N?.text(value,language)||value;
  const {criteria,subs,questions,final,repeats}=prepare(model);
  const book=new Excel.Workbook();
  book.creator='BAMCO';book.calcProperties.fullCalcOnLoad=true;
  const names=t(['خلاصه','زیرشاخص‌ها','سوالات','تکرارها','جمع‌بندی نقاط ارزیابی'],['Summary','Subcriteria','Questions','Occurrences','Assessment findings'],['汇总','子指标','问题','评分明细','评估发现汇总']);
  const palette=['17574F','305F88','584F85','426776','23695D'];
  const font=(bold=false,ink='173E45',size=fa?13:11)=>({
   name:window.BAMCO_EXCEL_FONTS.faces[language],bold,size,color:color(ink)});
  function sheet(i,headers,widths,freeze=1,top=1){
   const ws=book.addWorksheet(names[i],{
    properties:{tabColor:color(palette[i])},
    views:[{state:'frozen',rightToLeft:fa,xSplit:freeze,ySplit:top,showGridLines:false,zoomScale:85}],
    pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:i===2?2:1,fitToHeight:0,printTitlesRow:'1:'+top}
   });
   ws.columns=widths.map(width=>({width}));
   const head=ws.getRow(1);head.values=headers;head.height=46;
   head.eachCell(cell=>{
    cell.fill=fill(palette[i]);cell.font=font(true,'FFFFFF');
    cell.alignment={vertical:'middle',horizontal:'center',wrapText:true};
   });
   return ws;
  }
  function append(ws,values,{formats={},focus=[],left=[],inputs=[],tall=0}={}){
   const row=ws.addRow(values);
   row.height=tall||26;
   for(let col=1;col<=values.length;col++){
    const cell=row.getCell(col),numeric=typeof cell.value==='number'||!!cell.formula;
    const latin=fa&&typeof cell.value==='string'&&/[a-z]/i.test(cell.value)&&!/[\u0600-\u06ff]/.test(cell.value);
    const selected=focus.includes(col),input=inputs.includes(col);
    cell.font=font(selected,input?'1D5594':selected?'155D4A':'244554');
    cell.fill=fill(input?'EDF5FF':selected?'E2F3EC':row.number%2?'F3F7F9':'FFFFFF');
    cell.alignment={horizontal:left.includes(col)?fa?'right':'left':'center',vertical:'middle',wrapText:!numeric,readingOrder:numeric||latin||!fa?'ltr':'rtl'};
    cell.border={bottom:{style:'thin',color:color('DFE9EE')}};
    if(formats[col])cell.numFmt=formats[col];
    if(left.includes(col)&&typeof cell.value==='string'){
     const lines=cell.value.split('\n').reduce((n,s)=>n+Math.max(1,Math.ceil(s.length/(ws.getColumn(col).width*.8))),0);
     row.height=Math.min(409,Math.max(row.height,lines*18+7));
    }
   }
   return row;
  }

  const criterion=t('شاخص','Criterion','指标'),sub=t('زیرشاخص','Subcriterion','子指标');
  const code=t('شناسه سوال','Question ID','问题编号'),question=t('آزمون','Test','测试');
  const moduleName=t('بخش','Section','模块'),score=t('نمره','Score','得分');
  const raw=t('وزن اولیه','Raw weight','原始权重'),ratedWeight=t('وزن دارای نمره','Rated weight','已评分权重');
  const share=t('وزن موثر','Effective weight','有效权重'),avg=t('میانگین از ۱۰','Mean / 10','平均分 / 10');
  const diff=t('اختلاف','Difference','差值'),criterionId=t('کد شاخص','Criterion ID','指标编号'),subId=t('کد گروه','Group ID','分组编号');
  const rowId=t('ردیف مرجع','Row ID','行号'),rated=t('دارای نمره','Rated','已评分');
  const summary=sheet(0,[criterion,t('زیرشاخص نمره‌دار','Rated subcriteria','已评分子指标数'),avg,raw,
   t('وزن نسبی','Policy share','相对权重'),ratedWeight,share,t('سهم از ۱۰۰','Points / 100','贡献分 / 100'),
   t('مقدار نمودار','Chart value','图表值'),t('میانگین داشبورد','Dashboard mean','仪表板均值'),diff,t('وزن جایگزین زیرشاخص','Fallback subweights','替代子权重'),criterionId],
   [38,19,18,18,18,18,18,18,18,18,16,20,19]);
  const detail=sheet(1,[criterion,sub,t('کل سوالات','Questions','问题数'),t('سوال نمره‌دار','Rated questions','已评分问题数'),avg,raw,ratedWeight,share,
   t('سهم از ۱۰','Points / 10','贡献分 / 10'),rated,subId,criterionId],
   [34,43,15,17,17,18,18,18,17,14,14,15]);
  const matrix=sheet(2,[criterion,sub,question,moduleName,t('تکرار برنامه','Planned','计划次数'),t('تعداد نمره','Scores','评分次数'),
   ...Array.from({length:repeats},(_,i)=>score+' '+(i+1)),avg,t('میانگین زیرشاخص','Subcriterion mean','子指标均值'),t('میانگین شاخص','Criterion mean','指标均值'),
   subId,rated,rowId,criterionId,code],
   [30,34,47,22,14,14,...Array(repeats).fill(12),18,19,19,14,14,14,15,21],1);
  // Keep the unassigned scores of each criterion together without making
  // them an extra rated subcriterion. Use an ID outside the positive sub IDs.
  const missingIds=new Map(criteria.map(({row},i)=>[row.id,-1-i]));
  const pointId=q=>canonical(q.test.sub)?q.subId:missingIds.get(q.criterion.id);
  const trace=sheet(3,[criterion,sub,question,t('شماره تکرار','Repeat','次数'),score,moduleName,t('روز','Day','天'),t('نوع مسیر','Road type','道路类型'),
   t('تاریخ','Date','日期'),t('فاز','Phase','阶段'),t('ربع پیمایش','Quarter','里程阶段'),t('وضعیت هنگام خروجی','Status at export','导出时状态'),
   t('کلید ثبت','Record key','记录编号'),rowId,code,subId],
   [30,34,47,15,14,23,14,25,16,12,14,30,52,14,21,14],1);
  // IDs are retained in hidden columns rather than deleted. This keeps
  // cross-sheet formulas unambiguous even for duplicate names/translations.
  const range=(ws,col,count)=>"'"+ws.name+"'!$"+col+'$2:$'+col+'$'+Math.max(2,1+count);
  const qr=col=>range(matrix,col,questions.length),sr=col=>range(detail,col,subs.length),mr=col=>range(summary,col,criteria.length);
  const letter=n=>matrix.getColumn(n).letter;
  const lastScore=letter(6+repeats),meanCol=letter(7+repeats),subMeanCol=7+repeats+1,mainMeanCol=7+repeats+2;
  const subCol=letter(10+repeats),ratedCol=letter(11+repeats),keyCol=letter(12+repeats),criterionCol=letter(13+repeats);
  const groupRange=new Map(),criterionRange=new Map();
  const keepRange=(map,key,row)=>{if(!map.has(key))map.set(key,{first:row,last:row});else map.get(key).last=row;};
  function traceRow(q,slot,index){
   const {tab,key,entry}=slot,r=trace.rowCount+1,part=key.split(':')[1];
   const check=key.match(/@([a-z]+)-([1-4])$/),old=index==null;
   const day=entry?.day||(/^\d+$/.test(part)?Number(part):null);
   // A planned question without a score still belongs to the day's form.
   // Only numeric day slots have a date. Never infer one for a phase or quarter.
   const daily=!entry&&day?window.BAMCO_REPORT.dailyInfo(model.snapshot?.missions?.[tab+':'+day]):null;
   const rawDate=entry?entry.date:daily?.date;
   const date=rawDate&&!fa?(window.BAMCO_I18N?.formatDigits?.(rawDate,language)??rawDate):rawDate;
   const phase=entry?.phase||(/^phase-\d+$/.test(part)?Number(part.slice(6)):null);
   const slotGroup=model.driveSlots?.get(key)?.group;
   const road=entry?.routeId||check?.[1],quarter=entry?.quarter||(check?Number(check[2]):null);
   const status=old?t('جایگزین شده','Superseded','已替代'):!entry?t('بدون نمره','Unrated','未评分'):
    entry.legacy?t('نمره روزانه پیشین','Prior daily score','原每日评分'):t('ثبت شده','Recorded','已记录');
   const ref='INDEX('+qr(letter(7+(index??0)))+',MATCH(N'+r+','+qr(keyCol)+',0))';
   const value=old?entry.score:fx('IF(ISBLANK('+ref+'),"",'+ref+')',entry?.score);
   const result=append(trace,[q.criterion.id?tx(q.criterion.name):t('بدون وزن','Unweighted','未加权'),tx(q.test.sub)||q.test.id,tx(q.test.name),
    old?null:index+1,value,label(tab),phase?(zh?'第'+phase+'阶段':t('فاز ','Phase ','')+phase):day,slotGroup?window.BAMCO_DRIVE_QUESTIONS.label(slotGroup,language):road?label(road):null,date||null,
    phase,quarter,status,entry?.recordKey||key,q.key,q.test.id,pointId(q)],{focus:[5],left:[1,2,3],tall:40});
   if(old){result.getCell(5).note=t('نمره جایگزین شده؛ در محاسبه اثر ندارد.','Superseded score; excluded from calculations.','已替代评分，不计入计算。');result.getCell(5).fill=fill('FFF2DF');}
  }
  for(const q of questions){
   const r=matrix.rowCount+1,span='G'+r+':'+lastScore+r;
   const values=Array.from({length:repeats},(_,i)=>q.slots[i]?.entry?.score??null);
   const inputs=q.slots.map((_,i)=>7+i);
   const category=q.criterion.id?tx(q.criterion.name):t('بدون وزن','Unweighted','未加权');
   append(matrix,[category,tx(q.test.sub)||q.test.id,tx(q.test.name),[...q.tabs].map(label).join(' / '),
    q.planned,fx('COUNT('+span+')',q.count),...values,fx('IF(F'+r+'>0,AVERAGE('+span+'),"")',q.avg),null,null,
    q.subId??null,fx('COUNT('+meanCol+r+')',q.count?1:0),q.key,q.criterion.id,q.test.id],
    {formats:{[repeats+7]:scoreFormat},focus:[repeats+7,subMeanCol,mainMeanCol],inputs,left:[1,2,3,4],tall:40});
   if(q.subId!=null)keepRange(groupRange,q.subId,r);
   if(q.criterion.id)keepRange(criterionRange,q.criterion.id,r);
   if(q.slots.length)matrix.dataValidations.add('G'+r+':'+letter(6+q.slots.length)+r,{
    type:'decimal',operator:'between',formulae:[1,10],allowBlank:true,showErrorMessage:true,errorStyle:'stop',
    error:t('نمره باید بین ۱ و ۱۰ باشد.','Enter a score between 1 and 10.','请输入 1 至 10 之间的分数。')
   });
   q.slots.forEach((s,i)=>traceRow(q,s,i));
   for(const entry of q.old)traceRow(q,{tab:entry.tab,key:entry.key,entry},null);
  }
  for(const s of subs){
   const r=detail.rowCount+1;
   const memberSum=column=>'SUMIF('+qr(subCol)+',K'+r+','+qr(column)+')';
   const within='SUMIF('+sr('L')+',L'+r+','+sr('G')+')';
   append(detail,[tx(s.row.name),tx(s.name),fx('COUNTIF('+qr(subCol)+',K'+r+')',s.questions.length),
    fx(memberSum(ratedCol),s.count),fx('IF(D'+r+'>0,'+memberSum(meanCol)+'/D'+r+',"")',s.avg),
    model.weighting?s.raw:fx('D'+r,s.raw),fx('IF(D'+r+'>0,F'+r+',0)',s.count?s.raw:0),
    fx('IF('+within+'>0,G'+r+'/'+within+',0)',s.share),
    fx('IF(D'+r+'>0,E'+r+'*H'+r+',"")',s.avg==null?null:s.avg*s.share),fx('COUNT(E'+r+')',s.count?1:0),s.id,s.row.id],
    {formats:{5:scoreFormat,6:weightFormat,7:weightFormat,8:percentFormat,9:scoreFormat},left:[1,2],focus:[5,8,9],inputs:model.weighting?[6]:[],tall:36});
  }
  const mainEnd=Math.max(2,1+criteria.length),mainSum=col=>'SUM($'+col+'$2:$'+col+'$'+mainEnd+')';
  const base=mainSum('D'),ratedTotal=mainSum('F'),max='MAX($D$2:$D$'+mainEnd+')';
  const delta=(a,b)=>a==null||b==null?null:Math.round((a-b)*1e10)/1e10;
  const difference=(a,b)=>'IF(COUNT('+a+','+b+')=2,ROUND('+a+'-'+b+',10),"")';
  for(const c of criteria){
   const r=summary.rowCount+1,row=c.row;
   const memberSum=column=>'SUMIF('+sr('L')+',M'+r+','+sr(column)+')';
   append(summary,[tx(row.name),fx(memberSum('J'),c.subs.filter(s=>s.count).length),
    fx('IF('+memberSum('G')+'>0,'+memberSum('I')+',"")',c.avg),row.rawWeight,
    fx('IF('+base+'>0,D'+r+'/'+base+',0)',row.weight),
    fx('IF(COUNT(C'+r+'),D'+r+',0)',c.avg==null?0:row.rawWeight),
    fx('IF('+ratedTotal+'>0,F'+r+'/'+ratedTotal+',0)',c.share),
    fx('IF(COUNT(C'+r+'),C'+r+'*10*G'+r+',"")',c.contribution),
    fx('IF(COUNT(C'+r+'),IF('+max+'>0,C'+r+'*10*D'+r+'/'+max+',0),"")',row.visual),
    row.avg,fx(difference('C'+r,'J'+r),delta(c.avg,row.avg)),row.weightFallback?t('بله','Yes','是'):t('خیر','No','否'),row.id],
    {formats:{3:scoreFormat,4:weightFormat,5:percentFormat,6:weightFormat,7:percentFormat,8:scoreFormat,9:scoreFormat,10:scoreFormat,11:'0.000000'},focus:[3,7,8],inputs:[4],left:[1],tall:36});
  }
  // Display one formula per group, merged down its question rows. Criterion
  // means link to the weighted summary, not an unweighted average of subgroups.
  function mergedAverage(group,col,ref,result){
   if(!group)return;
   if(group.last>group.first)matrix.mergeCells(group.first,col,group.last,col);
   const cell=matrix.getCell(group.first,col);
   cell.value=fx('IF(ISNUMBER('+ref+'),'+ref+',"")',result);
   cell.numFmt=scoreFormat;cell.alignment={horizontal:'center',vertical:'middle'};
  }
  for(const s of subs){
   const g=groupRange.get(s.id);if(!g)continue;
   mergedAverage(g,subMeanCol,'INDEX('+sr('E')+',MATCH('+subCol+g.first+','+sr('K')+',0))',s.avg);
  }
  for(const c of criteria){
   const g=criterionRange.get(c.row.id);if(!g)continue;
   mergedAverage(g,mainMeanCol,'INDEX('+mr('C')+',MATCH('+criterionCol+g.first+','+mr('M')+',0))',c.avg);
  }
  const tables=[[summary,12],[detail,10],[matrix,9+repeats],[trace,9]];
  for(const [ws,visible] of tables){
   ws.autoFilter={from:{row:1,column:1},to:{row:ws.rowCount,column:visible}};
   for(let c=visible+1;c<=ws.columnCount;c++)ws.getColumn(c).hidden=true;
  }
  // Keep the requested header-first table, with the total below the filter.
  // Calculated total excludes unrated criteria, as in the original workbook.
  summary.addRow([]);
  const totalRow=summary.rowCount+1;
  append(summary,[t('نتیجه نهایی از ۱۰۰','Total / 100','总分 / 100'),null,null,null,null,null,null,
   fx('IF('+ratedTotal+'>0,'+mainSum('H')+',"")',final),null,model.final,fx(difference('H'+totalRow,'J'+totalRow),delta(final,model.final))],
   {formats:{8:scoreFormat,10:scoreFormat,11:'0.000000'},focus:[1,8,10,11],left:[1],tall:36});
  // Box each contiguous criterion without changing row positions, workbook
  // formulas, merged averages, or editable scores. Subcriterion rules remain
  // lighter so the hierarchy is visible even when there are many repeats.
  const grid={style:'thin',color:color('D6DFE5')};
  const separator={style:'thin',color:color('8FA1AE')};
  const outline={style:'medium',color:color('526775')};
  const qByKey=new Map(questions.map(q=>[q.key,q]));
  function boxGroups(ws,visible,end,keys,merged){
   if(end<2)return;
   const labels=new Map();
   for(let r=2;r<=end;r++)labels.set(r,keys(ws.getRow(r)));
   const edge=(r,side)=>{
    const current=labels.get(r),neighbor=labels.get(r+(side==='top'?-1:1));
    if(!neighbor||current[0]!==neighbor[0])return outline;
    return current[1]!==neighbor[1]?separator:grid;
   };
   for(let r=2;r<=end;r++)for(let col=1;col<=visible;col++){
    const cell=ws.getCell(r,col),span=merged?.(r,col);
    const border={left:col===1?outline:grid,right:col===visible?outline:grid};
    if(!span||span.first===span.last){border.top=edge(r,'top');border.bottom=edge(r,'bottom');}
    else{
     if(r===span.first){border.top=edge(span.first,'top');border.bottom=edge(span.last,'bottom');}
     if(r===span.last)border.bottom=edge(span.last,'bottom');
    }
    // ExcelJS shares styles across merged cells. Clone the style before
    // assigning the border so interior cells cannot override the perimeter.
    cell.style={...cell.style,border};
   }
  }
  boxGroups(summary,12,1+criteria.length,r=>[r.getCell(13).value,null]);
  boxGroups(detail,10,detail.rowCount,r=>[r.getCell(12).value,r.getCell(11).value]);
  boxGroups(matrix,9+repeats,matrix.rowCount,r=>[r.getCell(13+repeats).value,r.getCell(10+repeats).value??r.getCell(2).value],(r,c)=>{
   const q=questions[r-2];
   return c===subMeanCol?groupRange.get(q.subId):c===mainMeanCol?criterionRange.get(q.criterion.id):null;
  });
  boxGroups(trace,9,trace.rowCount,r=>{
   const q=qByKey.get(r.getCell(14).value);
   return [q?.criterion.id??'',q?.subId??q?.sub];
  });
  // A distinct outline for the final result, below the filter range.
  // Keep the blank row above it separate from the criterion blocks.
  for(let c=1;c<=12;c++){
   const cell=summary.getCell(totalRow,c);
   cell.font=cell.font||font(true);cell.border={top:outline,bottom:outline,left:c===1?outline:grid,right:c===12?outline:grid};
  }
  for(const ref of ['K'+totalRow,...(criteria.length?['K2:K'+mainEnd]:[])]){
   const cell=ref.split(':')[0];
   summary.addConditionalFormatting({ref,rules:[{type:'expression',formulae:['AND(COUNT('+cell+')=1,ABS('+cell+')>0.0000001)'],
    style:{fill:fill('FFD8D0'),font:{bold:true,color:color('9B2420')}}}]});
  }
  // Use the dashboard's two distributions for the saved numbers. The Excel
  // formulas link the occurrence and subcriterion sheets independently so
  // editing a score also recomputes both distributions offline.
  function findings(){
   const scores=window.BAMCO_REPORT.pointDistribution(model,'scores');
   const means=window.BAMCO_REPORT.pointDistribution(model,'subcriteria');
   const bands=[
    ['strength',t('نقاط قوت','Strengths','优势'),t('۸ تا ۱۰','8 to 10','8 至 10'),'>=8','<=10','176245','E1F4EB'],
    ['review',t('نیازمند بهبود','Needs improvement','需要改进'),t('۴ تا کمتر از ۸','4 to below 8','4 至不足 8'),'>=4','<8','855812','FFF3D9'],
    ['weakness',t('نقاط ضعف','Weaknesses','弱项'),t('۱ تا کمتر از ۴','1 to below 4','1 至不足 4'),'>=1','<4','9E344B','FCE8EE']
   ];
   const ws=sheet(4,[t('دسته‌بندی','Classification','分类'),t('بازه نمره','Score range','得分范围'),
    t('تعداد نمرات','Scores','评分次数'),t('سهم از نمرات','Share of scores','评分占比'),
    t('تعداد زیرشاخص‌ها','Subcriteria','子指标数'),t('سهم از زیرشاخص‌ها','Share of subcriteria','子指标占比')],
    [35,45,19,21,21,24,14,15],1,7);
   const key=(id,name)=>id+'|'+canonical(name);
   const data=new Map();
   for(const q of questions){
    if(!q.criterion.id)continue;
    const name=canonical(q.test.sub),k=key(q.criterion.id,name);
    if(!data.has(k))data.set(k,{id:pointId(q),row:q.criterion,name,counts:{},avg:null});
   }
   for(const dist of [scores,means])for(const group of dist.groups)for(const row of group.rows)for(const item of row.items){
    const record=data.get(key(row.id,item.name));
    if(!record)continue;
    if(dist===scores)record.counts[group.key]=item.count;
    else record.avg=item.average;
   }
   const end=Math.max(8,7+data.size),span=col=>'$'+col+'$8:$'+col+'$'+end;
   const test=(range,lo,hi)=>range+',"'+lo+'",'+range+',"'+hi+'"';
   const pct=(col,r,n,total)=>fx('IF('+col+'$5>0,'+col+r+'/'+col+'$5,0)',total?n/total:0);
   const formats={4:'0.0%',6:'0.0%'};
   bands.forEach(([id,label,interval,lo,hi,ink,bg],i)=>{
    const r=i+2,n=scores.groups.find(g=>g.key===id).count,m=means.groups.find(g=>g.key===id).count;
    const row=append(ws,[label,interval,fx('SUM('+span('CDE'[i])+')',n),pct('C',r,n,scores.total),
     fx('COUNTIFS('+test(span('F'),lo,hi)+')',m),pct('E',r,m,means.total)],{formats,tall:34});
    row.eachCell(c=>{c.font=font(true,ink);c.fill=fill(bg)});
   });
   append(ws,[t('مجموع','Total','合计'),null,fx('SUM(C2:C4)',scores.total),
    fx('SUM(D2:D4)',scores.total?1:0),fx('SUM(E2:E4)',means.total),fx('SUM(F2:F4)',means.total?1:0)],
    {formats,focus:[1,2,3,4,5,6],tall:32});
   ws.addRow([]).height=9;
   const head=append(ws,[criterion,sub,...bands.map(b=>b[1]),t('میانگین زیرشاخص','Subcriterion mean','子指标均值'),subId,criterionId],{tall:43});
   head.eachCell((c,i)=>{c.fill=fill(bands[i-3]?.[5]||palette[4]);c.font=font(true,'FFFFFF')});
   const tr=col=>range(trace,col,trace.rowCount-1);
   for(const item of data.values()){
    const r=ws.rowCount+1,active='SUMIF('+mr('M')+',H'+r+','+mr('D')+')>0';
    const counts=bands.map(([id,,,lo,hi])=>fx('IF('+active+',COUNTIFS('+tr('P')+',G'+r+','+test(tr('E'),lo,hi)+'),0)',item.counts[id]||0));
    const ref='INDEX('+sr('E')+',MATCH(G'+r+','+sr('K')+',0))';
    const grouped=item.id>0?fx('IF(AND('+active+',ISNUMBER('+ref+')),'+ref+',"")',item.avg):null;
    const row=append(ws,[tx(item.row.name),item.name?tx(item.name):t('بدون زیرشاخص','Unassigned','无子指标'),...counts,grouped,item.id,item.row.id],
     {left:[1,2],formats:{6:scoreFormat},tall:34});
    bands.forEach(([,,,lo,hi,ink,bg],i)=>{
     const cell=row.getCell(i+3);
     cell.font=font(true,ink);cell.fill=fill(bg);cell.numFmt='0;-0;"–"';
    });
   }
   if(data.size){
    ws.autoFilter={from:{row:7,column:1},to:{row:ws.rowCount,column:6}};
    ws.addConditionalFormatting({ref:'F8:F'+end,rules:bands.map(([,,,lo,hi,ink,bg])=>({
     type:'expression',formulae:['AND(ISNUMBER(F8),F8'+lo+',F8'+hi+')'],style:{fill:fill(bg),font:{bold:true,color:color(ink)}}
    }))});
   }
   ws.getColumn(7).hidden=ws.getColumn(8).hidden=true;
  }
  if(window.BAMCO_REPORT?.pointDistribution)findings();
  return window.BAMCO_EXCEL_FONTS.apply(book,language);
 }
 window.BAMCO_DASHBOARD_EXPORT={build};
})();
