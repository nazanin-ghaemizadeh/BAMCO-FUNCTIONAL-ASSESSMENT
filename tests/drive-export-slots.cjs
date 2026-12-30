const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom'),Excel=require('exceljs');

(async()=>{
 const w=new JSDOM('<main/>',{runScripts:'outside-only',url:'https://example.test/'}).window;
 try{
  Object.assign(w,{structuredClone,TextEncoder,TextDecoder,BAMCO_TRANSLATIONS:{en:{},zh:{}}});
  for(const name of ['vendor/exceljs.min','persian-text','excel-fonts','weighting-policy','weighting-catalog',
   'durability-planner','data','workbook-metadata','assessment-rules','drive-questions','review-contract',
   'report-model','dashboard-translations','dashboard-export'])w.eval(fs.readFileSync(name+'.js','utf8'));
  const {cat,sub,sourceId}=w.BAMCO_DATA.tests[0];
  const test=(id,...routeIds)=>({id,name:id,cat,sub,sourceId,scope:['drive'],routeIds});
  w.BAMCO_DATA.tests=[test('shared','urban','hot'),test('single','hot'),test('bench'),test('skip','urban'),
   {...test('proposed'),alignmentOnly:true}];
  const snap={
   config:{drivePlanVersion:2,driveApproved:true,driveSettings:{allocation:{multiRoad:'shared'}},
    driveDays:[{day:1,legs:[{routeId:'urban'},{routeId:'hot'},{routeId:'urban'}]}]},
   missions:{'alignment:general':{assignments:[{section:'drive',day:1,id:'proposed'}]},
    'excluded:general':{'drive:1:skip@urban':true}},
   records:{'drive:1:single@hot':{score:8},'drive:1:skip@urban':{score:2}}
  };
  const model=w.BAMCO_REPORT.build(snap,{mode:'drive'});
  assert.deepEqual([model.total,model.answered],[4,1]);
  // Deliberately export in another language from the active interface.
  for(const [language,labels,unrated] of [
   ['fa',['شهری / گرمسیری','گرمسیری','ایستا و کارگاهی','هم‌راستاسازی'],'بدون نمره'],
   ['en',['Urban / Hot climate','Hot climate','Stationary and workshop','Alignment'],'Unrated'],
   ['zh',['市区 / 高温','高温','静态和车间','对齐'],'未评分']
  ]){
   w.BAMCO_I18N={language:language==='fa'?'en':'fa',text:value=>value};
   const book=w.BAMCO_DASHBOARD_EXPORT.build(w.ExcelJS,model,{language});
   const restored=new Excel.Workbook();
   await restored.xlsx.load(Buffer.from(await book.xlsx.writeBuffer()));
   const trace=restored.worksheets[3],rows=trace.getRows(2,trace.rowCount-1);
   assert.equal(rows.length,4);
   for(const [i,suffix] of ['shared@urban+hot','single@hot','bench','proposed'].entries()){
    const key='drive:1:'+suffix;
    const row=rows.find(r=>r.getCell(13).text===key);
    assert(row,key);
    assert.equal(row.getCell(8).text,labels[i],language+' '+key);
    if(i===1)assert.equal(row.getCell(5).result,8);
    else{
     assert.equal(row.getCell(12).text,unrated);
     assert.equal(row.getCell(5).text,'');
    }
   }
  }
  console.log('PASS drive spreadsheet: shared and single roads, workshop, alignment, omissions and unanswered rows in fa/en/zh.');
 }finally{w.close()}
})().catch(error=>{console.error(error);process.exit(1)});
