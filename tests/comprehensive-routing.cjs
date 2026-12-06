const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM,VirtualConsole}=require('jsdom');
const model=require('../comprehensive-routing.js');
const loads=['فقط راننده','نیمه بار','بار کامل','سرنشینان کامل','بار یدک'],roadIds=Object.keys(model.roadNames);
const question=(id,loadConditions,routeIds,extra={})=>({id,name:'آزمون '+id,cat:'ایمنی',sub:'ترمز',loadConditions,routeIds,vehicle:{},scope:['drive'],...extra});
const catalog=[
 {id:'urban',name:'تهران',origin:'تهران',destination:'تهران',routeId:'urban',km:150},
 {id:'mountain',name:'تهران — فشم',origin:'تهران',destination:'فشم',routeId:'mountain',km:50,bidirectional:true},
 {id:'rural',name:'فشم — ساری',origin:'فشم',destination:'ساری',routeId:'rural',km:200},
 {id:'hot',name:'ساری — گرمسار',origin:'ساری',destination:'گرمسار',routeId:'hot',km:200},
 {id:'offroad',name:'گرمسار — دریاچه نمک',origin:'گرمسار',destination:'دریاچه نمک',routeId:'offroad',km:20},
 {id:'inactive',origin:'فشم',destination:'گرمسار',routeId:'rural',km:100,active:false}
];
const leg=id=>model.snapshotLeg(model.edges(catalog).find(e=>e.roadId===id));
const all=[question('all',loads,roadIds)];
assert.equal(model.coverage(model.requirements(all),[],catalog).total,25);
const sparse=model.requirements([question('a',[loads[0]],['urban']),question('b',[loads[1]],['hot'])]);
assert.equal(model.coverage(sparse,[],catalog).total,2,'only per-question combinations are required');
assert.equal(model.coverage(model.requirements(all,{load:loads[0],road:'urban'}),[],catalog).total,1);
assert.equal(model.requirements(all,{query:'nomatch'}).questionCount,0);
const unknown=model.requirements([question('unknown',[],['rural']),question('road',loads,[]),question('static',[],[],{stationary:true})]);
assert.equal(unknown.stationary,1);assert.equal(unknown.unclassified.length,2);
assert.deepEqual(model.options(catalog,{destination:'فشم'}).map(e=>e.roadId),['mountain:reverse','rural']);
assert(!model.edges(catalog).some(e=>e.roadId==='rural:reverse'||e.roadId==='inactive'));
const trip={id:'one',legs:['urban','mountain','rural','hot','offroad'].map(leg)};
assert.equal(model.inspectTrip(trip,catalog).km,620);assert(model.inspectTrip(trip,catalog).complete);
const missingMiddle={...trip,legs:[trip.legs[0],...trip.legs.slice(2)]};
assert(model.inspectTrip(missingMiddle,catalog).issues.some(i=>i.kind==='disconnected'));
assert.deepEqual(model.inspectTrip(missingMiddle,catalog).roads,[]);
assert(model.inspectTrip(trip,catalog.map(r=>({...r,km:r.km+1}))).issues.every(i=>i.kind==='changed'));
assert(model.inspectTrip(trip,[]).issues.every(i=>i.kind==='unavailable'));
assert(model.inspectTrip(trip,[],{archived:true}).complete);
let groups=[{load:loads[0],itineraries:[trip]}];
assert.equal(model.coverage(model.requirements(all),groups,catalog).covered,5,'one load does not cover the others');
groups=loads.map(load=>({load,itineraries:[trip]}));assert(model.coverage(model.requirements(all),groups,catalog).complete);
assert.equal(model.coverage(model.requirements(all),[{load:loads[0],itineraries:[trip,trip]}],catalog).covered,5,'duplicate routes do not double count coverage');

(async()=>{
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
 const w=new JSDOM(fs.readFileSync('case.html','utf8'),{url:'https://example.test/case.html?id=test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}).window,d=w.document;
 w.structuredClone=structuredClone;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const f of ['data.js','durability-planner.js','legacy-planner.js','route-map.js','review-contract.js','question-bank.js'])w.eval(fs.readFileSync(f,'utf8'));
 w.BAMCO_DATA.tests=structuredClone([...all,question('inactive',loads,roadIds,{active:false}),question('incompatible',loads,roadIds,{vehicle:{cls:'None'}})]);w.BAMCO_DATA.roadCatalog=structuredClone(catalog);
 let bankOnline=true,online=true,stored,writes=0,delayedBank;
 w.BAMCO_BANKS={loadRoutes:async()=>{if(delayedBank)await delayedBank;if(!bankOnline)throw Error('offline');return catalog}};
 for(const f of ['comprehensive-routing.js','app.js','dropdowns.js','polish.js','day-workflow.js'])w.eval(fs.readFileSync(f,'utf8'));
 const app=w.BAMCO_ASSESSMENT,tick=()=>new Promise(r=>setTimeout(r,0)),find=s=>{const el=d.querySelector(s);assert(el,s);return el},click=s=>find(s).click();
 const base={setupComplete:true,records:{'comprehensive:general:all':{score:8,note:'keep'}},missions:{'comprehensive:day-1':{driver:'keep'},'drive:1':{note:'keep'}}};
 w.BAMCO_CASES={saveNow:async snapshot=>{writes++;if(online)stored=structuredClone(snapshot);return online}};
 function open(data=base,locked=false,hash='#types/comprehensive/routing',permission=()=>true){w.history.replaceState(null,'','/case.html?id=test'+hash);app.open(structuredClone(data),()=>{},locked,permission,'comprehensive')}
 const change=(selector,value)=>{const select=find(selector);select.value=value;select.dispatchEvent(new w.Event('change',{bubbles:true}))};
 const first='[data-routing-load="فقط راننده"]';
 open();await tick();
 assert.equal(find('#pageTitle').textContent,'مسیریابی ارزیابی جامع');assert(find('#dayProgressRoad').hidden);
 assert.equal(d.querySelectorAll('.cr-load-card').length,5);assert.equal(d.querySelectorAll('.cr-coverage-chip').length,25);
 assert.equal(find('.cr-overview').textContent,'سؤال پس از فیلتر۱حالت بار۵ترکیب موردنیاز۲۵ترکیب دارای مسیر۰');
 click(first+' [data-add-itinerary]');assert.equal(writes,0);
 change(first+' [data-leg-index="0"] select','urban');assert.equal(d.querySelectorAll('[data-covered="true"]').length,1);
 click(first+' [data-add-leg]');change(first+' [data-leg-index="1"] select','mountain');
 click(first+' [data-add-leg]');assert.deepEqual([...find(first+' [data-leg-index="2"] select').options].map(o=>o.value),['','mountain:reverse','rural']);
 change(first+' [data-leg-index="2"] select','rural');assert.equal(d.querySelectorAll('[data-covered="true"]').length,3);
 click(first+' [data-leg-index="1"] .cr-remove');assert.match(find(first).textContent,/اتصال قطع است/);assert.equal(d.querySelectorAll('[data-covered="true"]').length,0);
 assert.equal(find(first+' [data-leg-index="1"] select').value,'rural','later choices preserved after deleting middle');
 change(first+' [data-leg-index="0"] select','mountain');assert.equal(d.querySelectorAll('[data-covered="true"]').length,2);
 click(first+' [data-add-itinerary]');change(first+' .cr-trip:nth-last-child(1) select','urban');
 assert.equal(d.querySelectorAll(first+' .cr-trip').length,2);assert.equal(d.querySelectorAll('[data-covered="true"]').length,3);
 assert.equal(d.querySelector('.cr-warnings'),null);assert(!find('#comprehensiveRoutingPanel').textContent.includes('بررسی پوشش مسیرها'));assert.equal(find('.cr-remove svg').getAttribute('aria-hidden'),'true');
 assert.equal(d.querySelector('.cr-filters'),null);click('#assessmentTabActions button');click('[data-comprehensive-section="scores"]');change('#comprehensiveRoad','urban');click('#assessmentTabActions button');click('[data-comprehensive-section="routing"]');assert.equal(d.querySelectorAll('.cr-coverage-chip').length,5);
 click('#saveComprehensiveRoutes');await tick();assert.equal(writes,1);assert.equal(stored.missions['comprehensive:routing'].groups[0].itineraries.length,2);
 assert.deepEqual(stored.records,base.records);assert.deepEqual(stored.missions['comprehensive:day-1'],base.missions['comprehensive:day-1']);
 assert.deepEqual(stored.missions['drive:1'],base.missions['drive:1']);
 open(stored);await tick();assert.equal(app.routingContext().filters.road,'urban');assert.equal(d.querySelectorAll(first+' .cr-trip').length,2);
 click('#assessmentTabActions button');assert.equal(w.location.hash,'#types/comprehensive/start');assert.equal(d.querySelectorAll('[data-comprehensive-section]').length,3);
 click('[data-comprehensive-section="scores"]');assert.equal(find('#comprehensiveRoad').value,'urban');
 change('#comprehensiveRoad','mountain');click('#assessmentTabActions button');click('[data-comprehensive-section="routing"]');
 assert.equal(app.routingContext().filters.road,'mountain');
 const original=structuredClone(stored.missions['comprehensive:routing']);online=false;
 click(first+' .cr-trip .cr-trip-head .cr-remove');click('#saveComprehensiveRoutes');await tick();
 assert.match(find('.cr-save-status').textContent,/تأیید نشد/);assert.equal(d.querySelectorAll(first+' .cr-trip').length,1);
 assert.deepEqual(structuredClone(app.snapshot().missions['comprehensive:routing']),original,'failed save rolls back model only');
 online=true;click('#saveComprehensiveRoutes');await tick();assert.equal(stored.missions['comprehensive:routing'].groups[0].itineraries.length,1);
 open(stored,true);await tick();assert(!d.querySelector('#saveComprehensiveRoutes'));assert(!d.querySelector('[data-add-itinerary]'));assert([...d.querySelectorAll('[data-route-leg]')].every(e=>e.disabled));
 assert.equal(await app.saveRoutingPlan({groups:[]}),false);
 open(base);await tick();click(first+' [data-add-itinerary]');let reply;w.BAMCO_CASES.saveNow=()=>new Promise(r=>reply=r);click('#saveComprehensiveRoutes');
 assert(find('.cr-load-cards').inert);open(base);reply(true);await tick();assert.equal(app.snapshot().missions['comprehensive:routing'],undefined);
 bankOnline=false;open(base);await tick();assert.match(find('.cr-catalog-notice').textContent,/دریافت نشد/);assert(find('#saveComprehensiveRoutes').disabled);
 bankOnline=true;click('.cr-catalog-notice button');await tick();assert(!find('#saveComprehensiveRoutes').disabled);
 let finishBank;delayedBank=new Promise(r=>finishBank=r);open(base);click('#assessmentTabActions button');click('[data-comprehensive-section="routing"]');
 finishBank();await tick();assert(!find('#saveComprehensiveRoutes').disabled,'returning while catalog loads updates current view');
 await tick();assert.deepEqual(errors,[]);w.close();console.log('PASS comprehensive routing: requirements, vehicle filtering, connected/reverse segments, coverage, filters, drafts, save/reopen, offline rollback, readonly and async isolation.');
})().catch(error=>{console.error(error);process.exit(1)});
