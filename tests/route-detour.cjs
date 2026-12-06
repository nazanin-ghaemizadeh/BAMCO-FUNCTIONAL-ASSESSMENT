const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
async function preview(distance){
 const w=new JSDOM('<div id="host"></div>',{runScripts:'outside-only',url:'https://example.test'}).window;
 const host=w.document.getElementById('host'),groups=[];
 const layer=points=>({points,addTo(parent){parent.layers?.push(this);return this},bindTooltip(){return this},getBounds(){return []}});
 const map={setView(){return this},fitBounds(){},invalidateSize(){},remove(){}};
 w.ResizeObserver=class{observe(){}disconnect(){}};
 w.L={map:()=>map,tileLayer:()=>layer(),marker:()=>layer(),divIcon:x=>x,polyline:layer,latLngBounds:x=>x,
  layerGroup(){const group={layers:[],addTo(){return this},clearLayers(){this.layers=[]},removeLayer(l){this.layers=this.layers.filter(x=>x!==l)}};groups.push(group);return group}};
 w.fetch=async()=>({ok:true,json:async()=>({code:'Ok',routes:[{distance,geometry:{coordinates:[[51.4765436,36.0200323],[51.389,35.6892],[51.423,36.05]]}}]})});
 w.eval(fs.readFileSync('route-bank-tools.js','utf8'));
 const dispose=w.BAMCO_ROUTE_BANK_TOOLS.mountRoute(host,{origin:'دربندسر',destination:'دیزین',routeId:'mountain',km:18,mapPoints:[[51.4765436,36.0200323],[51.423,36.05]]});
 await new Promise(resolve=>setTimeout(resolve,350));
 const result={status:host.querySelector('.bank-route-status').textContent,lines:groups[0].layers.map(x=>JSON.parse(JSON.stringify(x.points)))};
 dispose();w.close();return result;
}
(async()=>{
 const detour=await preview(156515.8);
 assert.match(detour.status,/مسافت مرجع هم‌خوان نیست/);
 assert.deepEqual(detour.lines,[[[36.0200323,51.4765436],[36.05,51.423]]],'a restricted axis retains its selected connections instead of the Tehran detour');
 const matching=await preview(18151.6);
 assert.match(matching.status,/طول مسیر پیشنهادی/);
 assert.equal(matching.lines[0].length,3,'normal routing still replaces the outline');
 console.log('PASS route preview preserves selected connections for a major routing detour and keeps normal road routing.');
})().catch(error=>{console.error(error);process.exitCode=1});
