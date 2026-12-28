const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const ExcelJS = require('exceljs');

(async()=>{
  const w = new JSDOM('<main/>',{runScripts:'outside-only',url:'https://example.test/'}).window;
  Object.assign(w,{structuredClone,TextEncoder,TextDecoder});
  w.eval(fs.readFileSync('vendor/exceljs.min.js','utf8'));
  for(const name of ['persian-text','excel-fonts','weighting-policy','weighting-catalog','durability-planner','data','workbook-metadata',
    'review-contract','report-model','dashboard-export']) w.eval(fs.readFileSync(name+'.js','utf8'));
  const draftBook=new ExcelJS.Workbook(),testSheet=draftBook.addWorksheet('Test');
  testSheet.addRow(['نمونه\u0654 فارسی','برگه\u0654 ABS','اعاده\u0654 نظر']);
  testSheet.getCell('C1').note='نمره\u0654 آزمون';
  const mixedText='A5（车速） آزمون ۱۲۳';
  testSheet.getCell('D1').value=mixedText;
  testSheet.getCell('D1').font={bold:true,scheme:'minor'};
  testSheet.getCell('D1').note=mixedText;
  w.BAMCO_EXCEL_FONTS.apply(draftBook,'fa');
  assert.equal(testSheet.getCell('A1').value,'نمونه فارسی');
  assert.equal(testSheet.getCell('B1').text,'برگه ABS');
  assert.equal(testSheet.getCell('C1').note.texts[0].text,'نمره آزمون');
  // Verify mixed scripts after ExcelJS has serialized the text and the comment separately.
  const restored=new ExcelJS.Workbook();
  await restored.xlsx.load(await draftBook.xlsx.writeBuffer());
  const sample=restored.worksheets[0].getCell('D1');
  for(const parts of [sample.value.richText,sample.note.texts]){
    assert.equal(parts.map(part=>part.text).join(''),mixedText);
    assert.deepEqual(parts.map(part=>part.font.name),['Times New Roman','Ma Shan Zheng','B Nazanin']);
    assert.equal(parts[1].text.trim(),'（车速）');
  }
  assert(sample.value.richText.every(part=>part.font.bold&&!part.font.scheme));
  for(const lang of ['en','zh']){
    const raw=new ExcelJS.Workbook(),page=raw.addWorksheet('R۸');
    raw.title='A۵ ٤۰۲۷۰۴';
    const label=lang==='zh'?'油耗':'Consumption';
    page.getCell('A1').value={richText:[{text:label},{text:' ۹٫۵ / ١٠٠',font:{bold:true}}]};
    page.getCell('A1').note='۲۶ / ٢٦';
    page.getCell('B1').value='۵٬۷۰۰ / ۹۴٪';
    page.getCell('C1').value=9.5;
    page.getCell('C1').numFmt='[$-3020429]0.0" L/۱۰۰ km"';
    page.getCell('D1').value={formula:'C1*2',result:19};
    page.getCell('E1').value={text:'Day ۳',hyperlink:'https://example.test/۳'};
    w.BAMCO_EXCEL_FONTS.apply(raw,lang);
    const checked=new ExcelJS.Workbook();
    await checked.xlsx.load(await raw.xlsx.writeBuffer());
    const ws=checked.getWorksheet('R8');
    assert.equal(checked.title,'A5 402704');
    assert.equal(ws.getCell('A1').text,label+' 9.5 / 100');
    const amount=ws.getCell('A1').value.richText.at(-1);
    assert.equal(amount.font.name,'Times New Roman');assert(amount.font.bold);
    assert.equal(ws.getCell('A1').note.texts.map(run=>run.text).join(''),'26 / 26');
    assert.equal(ws.getCell('B1').text,'5,700 / 94%');
    assert.equal(ws.getCell('C1').value,9.5);
    assert.equal(ws.getCell('C1').numFmt,'0.0" L/100 km"');
    assert.deepEqual(ws.getCell('D1').value,{formula:'C1*2',result:19});
    assert.equal(ws.getCell('E1').text,'Day 3');
    assert.equal(ws.getCell('E1').hyperlink,'https://example.test/۳');
  }
  const R=w.BAMCO_REPORT,policy=w.BAMCO_WEIGHTING_POLICY,catalog=w.BAMCO_WEIGHTING_CATALOG;
  const bank=w.BAMCO_DATA.tests;
  const question=(id,c=11,s=0,scope=['supplementary'],days=[])=>({
    id,name:'Question '+id,cat:R.criteria[c-1].name,sub:catalog[c-1].items[s][0],scope,days,routeIds:['urban']
  });
  const val=cell=>cell.formula?cell.result:cell.value;
  const near=(a,b)=>assert(typeof a==='number'&&Math.abs(a-b)<1e-8,'Expected '+b+', got '+a);
  const blank=x=>assert(x==null||x==='','Expected a blank, got '+x);
  function find(sheet,id,col=sheet.columnCount){
    const hits=sheet.getRows(2,sheet.rowCount-1).filter(r=>r.getCell(col).text===id);
    assert.equal(hits.length,1,'One row per question '+id);
    return hits[0];
  }
  async function audit(model,expected,language='en'){
    if(expected===null)assert.equal(model.final,null);
    else near(model.final,expected);
    const book=await w.BAMCO_DASHBOARD_EXPORT.build(w.ExcelJS,model,{title:'A5 PRO',language});
    const bytes=Buffer.from(await book.xlsx.writeBuffer());
    const loaded=new ExcelJS.Workbook();
    await loaded.xlsx.load(bytes);
    const [main,subs,questions,occurrences,findings]=loaded.worksheets;
    if(language==='en')assert.deepEqual(loaded.worksheets.map(s=>s.name),['Summary','Subcriteria','Questions','Occurrences','Assessment findings']);
    const bands=['strength','review','weakness'];
    const raw=R.pointDistribution(model,'scores'),means=R.pointDistribution(model,'subcriteria');
    assert.equal(raw.total,model.histogram.reduce((a,b)=>a+b,0));
    assert.equal(Boolean(findings.views[0].rightToLeft),language==='fa');
    assert.equal(findings.views[0].ySplit,7);
    assert.equal(findings.getColumn(7).hidden,true);
    assert.equal(occurrences.getColumn(16).hidden,true);
    bands.forEach((key,i)=>{
      const expected=raw.groups.find(g=>g.key===key).count;
      const grouped=means.groups.find(g=>g.key===key).count;
      const summary=findings.getRow(2+i);
      near(val(summary.getCell(3)),expected);
      near(val(summary.getCell(4)),raw.total?expected/raw.total:0);
      near(val(summary.getCell(5)),grouped);
      near(val(summary.getCell(6)),means.total?grouped/means.total:0);
      let n=0,m=0;
      for(let r=8;r<=findings.rowCount;r++){
        const row=findings.getRow(r);
        assert(row.getCell(3+i).formula.includes('COUNTIFS'));
        n+=val(row.getCell(3+i));
        if(w.BAMCO_REVIEW_CONTRACT.band(val(row.getCell(6)))===key)m++;
      }
      near(n,expected);near(m,grouped);
    });
    near(val(findings.getCell('C5')),raw.total);
    near(val(findings.getCell('E5')),means.total);
    for(const sheet of loaded.worksheets){
      assert(sheet.getRow(1).actualCellCount>1,'Expected column headers in '+sheet.name);
      sheet.eachRow(row=>row.eachCell(cell=>{
        assert(!cell.formula?.includes('#REF!'),'Broken link in '+sheet.name+' '+cell.address);
        assert(!val(cell)?.error,'Formula error in '+sheet.name+' '+cell.address);
      }));
    }
    // The exported file, not just the in-memory source, must retain the
    // full-width criterion boxes and the font, including mixed-language cells.
    const boxTables=[[main,12,main.rowCount-2,r=>r.getCell(13).value],
      [subs,10,subs.rowCount,r=>r.getCell(12).value],
      [questions,questions.columnCount-5,questions.rowCount,r=>r.getCell(questions.columnCount-1).value],
      [occurrences,9,occurrences.rowCount,r=>r.getCell(1).text]];
    for(const [sheet,width,end,key] of boxTables){
      for(let r=2;r<=end;r++){
        const row=sheet.getRow(r),current=key(row);
        assert.equal(row.getCell(1).border.left.style,'medium');
        assert.equal(row.getCell(width).border.right.style,'medium');
        if(r===2||current!==key(sheet.getRow(r-1)))for(let col=1;col<=width;col++)assert.equal(row.getCell(col).border.top.style,'medium',sheet.name+' top '+r+','+col);
        if(r===end||current!==key(sheet.getRow(r+1)))for(let col=1;col<=width;col++)assert.equal(row.getCell(col).border.bottom.style,'medium',sheet.name+' bottom '+r+','+col);
        for(let col=1;col<=width;col++){
          const cell=row.getCell(col);
          if(typeof cell.value==='number'||cell.formula)assert.equal(cell.font.name,language==='fa'?'B Nazanin':'Times New Roman');
          if(typeof cell.value==='string'||cell.value?.richText)for(const run of cell.value?.richText||[{text:cell.text,font:cell.font}]){
            if(/\p{Script=Arabic}/u.test(run.text))assert.equal(run.font.name,'B Nazanin');
            if(/[\p{Script=Latin}0-9]/u.test(run.text))assert.equal(run.font.name,'Times New Roman');
            if(/\p{Script=Han}/u.test(run.text))assert.equal(run.font.name,'Ma Shan Zheng');
          }
        }
      }
    }
    const total=main.lastRow;
    const computed=total.getCell('H'),dashboard=total.getCell('J'),difference=total.getCell('K');
    assert.equal(main.getColumn('M').hidden,true);
    assert.equal(subs.getColumn('K').hidden,true);
    assert.equal(questions.getColumn(questions.columnCount).hidden,true);
    assert.equal(occurrences.getColumn('J').hidden,true);
    if(language==='fa'){
      assert.deepEqual(main.getRow(1).values.slice(1,13),['شاخص','زیرشاخص نمره‌دار','میانگین از ۱۰','وزن اولیه','وزن نسبی','وزن دارای نمره','وزن موثر','سهم از ۱۰۰','مقدار نمودار','میانگین داشبورد','اختلاف','وزن جایگزین زیرشاخص']);
      assert.deepEqual(subs.getRow(1).values.slice(1,11),['شاخص','زیرشاخص','کل سوالات','سوال نمره‌دار','میانگین از ۱۰','وزن اولیه','وزن دارای نمره','وزن موثر','سهم از ۱۰','دارای نمره']);
      assert.deepEqual(questions.getRow(1).values.slice(1,8).map((_,i)=>questions.getCell(1,i+1).text),['شاخص','زیرشاخص','آزمون','بخش','تکرار برنامه','تعداد نمره','نمره 1']);
      assert.deepEqual(occurrences.getRow(1).values.slice(1,10),['شاخص','زیرشاخص','آزمون','شماره تکرار','نمره','بخش','روز','نوع مسیر','تاریخ']);
    }
    if(expected!==null){
      assert(computed.formula&&difference.formula);
      near(val(computed),expected);near(val(dashboard),model.final);near(val(difference),0);
    }else{
      blank(val(computed));blank(val(dashboard));
    }
    for(const criterion of model.rows){
      const exported=find(main,criterion.id);
      near(val(exported.getCell('D')),criterion.rawWeight);
      near(val(exported.getCell('E')),criterion.weight);
      if(criterion.avg===null){
        blank(val(exported.getCell('C')));
      }else{
        near(val(exported.getCell('C')),criterion.avg);
        near(val(exported.getCell('H')),criterion.contribution);
        near(val(exported.getCell('I')),criterion.visual);
        near(val(exported.getCell('K')),0);
      }
    }
    return {main,subs,questions,occurrences,findings};
  }

  // A has two driving days and three durability scores. The last checkpoint
  // repeats an earlier route/quarter key on a different day. Both scores count.
  bank.length=0;
  bank.push(question('A',11,0,['drive','durability'],[1,2]),question('B'),question('C',11,1),
    question('D',11,1),question('E',1),question('F',2),question('G',3));
  const snapshot={records:{
    'drive:1:A':{score:2},'drive:2:A':{score:4},
    'durability:1:A@urban-1':{score:8},'durability:1:A@urban-2':{score:8},'durability:2:A@urban-1':{score:8},
    'supplementary:general:B':{score:2},'supplementary:general:C':{score:10},
    'supplementary:general:D':{note:'Unrated'},'supplementary:general:E':{score:8},'supplementary:general:G':{score:1}
  }};
  policy.active={mode:'aggregate',weights:{0:R.criteria.map(r=>({C1:.2,C2:.2,C11:.6})[r.id]||0),11:[.75,.25]}};
  // Subcriteria means (6+2)/2 and 10 give 5.5. C2 is unrated, C3 has
  // zero weight. C1 and C11 contribute 80*.25 and 55*.75 respectively.
  const mixed=R.build(snapshot);
  const {main,subs,questions,occurrences,findings}=await audit(mixed,61.25);
  assert.deepEqual([2,3,4].map(r=>val(findings.getCell('C'+r))),[5,1,2]);
  assert.deepEqual([2,3,4].map(r=>val(findings.getCell('E'+r))),[2,1,0]);
  await audit(mixed,61.25,'fa');
  const row=find(questions,'A'),unrated=find(questions,'D');
  near(val(row.getCell('E')),6);
  near(val(row.getCell('F')),5);
  near(val(unrated.getCell('F')),0);
  const firstScore=7,avg=questions.columnCount-7;
  const scores=r=>Array.from({length:avg-firstScore},(_,i)=>val(r.getCell(firstScore+i)));
  assert.deepEqual(scores(row).filter(Number.isFinite).sort((a,b)=>a-b),[2,4,8,8,8]);
  scores(unrated).forEach(blank);
  assert(row.getCell(avg).formula?.includes('AVERAGE'));
  near(val(row.getCell(avg)),6);
  blank(val(unrated.getCell(avg)));
  assert.equal(val(row.getCell(avg+3)),val(find(questions,'B').getCell(avg+3)));
  assert.notEqual(val(row.getCell(avg+3)),val(find(questions,'C').getCell(avg+3)));
  assert.equal(avg-firstScore,7,'Two blank quarters and five distinct recorded scores');
  const firstGroup=find(subs,String(val(row.getCell(avg+3))),11);
  near(val(firstGroup.getCell('E')),4);
  near(val(row.getCell(avg+1)),4);
  near(val(row.getCell(avg+2)),5.5);
  assert.equal(find(questions,'B').getCell(avg+1).master.address,row.getCell(avg+1).address);
  assert.equal(find(questions,'C').getCell(avg+2).master.address,row.getCell(avg+2).address);
  near(val(firstGroup.getCell('H')),.75);
  near(val(firstGroup.getCell('I')),3);
  near(val(find(main,'C1').getCell('G')),.25);
  near(val(find(main,'C11').getCell('G')),.75);
  near(val(find(main,'C2').getCell('G')),0);
  assert(occurrences.rowCount>=1+mixed.entries.length);
  const trace=occurrences.getRows(2,occurrences.rowCount-1);
  for(const entry of mixed.entries){
    const occurrence=trace.find(r=>r.getCell('M').text===entry.recordKey);
    assert(occurrence,'A lookup row for '+entry.recordKey);
    assert.equal(occurrence.getCell('O').text,entry.baseId);
    near(val(occurrence.getCell('E')),entry.score);
    near(val(find(questions,entry.baseId).getCell(firstScore+val(occurrence.getCell('D'))-1)),entry.score);
  }
  assert(subs.rowCount>1&&main.rowCount>1);
  for(const sheet of [main,subs]){
    const formulas=[];
    sheet.eachRow((r,i)=>{if(i>=2)r.eachCell(c=>{if(c.formula)formulas.push(c.formula)})});
    assert(formulas.length,'Expected editable calculations on '+sheet.name);
  }

  // An equal policy gives each rated subcriterion an equal share. With
  // no saved policy the legacy calculation gives each question equal weight.
  bank.splice(3);
  policy.active={mode:'equal',weights:{}};
  await audit(R.build(snapshot),70);
  policy.active=null;
  await audit(R.build(snapshot),60);
  policy.active={mode:'expert',weights:{11:[0,1]}};
  await audit(R.build(snapshot),100);
  await audit(R.build({}),null);

  // Current phases replace older daily scores per question. If the question
  // has no phase scores yet, its legacy score remains in the dashboard.
  bank.length=0;
  bank.push(question('P',11,0,['durability']),question('Q',11,0,['durability']));
  policy.active={mode:'equal',weights:{}};
  const phases=R.build({config:{durabilityPhaseVersion:1,durabilityPhaseCount:4},records:{
    'durability:1:P@urban-1':{score:1},'durability:phase-1:P':{score:8},
    'durability:phase-2:P':{score:10},'durability:1:Q@urban-1':{score:5}
  }},{mode:'durability'});
  const {questions:phaseSheet,occurrences:phaseTrace}=await audit(phases,70);
  const old=phaseTrace.getRows(2,phaseTrace.rowCount-1).find(r=>r.getCell('M').text==='durability:1:P@urban-1');
  assert(old,'A superseded score remains available for review');
  near(val(old.getCell('E')),1);
  const phaseMean=phaseSheet.columnCount-7;
  near(val(find(phaseSheet,'P').getCell(phaseMean)),9);
  near(val(find(phaseSheet,'Q').getCell(phaseMean)),5);

  // Make the last planned slot land past Z, with only two actual answers.
  const days=Array.from({length:28},(_,i)=>i+1);
  bank.length=0;
  bank.push(question('Long',11,0,['drive'],days));
  const drive=R.build({config:{driveDays:days.map(day=>({day}))},missions:{'excluded:general':{'drive:3:Long':true},
    'drive:1':{date:'old',dailyFormDraft:{date:'current'}},
    'drive:2':{date:'old',dailyFormDraft:{date:'current'}},
    'drive:4':{dailyInfo:{date:'old'},dailyFormDraft:{date:''}}},
    records:{'drive:1:Long':{score:4},'drive:3:Long':{score:1},'drive:28:Long':{score:10}}},{mode:'drive'});
  const {questions:longSheet,occurrences:daysSheet}=await audit(drive,70,'fa');
  const byDay=day=>find(daysSheet,'drive:'+day+':Long',13);
  assert.equal(byDay(1).getCell('I').text,'current');
  assert.equal(byDay(2).getCell('I').text,'current');
  blank(val(byDay(2).getCell('E')));
  blank(byDay(4).getCell('I').value);
  assert.equal(longSheet.columnCount,6+27+8);
  assert(longSheet.views[0].rightToLeft);
  const longRow=find(longSheet,'Long');
  near(val(longRow.getCell('E')),27);near(val(longRow.getCell('F')),2);
  near(val(longRow.getCell(7+27)),7);
  assert(longRow.getCell(7+27).formula.includes('AG'),'Average should span the last planned slot');

  // Comprehensive records share one general slot. Excluded questions
  // and scores entered in another module cannot change this result.
  bank.push(question('Removed'));
  const comprehensive=R.build({records:{'comprehensive:general:Long':{score:9},'drive:1:Long':{score:1},
    'comprehensive:general:Removed':{score:2}},missions:{'excluded:general':{'comprehensive:general:Removed':true}}},
    {mode:'comprehensive'});
  const single=(await audit(comprehensive,90,'zh')).questions;
  assert.equal(single.columnCount,6+1+8);
  assert.equal(single.rowCount,2);
  near(val(find(single,'Long').getCell('G')),9);
  // Unassigned questions contribute their raw scores without manufacturing
  // additional named subcriteria in the alternate view.
  bank.splice(0,bank.length,{...question('M1'),sub:''},{...question('M2'),sub:''});
  const missing=(await audit(R.build({records:{
    'supplementary:general:M1':{score:3},'supplementary:general:M2':{score:9}
  }}),60)).findings;
  assert.equal(missing.rowCount,8);
  near(val(missing.getCell('C5')),2);near(val(missing.getCell('E5')),0);
  near(val(missing.getCell('C8')),1);near(val(missing.getCell('E8')),1);
  blank(val(missing.getCell('F8')));
  w.close();
  console.log('PASS dashboard Excel: real XLSX, repeated scores, active and fallback weights, blank slots, phase precedence, exclusions and wide columns.');
})().catch(err=>{console.error(err);process.exit(1)});
