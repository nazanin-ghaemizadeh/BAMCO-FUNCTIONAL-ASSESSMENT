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
  return {criteria,subs,questions,final,repeats:Math.max(1,...questions.map(q=>q.slots.length))};
 }

 function build(Excel,model,{title='',language='fa'}={}){
  const fa=language==='fa',zh=language==='zh',li=fa?0:zh?2:1;
  const t=(...values)=>values[li],label=key=>window.BAMCO_DASHBOARD_TEXT?.[key]?.[li]||key;
  const tx=value=>fa?canonical(value).replace(/[ةۀ]/g,'ه'):window.BAMCO_I18N?.text(value)||value;
  const {criteria,subs,questions,final,repeats}=prepare(model);
  const book=new Excel.Workbook();
  book.creator='BAMCO';book.calcProperties.fullCalcOnLoad=true;
  const names=t(['خلاصه','زیرشاخص‌ها','سوالات','تکرارها'],['Summary','Subcriteria','Questions','Occurrences'],['汇总','子指标','问题','评分明细']);
  const mode=label(model.filter?.mode||'all');
  const policy=model.weighting?.mode;
  const policyTitle=policy==='equal'?t('وزن برابر','Equal weights','等权'):
   policy==='expert'?t('وزن فردی','Individual weights','个人权重'):
   policy?t('وزن گروهی','Group weights','群体权重'):t('میانگین سوالات','Equal weight per question','各问题等权');
  const palette=['17574F','305F88','584F85','426776'];
  const font=(bold=false,ink='173E45',size=fa?13:11,latin=false)=>({
   name:latin?'Times New Roman':t('B Nazanin','Times New Roman','Microsoft YaHei'),bold,size,color:color(ink)});
  function sheet(i,headers,widths,caption,freeze=2){
   const ws=book.addWorksheet(names[i],{
    properties:{tabColor:color(palette[i])},
    views:[{state:'frozen',rightToLeft:fa,xSplit:freeze,ySplit:5,showGridLines:false,zoomScale:85}],
    pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:i===2?2:1,fitToHeight:0,printTitlesRow:'1:5'}
   });
   ws.columns=widths.map(width=>({width}));
   function banner(row,text,bg,ink,height,size){
    ws.mergeCells(row,1,row,Math.min(7,widths.length));
    const cell=ws.getCell(row,1);
    cell.value=text;cell.fill=fill(bg);cell.font=font(true,ink,size);
    cell.alignment={horizontal:fa?'right':'left',vertical:'middle',indent:1,wrapText:true};
    ws.getRow(row).height=height;
   }
   banner(1,[title,mode,names[i]].filter(Boolean).join('   ·   '),palette[i],'FFFFFF',36,fa?16:14);
   banner(2,caption,'EDF4F7','26485D',36,fa?13:11);
   if(i)banner(3,policyTitle+'   ·   '+t('مقیاس نمره از ۱ تا ۱۰','Score scale 1–10','评分范围 1–10'),'F4F7FA','365361',24,fa?12:10);
   ws.getRow(4).height=6;
   const head=ws.getRow(5);head.values=headers;head.height=46;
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
    cell.font=font(selected,input?'1D5594':selected?'155D4A':'244554',fa&&!latin?13:11,latin);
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
  const code=t('شناسه سوال','Question ID','问题编号'),question=t('سوال','Question','问题');
  const moduleName=t('بخش','Section','模块'),score=t('نمره','Score','得分');
  const raw=t('وزن اولیه','Raw weight','原始权重'),ratedWeight=t('وزن دارای نمره','Rated weight','已评分权重');
  const share=t('وزن موثر','Effective weight','有效权重'),avg=t('میانگین از ۱۰','Mean / 10','平均分 / 10');
  const diff=t('اختلاف','Difference','差值'),criterionId=t('کد شاخص','Criterion ID','指标编号'),subId=t('کد گروه','Group ID','分组编号');
  const summary=sheet(0,[criterionId,criterion,t('زیرشاخص نمره‌دار','Rated subcriteria','已评分子指标数'),avg,raw,
   t('وزن نسبی','Policy share','相对权重'),ratedWeight,share,t('سهم از ۱۰۰','Points / 100','贡献分 / 100'),
   t('مقدار نمودار','Chart value','图表值'),t('میانگین داشبورد','Dashboard mean','仪表板均值'),diff,t('وزن جایگزین زیرشاخص','Fallback subweights','替代子权重')],
   [19,38,19,18,18,18,18,18,18,18,18,16,20],
   policyTitle+'   ·   '+t('امتیاز نهایی از جمع سهم شاخص‌های نمره‌دار به دست می‌آید. وزن موثر فقط میان آن‌ها تقسیم می‌شود.','Final points sum the contributions of rated criteria. Only rated criteria share the effective weight.','总分为已评分指标贡献分之和，有效权重仅在这些指标间分配。'));
  const detail=sheet(1,[subId,criterionId,criterion,sub,t('کل سوالات','Questions','问题数'),t('سوال نمره‌دار','Rated questions','已评分问题数'),avg,raw,ratedWeight,share,
   t('سهم از ۱۰','Points / 10','贡献分 / 10'),t('دارای نمره','Rated','已评分')],
   [14,15,34,43,15,17,17,18,18,18,17,14],
   t('میانگین هر زیرشاخص از میانگین سوالات نمره‌دار آن محاسبه می‌شود. مجموع سهم‌ها نمره شاخص را می‌سازد.','Each subcriterion averages its rated question means. Its contribution is added to the criterion score.','子指标得分为已评分问题均值的平均值。各贡献分相加得到指标分。'));
  const matrix=sheet(2,[code,question,criterion,sub,moduleName,t('تکرار برنامه','Planned','计划次数'),t('تعداد نمره','Scores','评分次数'),
   ...Array.from({length:repeats},(_,i)=>score+' '+(i+1)),avg,subId,t('دارای نمره','Rated','已评分'),t('ردیف مرجع','Row ID','行号')],
   [21,47,30,34,22,14,14,...Array(repeats).fill(12),18,14,14,14],
   t('خانه‌های آبی نمره هر تکرار را نشان می‌دهند. نمره خالی در میانگین نمی‌آید. بخش و روز هر نمره در برگه تکرارها آمده است.','Blue cells hold individual scores. Blanks are ignored. See Occurrences for the section and day of each score.','蓝色单元格为各次评分。空白不计入均值。模块与日期见评分明细。'));
  const trace=sheet(3,[code,t('شماره تکرار','Repeat','次数'),score,moduleName,t('روز','Day','天'),t('فاز','Phase','阶段'),t('نوع مسیر','Road type','道路类型'),
   t('ربع پیمایش','Quarter','里程阶段'),t('تاریخ','Date','日期'),t('وضعیت هنگام خروجی','Status at export','导出时状态'),t('کلید ثبت','Record key','记录编号'),t('ردیف مرجع','Row ID','行号')],
   [21,15,14,23,12,12,25,14,16,30,52,14],
   t('شماره تکرار، شماره ستون نمره در برگه سوالات است. نمره قدیمی جایگزین‌شده در محاسبه اثر ندارد.','Repeat numbers match the score columns in Questions. Superseded daily records do not affect the mean.','次数对应问题表的得分列。被替代的每日评分不参与计算。'));
  // Numeric group keys avoid collisions for repeated subcriterion names and
  // Excel wildcard characters. References remain valid when tables are sorted.
  const range=(ws,col,count)=>"'"+ws.name+"'!$"+col+'$6:$'+col+'$'+Math.max(6,5+count);
  const qr=col=>range(matrix,col,questions.length),sr=col=>range(detail,col,subs.length);
  const letter=n=>matrix.getColumn(n).letter;
  const lastScore=letter(7+repeats),meanCol=letter(8+repeats),subCol=letter(9+repeats);
  const ratedCol=letter(10+repeats),keyCol=letter(11+repeats);
  function traceRow(q,slot,index){
   const {tab,key,entry}=slot,r=trace.rowCount+1,part=key.split(':')[1];
   const check=key.match(/@([a-z]+)-([1-4])$/),old=index==null;
   const day=entry?.day||(/^\d+$/.test(part)?Number(part):null);
   const phase=entry?.phase||(/^phase-\d+$/.test(part)?Number(part.slice(6)):null);
   const road=entry?.routeId||check?.[1],quarter=entry?.quarter||(check?Number(check[2]):null);
   const status=old?t('جایگزین شده','Superseded','已替代'):!entry?t('بدون نمره','Unrated','未评分'):
    entry.legacy?t('نمره روزانه پیشین','Prior daily score','原每日评分'):t('ثبت شده','Recorded','已记录');
   // Reference the row's stable ID, not its current position in the matrix.
   const ref='INDEX('+qr(letter(8+index))+',MATCH(L'+r+','+qr(keyCol)+',0))';
   const value=old?entry.score:fx('IF(ISBLANK('+ref+'),"",'+ref+')',entry?.score);
   append(trace,[q.test.id,old?null:index+1,value,label(tab),day,phase,road?label(road):null,quarter,
    entry?.date||null,status,entry?.recordKey||key,q.key],{focus:[3],left:[11]});
  }
  for(const q of questions){
   const r=matrix.rowCount+1,span='H'+r+':'+lastScore+r;
   const values=Array.from({length:repeats},(_,i)=>q.slots[i]?.entry?.score??null);
   const inputs=q.slots.map((_,i)=>8+i);
   const category=q.criterion.id?tx(q.criterion.name):t('بدون وزن','Unweighted','未加权');
   append(matrix,[q.test.id,tx(q.test.name),category,tx(q.test.sub)||q.test.id,[...q.tabs].map(label).join(' / '),
    q.planned,fx('COUNT('+span+')',q.count),...values,fx('IF(G'+r+'>0,AVERAGE('+span+'),"")',q.avg),
    q.subId??null,fx('COUNT('+meanCol+r+')',q.count?1:0),q.key],
    {formats:{[repeats+8]:scoreFormat},focus:[repeats+8],inputs,left:[2,3,4,5],tall:40});
   if(q.slots.length)matrix.dataValidations.add('H'+r+':'+letter(7+q.slots.length)+r,{
    type:'decimal',operator:'between',formulae:[1,10],allowBlank:true,showErrorMessage:true,errorStyle:'stop',
    error:t('نمره باید بین ۱ و ۱۰ باشد.','Enter a score between 1 and 10.','请输入 1 至 10 之间的分数。')
   });
   q.slots.forEach((s,i)=>traceRow(q,s,i));
   for(const entry of q.old)traceRow(q,{tab:entry.tab,key:entry.key,entry},null);
  }
  for(const s of subs){
   const r=detail.rowCount+1;
   const memberSum=column=>'SUMIF('+qr(subCol)+',A'+r+','+qr(column)+')';
   const within='SUMIF('+sr('B')+',B'+r+','+sr('I')+')';
   append(detail,[s.id,s.row.id,tx(s.row.name),tx(s.name),fx('COUNTIF('+qr(subCol)+',A'+r+')',s.questions.length),
    fx(memberSum(ratedCol),s.count),fx('IF(F'+r+'>0,'+memberSum(meanCol)+'/F'+r+',"")',s.avg),
    model.weighting?s.raw:fx('F'+r,s.raw),fx('IF(F'+r+'>0,H'+r+',0)',s.count?s.raw:0),
    fx('IF('+within+'>0,I'+r+'/'+within+',0)',s.share),
    fx('IF(F'+r+'>0,G'+r+'*J'+r+',"")',s.avg==null?null:s.avg*s.share),fx('COUNT(G'+r+')',s.count?1:0)],
    {formats:{7:scoreFormat,8:weightFormat,9:weightFormat,10:percentFormat,11:scoreFormat},left:[3,4],focus:[7,10,11],inputs:model.weighting?[8]:[],tall:36});
  }
  const mainEnd=Math.max(6,5+criteria.length),mainSum=col=>'SUM($'+col+'$6:$'+col+'$'+mainEnd+')';
  const base=mainSum('E'),rated=mainSum('G'),max='MAX($E$6:$E$'+mainEnd+')';
  const delta=(a,b)=>a==null||b==null?null:Math.round((a-b)*1e10)/1e10;
  const difference=(a,b)=>'IF(COUNT('+a+','+b+')=2,ROUND('+a+'-'+b+',10),"")';
  for(const c of criteria){
   const r=summary.rowCount+1,row=c.row;
   const memberSum=column=>'SUMIF('+sr('B')+',A'+r+','+sr(column)+')';
   append(summary,[row.id,tx(row.name),fx(memberSum('L'),c.subs.filter(s=>s.count).length),
    fx('IF('+memberSum('I')+'>0,'+memberSum('K')+',"")',c.avg),row.rawWeight,
    fx('IF('+base+'>0,E'+r+'/'+base+',0)',row.weight),
    fx('IF(COUNT(D'+r+'),E'+r+',0)',c.avg==null?0:row.rawWeight),
    fx('IF('+rated+'>0,G'+r+'/'+rated+',0)',c.share),
    fx('IF(COUNT(D'+r+'),D'+r+'*10*H'+r+',"")',c.contribution),
    fx('IF(COUNT(D'+r+'),IF('+max+'>0,D'+r+'*10*E'+r+'/'+max+',0),"")',row.visual),
    row.avg,fx(difference('D'+r,'K'+r),delta(c.avg,row.avg)),row.weightFallback?t('بله','Yes','是'):t('خیر','No','否')],
    {formats:{4:scoreFormat,5:weightFormat,6:percentFormat,7:weightFormat,8:percentFormat,9:scoreFormat,10:scoreFormat,11:scoreFormat,12:'0.000000'},focus:[4,8,9],inputs:[5],left:[2],tall:36});
  }
  const controls=summary.getRow(3);
  controls.values=[t('نتیجه از ۱۰۰','Total / 100','总分 / 100'),fx('IF('+rated+'>0,'+mainSum('I')+',"")',final),
   t('داشبورد','Dashboard','仪表板'),model.final,diff,fx(difference('B3','D3'),delta(final,model.final))];
  controls.height=34;
  for(let n=1;n<=6;n++){
   const cell=controls.getCell(n);
   cell.font=font(true,n===6?'9A4914':'104E49',fa?14:12);
   cell.fill=fill(n>=5?'FFF2DF':'DAF2E9');cell.alignment={horizontal:'center',vertical:'middle'};
   if(n%2===0)cell.numFmt=n===6?'0.000000':scoreFormat;
  }
  for(const ws of book.worksheets){
   ws.autoFilter={from:{row:5,column:1},to:{row:ws.rowCount,column:ws.columnCount}};
  }
  // The dashboard values are fixed references. Recalculate the other cells
  // on open, and visually flag any discrepancy when input scores are edited.
  for(const ref of ['F3',...(criteria.length?['L6:L'+mainEnd]:[])]){
   const cell=ref.split(':')[0];
   summary.addConditionalFormatting({ref,rules:[{type:'expression',formulae:['AND(COUNT('+cell+')=1,ABS('+cell+')>0.0000001)'],
    style:{fill:fill('FFD8D0'),font:{bold:true,color:color('9B2420')}}}]});
  }
  return book;
 }
 window.BAMCO_DASHBOARD_EXPORT={build};
})();
