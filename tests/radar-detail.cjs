const {JSDOM,VirtualConsole}=require('jsdom');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const errors=[],vc=new VirtualConsole();
 vc.on('jsdomError',e=>errors.push(e.message));
 const w=new JSDOM(fs.readFileSync('case.html','utf8'),{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}).window;
 const d=w.document,get=s=>d.querySelector(s),tick=()=>new Promise(resolve=>setTimeout(resolve,10));
 w.scrollTo=w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.structuredClone=structuredClone;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 for(const file of ['translations-en','translations-zh','planning-translations','dashboard-translations','pre-drive-checklist',
  'i18n','data','durability-planner','legacy-planner','route-map','review-contract','catalog-banks','report-charts',
  'report-export','workbook-metadata','weighting-catalog','weighting-policy','report-model','app','dropdowns','polish',
  'day-workflow','report-art','equipment-catalog','equipment','report-ui'])w.eval(fs.readFileSync(file+'.js','utf8'));
 const R=w.BAMCO_REPORT,policy=w.BAMCO_WEIGHTING_POLICY,catalog=w.BAMCO_WEIGHTING_CATALOG;
 const api=w.BAMCO_ASSESSMENT,board=w.BAMCO_DASHBOARD;
 const item=(id,c,s,score)=>({id,cat:R.criteria[c-1].name,sub:catalog[c-1].items[s][0],name:id,score});
 const snapshot={setupComplete:true,missions:{
  'drive:1':{customTests:[item('A',1,0,9),item('B',1,0,4),item('C',1,1,7),item('D',1,2,8),item('E',1,3,10),item('F',11,0,10),item('G',11,1,7),item('H',4,0,5)]},
  'drive:2':{customTests:[item('A',1,0,5)]}
 }};
 policy.active={mode:'aggregate',weights:{1:[.5,.25,.25,0,0,0,0,0],11:[.75,.25]}};
 const model=R.build(snapshot),rows=R.radarSubcriteria(model,'C1');
 assert.equal(rows.length,3,'No axis for missing or zero-weight items');
 assert.deepEqual(Array.from(rows,r=>r.avg),[5.5,7,8],'First average repeated scores, then distinct questions');
 assert.deepEqual(Array.from(rows,r=>r.visual),[55,35,40]);
 assert.equal(rows.reduce((sum,r)=>sum+r.weight*r.avg,0),model.rows.find(r=>r.id==='C1').avg);
 assert.equal(R.radarSubcriteria(model,'C11').length,2);
 assert.equal(R.radarSubcriteria(model,'C4').length,1);
 assert.equal(R.radarSubcriteria(model,'C2').length,0);
 const dense={missions:{'drive:1':{customTests:catalog[4].items.map((_,i)=>item('M'+i,5,i,i%10+1))}}};
 const axes=R.radarSubcriteria(R.build(dense),'C5');
 assert.equal(axes.length,22);
 assert(axes.every(r=>Math.abs(r.weight-1/22)<1e-12&&r.visual>0&&r.visual<=100));
 const previousPolicy=policy.active;
 policy.active={mode:'equal'};
 const local=R.radarSubcriteria(R.build(snapshot),'C1');
 assert.deepEqual(Array.from(local,r=>r.visual),[55,70,80,100]);
 policy.active=previousPolicy;
 const choose=value=>{
  const picker=get('#reportRadarCriterion');picker.value=value;picker.dispatchEvent(new w.Event('change',{bubbles:true}));
 };
 get('#workspaceMain').hidden=get('#caseView').hidden=false;
 let writes=0;
 api.open(snapshot,()=>writes++,false);api.openDashboard();await tick();
 const original=board.exportCharts(false)[2].svg,priorWrites=writes,before=board.model().final;
 assert.equal(get('#reportRadarCriterion').options.length,R.criteria.length+1);
 assert(get('[data-report-chart="weighted-radar"]'));
 choose('C1');assert(get('[data-report-chart="weighted-subcriteria-radar"]'));
 assert.equal(d.querySelectorAll('.rd-axis-key li').length,3);
 assert.equal(board.exportCharts(false)[2].svg,original);
 assert.equal(board.model().final,before);
 assert.equal(writes,priorWrites);
 get('.rd-axis-key button').click();
 assert(get('.rd-point-dialog'));
 get('.rd-point-dialog').remove();
 choose('C11');assert(get('[data-report-chart="weighted-subcriteria-bars"]'));
 choose('C4');assert.equal(d.querySelectorAll('.rd-axis-key li').length,1);
 choose('C2');assert(get('#reportRadarContent .report-empty'));
 choose('C1');get('[data-report-tab="summaryNav"]').click();get('[data-report-tab="overview"]').click();
 for(const [i,lang] of [[1,'en'],[2,'zh'],[0,'fa']]){
  w.BAMCO_I18N.setLanguage(lang);await tick();
  assert.equal(get('#reportRadarCriterion').value,'C1');
  assert(get('.rd-axis-key').textContent.includes(catalog[0].items[0][i]));
 }
 choose('');assert(get('[data-report-chart="weighted-radar"]'));
 assert.deepEqual(errors,[]);
 w.close();
 console.log('PASS radar detail: active weights, repeated questions, sparse data, localized labels, navigation, unchanged scores and exports.');
})().catch(err=>{console.error(err);process.exit(1)});
