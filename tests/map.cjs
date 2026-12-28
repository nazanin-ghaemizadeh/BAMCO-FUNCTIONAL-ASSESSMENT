const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('assert');
(async()=>{const w=new JSDOM('<body><div class="map-grid"><div id="roadMap"></div><div id="roadStatus"></div><ol></ol><a class="map-link" href="https://www.google.com/maps/dir/?api=1"></a></div></body>',{url:'https://example.test',runScripts:'outside-only'}).window;
for(const f of ['translations-en.js','translations-zh.js','planning-translations.js','i18n.js','data.js','durability-planner.js','route-map.js'])w.eval(fs.readFileSync('./'+f,'utf8'));
const calls=[],lines=[];w.fetch=async url=>{calls.push(url);const coords=url.split('/driving/')[1].split('?')[0].split(';').map(s=>s.split(',').map(Number));return {ok:true,json:async()=>({code:'Ok',routes:[{distance:coords.length===2?100000:220000,duration:7200,geometry:{coordinates:coords}}]})}};
const chain=()=>({addTo(){return this},bindPopup(){return this}});w.L={map:()=>({setView(){return this},remove(){},fitBounds(){},invalidateSize(){}}),tileLayer:chain,marker:chain,circleMarker:chain,latLngBounds:x=>x,polyline:(x,o)=>{lines.push(x);return chain()}};
let ps=w.BAMCO_ROUTE_MAP.points({name:'یزد → تهران',routeId:'rural'});assert.equal(ps[0].name,'یزد');assert.equal(ps.at(-1).name,'تهران');
const route=w.BAMCO_ROUTE_MAP;
const incomplete={name:'تهران ـ کوهستان',routeId:'mountain',km:70};
assert(!route.html(incomplete).includes('www.google.com/maps'));
ps=route.points({...incomplete,day:5});assert(ps.length>=3);assert.notEqual(ps[1].name,'تهران');
await w.BAMCO_ROUTE_MAP.mount({origin:'تهران',destination:'قم',routeId:'rural',km:500});assert.equal(calls.length,2);assert.equal(calls[1].split('/driving/')[1].split('?')[0].split(';').length,3);// The router supplied only 220 km. Do not invent extra laps.
assert.equal(route.last,null);assert.equal(lines.length,0);
const onRoad={origin:'تهران',destination:'قم',routeId:'rural',km:200};
assert.equal(route.points({...onRoad,day:4}).at(-1).name,'قم');
await route.mount(onRoad);assert.equal(route.last.roadKm,220);assert.equal(route.last.displayedKm,200);
assert.equal(lines.length,1);
await w.BAMCO_ROUTE_MAP.mount({origin:'تهران',destination:'قم',routeId:'offroad',km:200});assert.equal(w.BAMCO_ROUTE_MAP.last,null);assert(w.document.getElementById('roadStatus').textContent.includes('خارج‌جاده'));
const offroad={...onRoad,routeId:'offroad'};
for(const language of ['en','zh']){
 w.BAMCO_I18N.setLanguage(language);
 const el=w.document.createElement('div');el.innerHTML=route.html(offroad);
 assert(!el.querySelector('a'));assert(!/[\u0600-\u06ff]/u.test(el.textContent));
 assert(el.textContent.includes(language==='zh'?'越野':'Off-road'));
 await route.mount(offroad);
 assert.equal(route.last,null);assert.equal(lines.length,1);assert.equal(calls.length,2);
 assert(!/[\u0600-\u06ff]/u.test(w.document.getElementById('roadStatus').textContent));
}
w.close();console.log('PASS routing: ordered endpoints, mountain circuit, verified return leg, partial distance and localized off-road restrictions.');})();
