// Build directly from the displayed review and its saved citations. Never fetch
// today's observations or interpret a comment, URL or model response as a formula.
(() => {
 'use strict';
 const color=hex=>({argb:'FF'+hex});
 const fill=hex=>({type:'pattern',pattern:'solid',fgColor:color(hex)});
 const tones={
  aligned:['DDF3E9','155F45'],partial:['FFF0D7','93530D'],
  conflict:['FCE4E6','9C283C'],insufficient:['E4EEFC','315781']
 };
 const plain=s=>String(s??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'');
 // Excel limits row height to 409 pt. Continue unusually long notes in
 // subsequent rows, keeping the score and other numeric values on one row.
 function chunks(value,width){
  if(value==null||Number.isFinite(value))return [{value,lines:1}];
  const text=plain(value),parts=[];
  let piece='',lines=1,used=0;
  for(const char of text){
   const units=/[\u3000-\u9fff]/u.test(char)?2:1;
   if(char==='\n'||used+units>width){lines++;used=0}
   if(lines>16){parts.push({value:piece,lines:16});piece='';lines=1}
   piece+=char;
   if(char!=='\n')used+=units;
  }
  parts.push({value:piece,lines});
  return parts;
 }
 function build(ExcelJS,data){
  const {language,report}=data,fa=language==='fa',zh=language==='zh';
  const l=(f,e,z)=>fa?f:zh?z:e;
  const checked=x=>fa?x:window.BAMCO_COMMENTS?.reviewed?.(x,language)??x;
  const display=data.kind==='alignment'?window.BAMCO_ALIGNMENT_EVIDENCE.displayText(language,data.tests,data.tx):checked;
  const book=new ExcelJS.Workbook();
  book.creator='BAMCO';
  const font=(ink,bold=false,size=fa?13:11)=>({
   name:l('B Nazanin','Times New Roman','Microsoft YaHei'),size,bold,color:color(ink)
  });
  const number=l('ردیف','No.','序号');
  const caseInfo=[data.title,data.section,data.at].filter(Boolean).map(plain).join('   ·   ');
  const verdict={
   conflict:l('مغایر','Contradicted','不一致'),partial:l('تا حدی منطبق','Partly aligned','部分一致'),
   insufficient:l('شواهد ناکافی','Insufficient evidence','证据不足'),aligned:l('منطبق','Aligned','一致')
  };
  const notices=[data.stale,data.notice,data.provisional&&l('ارزیابی هنوز کامل نشده است.','Assessment in progress.','评估尚未完成。')].filter(Boolean);
  function sheet(name,accent,headers,widths,summary=''){
   const ws=book.addWorksheet(name,{
    properties:{tabColor:color(accent)},
    pageSetup:{orientation:'landscape',paperSize:8,fitToPage:true,fitToWidth:1,fitToHeight:0}
   });
   ws.columns=widths.map(width=>({width}));
   function banner(value,bg,ink,size,height){
    const row=ws.addRow([plain(display(value))]);
    ws.mergeCells(row.number,1,row.number,widths.length);
    const cell=row.getCell(1);
    row.height=height;
    cell.fill=fill(bg);cell.font=font(ink,true,size);
    cell.alignment={vertical:'middle',horizontal:'center',wrapText:true,readingOrder:fa?'rtl':'ltr'};
   }
   banner(name,accent,'FFFFFF',fa?18:15,37);
   banner(caseInfo,'E6F3F0','164A45',fa?14:12,31);
   if(data.author||data.opinionAt)banner([l('نظر ارزیاب','Evaluator opinion','评估员意见'),checked(data.author),data.opinionAt].filter(Boolean).join('   ·   '),'F2F1FA','554779',fa?13:11,28);
   if(summary)banner(summary,'F2F7FC','2F506D',fa?14:12,32);
   if(notices.length)banner(notices.join('   ·   '),'FFF3DA','85500B',fa?13:11,notices.length>1?55:33);
   const head=ws.addRow(headers);
   head.height=40;
   head.eachCell(cell=>{
    cell.fill=fill(accent);cell.font=font('FFFFFF',true);
    cell.alignment={vertical:'middle',horizontal:'center',wrapText:true};
   });
   ws.views=[{state:'frozen',ySplit:head.number,showGridLines:false,rightToLeft:fa,zoomScale:85}];
   ws.pageSetup.printTitlesRow='1:'+head.number;
   let index=0;
   return (values,{tonesByColumn={},percent=0}={})=>{
    const pieces=values.map((v,i)=>chunks(typeof v==='string'?display(v):v,Math.floor(widths[i]*.78)));
    const n=Math.max(...pieces.map(p=>p.length)),stripe=index++%2?'F2F7F9':'FFFFFF';
    for(let k=0;k<n;k++){
     const row=ws.addRow(pieces.map(p=>p[k]?.value??null));
     row.height=Math.max(32,Math.max(...pieces.map(p=>p[k]?.lines||1))*(fa?22:18)+10);
     for(let col=1;col<=widths.length;col++){
      const cell=row.getCell(col),numeric=typeof cell.value==='number',tone=tones[tonesByColumn[col]];
      const rtl=fa&&!numeric&&(!/[A-Za-z]/.test(cell.text)||/[\u0600-\u06ff]/.test(cell.text));
      cell.font=font(tone?.[1]||'203D4B',!!tone||col===1);
      cell.fill=fill(tone?.[0]||stripe);
      cell.alignment={horizontal:numeric||tone||widths[col-1]<=16?'center':rtl?'right':'left',
       vertical:'middle',readingOrder:rtl?'rtl':'ltr',wrapText:!numeric};
      cell.border={bottom:{style:'thin',color:color('DCE7E9')}};
      // Preserve numeric values for sorting, calculations and charts.
      if(numeric&&fa&&data.kind==='alignment'){
       cell.numFmt='[$-3020429]'+(percent===col?'0.00%':Number.isInteger(cell.value)?'0':'0.0#########');
      }else if(percent===col&&numeric)cell.numFmt='0.00%';
     }
    }
   };
  }
  if(data.kind==='technical'){
   const add=sheet(l('تحلیل هوش مصنوعی','AI technical review','人工智能分析'),'504379',[
    number,l('فرصت اصلی بهبود','Improvement opportunity','主要改进机会'),l('ارتباط شواهد','Linked evidence','证据关联'),
    l('علت‌های محتمل','Possible causes','可能原因'),l('آزمون تشخیصی پیشنهادی','Suggested diagnostic test','建议诊断试验'),
    l('اقدام اصلاحی مشروط به تأیید علت','Conditional corrective action','条件性整改措施'),
    l('استانداردهای مرتبط','Related standards','相关标准'),l('منابع استانداردها','Standards sources','标准来源')
   ],[9,28,47,32,36,36,40,44]);
   report.suggestions.forEach((s,i)=>add([
    i+1,s.improvementOpportunity,s.linkedResultsReasoning,s.probableCauses.map(c=>'• '+checked(c)).join('\n'),
    s.diagnosticTest,s.correctiveActionIfConfirmed,s.relatedStandards||l('نیازمند تطبیق با متن رسمی استاندارد','Requires verification against the official standard','需与官方标准核实'),
    (s.standardSources||[]).map(a=>[checked(a.title),a.url].filter(Boolean).join('\n')).join('\n\n')
   ]));
   return window.BAMCO_EXCEL_FONTS.apply(book,language);
  }
  const {claims,omissions}=report;
  const counts=Object.entries(verdict).map(([v,label])=>label+'  '+claims.filter(c=>c.verdict===v).length.toLocaleString(fa?'fa-IR':'en'));
  const add=sheet(l('نتیجه تطبیق','Review results','核对结果'),'504379',[
   number,l('گزاره ارزیاب','Evaluator statement','评估员陈述'),l('وضعیت تطبیق','Verdict','核对结论'),
   l('دلیل نتیجه','Reason','理由'),l('تعداد شواهد موافق','Supporting citations','支持证据数'),
   l('تعداد شواهد مخالف','Contrary citations','相反证据数'),l('پرسش از ارزیاب','Ask the evaluator','向评估员提问')
  ],[9,42,22,58,16,16,41],counts.join('      ·      '));
  claims.forEach((c,i)=>add([i+1,c.quote,verdict[c.verdict],c.reason,c.supports.length,c.opposes.length,
   report.coverageVersion===2&&c.verdict==='insufficient'?'':c.question],{tonesByColumn:{3:c.verdict}}));

  const byId=new Map();
  for(const test of data.tests)for(const [id,obs] of test.citations)byId.set(id,{test,obs});
  const sections={
   drive:l('قابلیت رانندگی','Driveability','驾驶性能'),durability:l('آزمون دوام','Durability','耐久试验'),
   comprehensive:l('ارزیابی جامع','Comprehensive assessment','综合评估'),supplementary:l('بررسی استاتیک','Static inspection','静态检查')
  };
  const tx=x=>x&&data.tx?data.tx(x):x;
  function evidence(omitted){
   const name=omitted?l('ضعف‌های ذکرنشده','Unmentioned weaknesses','未提及的弱项'):l('شواهد آزمون‌ها','Test evidence','测试证据');
   const write=sheet(name,omitted?'86502D':'176459',[
    omitted?number:l('شماره گزاره','Claim no.','陈述编号'),omitted?l('شرح ضعف','Weakness','弱项说明'):l('نوع شاهد','Evidence','证据类别'),
    l('بخش ارزیابی','Section','模块'),l('شاخص','Criterion','指标'),l('زیرشاخص','Subcriterion','子指标'),
    l('آزمون','Test','试验'),l('روز','Day','天'),l('فاز','Phase','阶段'),l('نقطه کنترل','Checkpoint','检查点'),
    l('نوع جاده','Road type','道路类型'),l('نمره از ۱۰','Score / 10','评分（满分10分）'),l('یادداشت آزمون','Test note','测试备注')
   ],[12,omitted?42:16,21,23,26,38,9,9,14,20,13,43],
   omitted?l('ذکر نشدن یک ضعف به‌تنهایی مغایرت محسوب نمی‌شود.','Omissions do not count as contradictions.','未提及的弱项不计入冲突。'):'');
   return (i,ids,side,reason)=>{
    for(const id of ids){
     const {test,obs}=byId.get(id);
     const type=side==='aligned'?l('موافق','Supporting','支持'):l('مخالف','Contrary','相反');
     const score=obs.score,band=score==null?'':score<4?'conflict':score<8?'partial':'aligned';
     write([i+1,omitted?reason:type,data.t?.(test.section)||sections[test.section]||data.section,
      tx(test.criterion),tx(test.subcriterion),tx(test.title),obs.day,obs.phase,
      obs.checkpoint==null?null:obs.checkpoint/100,tx(obs.road),score,obs.note],
      {tonesByColumn:{2:side,11:band},percent:9});
    }
   };
  }
  if(byId.size&&claims.some(c=>c.supports.length||c.opposes.length)){
   const evidenceRow=evidence(false);
   claims.forEach((c,i)=>{evidenceRow(i,c.supports,'aligned');evidenceRow(i,c.opposes,'conflict')});
  }
  if(omissions.length){
   const omittedRow=evidence(true);
   omissions.forEach((o,i)=>omittedRow(i,o.refs,'',o.reason));
  }
  if(report.proposals?.length){
   const write=sheet(l('سؤال‌های پیشنهادی','Suggested questions','建议问题'),'527D6B',[
    number,l('شماره گزاره','Claim no.','陈述编号'),l('گزاره ارزیاب','Evaluator statement','评估员陈述'),
    l('نوع پیشنهاد','Source','来源'),l('شاخص','Criterion','指标'),l('زیرشاخص','Subcriterion','子指标'),l('سؤال پیشنهادی','Suggested question','建议问题'),
    l('روزهای سازگار','Matching days','匹配日期'),l('روش آزمون','Test procedure','测试方法'),l('روش سنجش','Measurement','测量方法'),
    l('نوع جاده','Road type','道路类型'),l('حالت بار','Load','载荷'),l('رده','Class','车辆类别'),l('نوع بدنه','Body','车身'),
    l('قوای محرکه','Powertrain','动力系统'),l('گیربکس','Transmission','变速箱'),l('سیستم محرک','Drive system','驱动系统'),
    l('تناوب اجرا در دوام','Durability frequency','耐久性测试频率')
   ],[9,14,42,18,25,30,44,35,55,48,25,25,15,32,28,21,21,50]);
   const bank=window.BAMCO_QUESTION_BANK;
   const join=items=>(items||[]).join(fa?'، ':zh?'、':', ');
   report.proposals.forEach((p,i)=>{
    const indices=p.claimIndexes||[];
    const quotes=indices.length?indices.map(n=>claims[n]?.quote).filter(Boolean):p.quotes||[p.quote];
    const draft=p.newQuestion;
    const vehicle=draft?.vehicle;
    const roads=[...(draft?.routeIds||p.roadIds||[])];
    if(draft?.stationary||p.stationary)roads.push('stationary');
    write([i+1,join(indices.map(i=>i+1)),quotes.map(checked).join('\n'),draft?l('سؤال جدید','New question','新问题'):l('بانک سؤالات','Question bank','题库'),
     tx(p.criterion||draft?.cat),tx(p.subcriterion||draft?.sub),tx(p.title||draft?.name),join((p.options||[]).map(o=>o.day).filter(Number.isInteger)),
     tx(draft?.profile||p.profile||''),tx(draft?.measure||p.method||''),
     join(roads.map(r=>bank?.routeNames?.[r]?.[fa?0:language==='zh'?2:1]||r)),join(draft?.loadConditions?.map(tx)),
     ...['cls','body','power','gear','drive'].map(k=>join(vehicle?.[k]?.map(v=>zh?(bank?.captions?.[v]?.[2]||tx(v)):v))),
     draft?bank?.frequency({...draft,alignmentOnly:true},report.phaseCount,language)||'':'']);
   });
  }
  return window.BAMCO_EXCEL_FONTS.apply(book,language);
 }
 window.BAMCO_REVIEW_WORKBOOK={build};
})();
