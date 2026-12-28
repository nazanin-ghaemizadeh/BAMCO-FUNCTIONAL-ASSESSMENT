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
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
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
 const charts=w.BAMCO_REPORT_CHARTS,stage=d.createElement('div');
 const printedLabels=name=>{
  const rows=Array.from({length:11},(_,i)=>({id:'C'+(i+1),visual:70,name}));
  stage.innerHTML=charts.columns(rows,{label:'Chart',tx:n=>n,n:String,dir:'ltr'});
  return Array.from(stage.querySelectorAll('g[data-report-detail="C1"] tspan'),n=>n.textContent);
 };
 assert(printedLabels('Design for manufacturability').includes('manufacturability'));
 const longLabel='车身设计人体工程学与总布置';
 const wrapped=printedLabels(longLabel);
 assert(wrapped.length>1&&wrapped.join('')===longLabel);
 const denseSizes=[3,4,5,8,9,10,15,20,21,22];
 let frame;
 const compact=s=>s.replace(/\s/g,'');
 for(const locale of [0,1,2])for(const count of denseSizes){
  const points=axes.slice(0,count).map(a=>({...a,name:a.labels[locale]}));
  stage.innerHTML=charts.subRadar(points,{dir:locale?'ltr':'rtl',label:'Chart',n:(x,d)=>x.toFixed(d||0)});
  const svg=stage.querySelector('svg'),[,,width,height]=svg.getAttribute('viewBox').split(' ').map(Number);
  frame??=svg.getAttribute('viewBox');
  assert.equal(svg.getAttribute('viewBox'),frame,'Changing language or axis count should not resize the chart');
  const targets=svg.querySelectorAll('.rd-axis-target'),boxes=[],colors=new Set();
  const areas=svg.querySelectorAll('polygon[opacity]');
  assert.equal(areas.length,count);
  assert.equal(targets.length,count);
  targets.forEach((g,i)=>{
   assert.equal(g.dataset.pointGroup,String(i));
   const label=g.querySelector('.rd-axis-name');
   assert.equal(compact(label.textContent),compact(points[i].name));
   assert.equal(g.querySelector('.rd-axis-value').textContent,points[i].visual.toFixed(1));
   assert.equal(label.getAttribute('fill'),areas[i].getAttribute('fill'));
   assert.equal(label.getAttribute('fill'),g.querySelector('.rd-axis-dot').getAttribute('fill'));
   colors.add(label.getAttribute('fill'));
   const rect=g.querySelector('.rd-axis-caption rect');
   const [x,y,w,h]=['x','y','width','height'].map(k=>Number(rect.getAttribute(k)));
   assert(w>0&&h>0&&x>=0&&y>=0&&x+w<=width&&y+h<=height,'Label outside chart');
   for(const b of boxes)assert(x+w<=b.x||b.x+b.w<=x||y+h<=b.y||b.y+b.h<=y,'Overlapping labels');
   boxes.push({x,y,w,h});
  });
  assert.equal(colors.size,Math.min(count,charts.radarColors.length),'Distinct colors identify the axes');
 }
 const previousPolicy=policy.active;
 policy.active={mode:'equal'};
 const local=R.radarSubcriteria(R.build(snapshot),'C1');
 assert.deepEqual(Array.from(local,r=>r.visual),[55,70,80,100]);
 policy.active=previousPolicy;
 const card=s=>get('.rd-radar-card '+s);
 const axis=id=>card('.rd-axis-target[data-radar-criterion="'+id+'"]');
 const press=(el,key)=>el.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
 const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
 const back=()=>card('button[data-radar-criterion=""]').click();
 const step=dir=>card('button[data-radar-step="'+dir+'"]').click();
 const mainPdf=()=>board.pdfData({sections:new Set(['overview'])}).blocks.find(b=>b.part==='radar')?.svg;
 const checkExport=chart=>{
  const markup=mainPdf();
  assert.equal(markup,board.exportCharts(false)[2].svg);
  const parsed=new w.DOMParser().parseFromString(markup,'image/svg+xml');
  assert(!parsed.querySelector('parsererror'));
  const geometry=svg=>({
   frame:svg.getAttribute('viewBox'),
   trace:svg.querySelector('.rd-radar-trace')?.getAttribute('points'),
   axes:Array.from(svg.querySelectorAll('.rd-axis-target'),axis=>[
    axis.getAttribute('data-radar-criterion'),axis.querySelector('.rd-axis-name').textContent,
    axis.querySelector('.rd-axis-value').textContent,axis.querySelector('.rd-axis-chip').getAttribute('fill'),
    axis.querySelector('.rd-axis-link')?.getAttribute('d')
   ])
  });
  assert.deepEqual(geometry(parsed.documentElement),geometry(chart));
 };
 const checkMode=(kind,count)=>{
  const chart=card('[data-report-chart="'+kind+'"]');
  assert(chart,'Chart missing: '+kind);
  if(kind==='weighted-radar')checkExport(chart);
  assert(!card('select'),'Radar does not use a dropdown');
  assert(!card('details'),'Mobile labels must not require expanding a list');
  const keys=d.querySelectorAll('.rd-radar-card .rd-axis-key li button');
  const targets=chart.querySelectorAll('.rd-axis-target');
  assert.equal(keys.length,count);
  assert.equal(targets.length,count);
  if(count>=3)assert.equal(chart.getAttribute('viewBox'),frame,'Both levels use the same chart frame');
  for(const [i,target] of targets.entries()){
   assert.equal(target.getAttribute('role'),'button');
   assert.equal(target.getAttribute('tabindex'),'0');
   assert(compact(keys[i].textContent).includes(compact(target.querySelector('.rd-axis-name').textContent)));
  }
 };
 get('#workspaceMain').hidden=get('#caseView').hidden=false;
 let writes=0;
 api.open(snapshot,()=>writes++,false);api.openDashboard();await tick();
 const original=board.exportCharts(false)[2].svg,priorWrites=writes,before=board.model().final;
 checkMode('weighted-radar',3);
 for(const id of ['C1','C4','C11'])assert(axis(id));
 assert(!axis('C2'),'Unscored criteria should not add empty axes');
 click(axis('C1').querySelector('.rd-axis-name'));
 checkMode('weighted-subcriteria-radar',3);
 // Subcriterion labels, keyboard activation and the compact key all open the evidence.
 for(const action of [
  ()=>click(card('.rd-axis-target .rd-axis-name')),
  ()=>press(card('.rd-axis-target'),'Enter'),
  ()=>card('.rd-axis-key button').click()
 ]){
  action();
  const dialog=get('.rd-point-dialog');
  assert(dialog);
  assert.equal(dialog.querySelectorAll('.rd-point-record').length,3,'Two A occurrences and the B answer belong to the selected axis');
  dialog.remove();
 }
 step(1);checkMode('weighted-subcriteria-bars',1);
 step(1);checkMode('weighted-subcriteria-bars',2);
 step(1);checkMode('weighted-subcriteria-radar',3);
 step(-1);checkMode('weighted-subcriteria-bars',2);
 back();checkMode('weighted-radar',3);
 card('.rd-axis-key button[data-radar-criterion="C4"]').click();
 checkMode('weighted-subcriteria-bars',1);
 back();press(axis('C1'),'Enter');checkMode('weighted-subcriteria-radar',3);
 assert.equal(d.activeElement,card('button[data-radar-criterion=""]'),'Keyboard users should be able to return immediately');
 assert.equal(board.exportCharts(false)[2].svg,original);
 assert.equal(mainPdf(),original,'Drill-down must not replace the main chart in exported reports');
 assert.equal(board.model().final,before);
 assert.equal(writes,priorWrites);
 get('[data-report-tab="summaryNav"]').click();get('[data-report-tab="overview"]').click();
 for(const [i,lang] of [[1,'en'],[2,'zh'],[0,'fa']]){
  w.BAMCO_I18N.setLanguage(lang);await tick();
  checkMode('weighted-subcriteria-radar',3);
  assert(card('.rd-axis-key').textContent.includes(catalog[0].items[0][i]));
  back();checkMode('weighted-radar',3);
  click(axis('C1'));
 }
 // A live update rebuilds the selected subchart and its values without changing the level.
 const firstValue=()=>card('.rd-axis-value').textContent;
 const previous=firstValue(),changed=structuredClone(snapshot);
 const opened=()=>get('.rd-point-dialog[open]');
 card('.rd-axis-key button').click();
 const liveAxis=opened();
 assert.equal(liveAxis.querySelector('.report-metric strong').textContent,'۵٫۵ / ۱۰');
 changed.missions['drive:1'].customTests[0].score=1;
 api.applyReconciledSnapshot(changed);
 checkMode('weighted-subcriteria-radar',3);
 assert.notEqual(firstValue(),previous);
 assert.equal(firstValue(),(35).toLocaleString('fa-IR'));
 assert.equal(opened(),liveAxis);
 assert.equal(liveAxis.querySelector('.report-metric strong').textContent,'۳٫۵ / ۱۰');
 assert(liveAxis.querySelector('.rd-point-score.weakness'));
 liveAxis.close();
 // Removing an earlier axis shifts the index. Keep the correct evidence, then
 // close when this axis itself disappears even if other axes are still scored.
 card('.rd-axis-key button[data-point-group="2"]').click();
 const trackedAxis=opened(),less=structuredClone(changed);
 less.missions['drive:1'].customTests[2].score=null;
 api.applyReconciledSnapshot(less);
 assert.equal(opened(),trackedAxis);
 assert.equal(trackedAxis.querySelector('.rd-point-record h3').textContent,'D');
 const fewer=structuredClone(less);
 fewer.missions['drive:1'].customTests[3].score=null;
 api.applyReconciledSnapshot(fewer);
 assert(!opened());
 api.applyReconciledSnapshot(changed);
 back();checkMode('weighted-radar',3);
 // Histogram detail and title follow the same grade while edits arrive.
 get('[data-quality-grade="7"]').click();
 const gradeDialog=opened();
 assert.equal(gradeDialog.querySelectorAll('.rd-point-record').length,2);
 api.applyReconciledSnapshot(less);
 assert.equal(opened(),gradeDialog);
 assert.equal(gradeDialog.querySelectorAll('.rd-point-record').length,1);
 assert.equal(gradeDialog.querySelector('.rd-point-record h3').textContent,'G');
 assert(gradeDialog.querySelector('h2').textContent.endsWith('۱'));
 const noSeven=structuredClone(less);
 noSeven.missions['drive:1'].customTests[6].score=8;
 api.applyReconciledSnapshot(noSeven);
 assert(!opened());
 assert.equal(writes,priorWrites);
 // Subsets with a single main criterion or only two still support the same navigation.
 for(const count of [1,2]){
  api.applyReconciledSnapshot({setupComplete:true,missions:{'drive:1':{customTests:[item('A',1,0,9),item('H',4,0,5)].slice(0,count)}}});
  checkMode('weighted-radar',count);
  press(axis('C1'),' ');checkMode('weighted-subcriteria-bars',1);
  assert.equal(!!card('button[data-radar-step]'),count>1,'Skip directional controls when only one criterion is scored');
  back();checkMode('weighted-radar',count);
 }
 // Losing the selected criterion to a live score removal must return to the overview.
 press(axis('C1'),'Enter');
 api.applyReconciledSnapshot({setupComplete:true,missions:{'drive:1':{customTests:[item('H',4,0,5)]}}});
 checkMode('weighted-radar',1);
 assert(axis('C4'));
 api.applyReconciledSnapshot({setupComplete:true});
 assert(!card('select'));
 assert(!card('.rd-axis-target'),'No scored data must not display the previous radar');
 assert.equal(mainPdf(),undefined);
 assert(card('.report-empty'));
 assert.deepEqual(errors,[]);
 w.close();
 console.log('PASS radar detail: weights, stable labels and sizing, direct navigation, keyboard, sparse data, live refresh and unchanged exports.');
})().catch(err=>{console.error(err);process.exit(1)});
