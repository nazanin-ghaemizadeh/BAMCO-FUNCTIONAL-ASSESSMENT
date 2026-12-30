const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');

(async()=>{
 const w=new JSDOM('<html lang="fa" dir="rtl"><body><main></main></body></html>',{url:'https://example.test/',runScripts:'outside-only'}).window;
 const root=w.document.querySelector('main');
 for(const file of ['vendor/leaflet-1.9.4.js','route-map.js'])w.eval(fs.readFileSync(file,'utf8'));
 const maps=[],requests=[],orig=w.L.map;
 w.L.Browser.svg=true;
 w.L.map=(canvas,...args)=>{
  Object.defineProperties(canvas,{clientWidth:{value:650},clientHeight:{value:420}});
  const map=orig(canvas,...args);maps.push(map);return map;
 };
 w.fetch=async url=>{requests.push(url);return {ok:false}};
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const show=async day=>{root.innerHTML=w.BAMCO_ROUTE_MAP.chainHtml(day);await tick()};
 const select=s=>[...root.querySelectorAll(s)];
 function lines(){
  const paths=[];
  maps.at(-1).eachLayer(layer=>{
   if(layer instanceof w.L.Polyline)paths.push(Array.from(layer.getLatLngs(),v=>[v.lng,v.lat]));
  });
  return paths;
 }
 const A=[51,35],B=[50,35],C=[50,36],D=[51,36];
 const routeMap={origin:'تهران',destination:'کرج',mapPoints:[A,D,B]};
 const out={origin:'تهران',destination:'کرج',km:46,routeId:'rural',routeMap};
 const back={origin:'کرج',destination:'تهران',km:46,routeId:'rural',routeMap,roadId:'1:reverse'};
 const loop={origin:'کرج',destination:'کرج',km:12,routeId:'urban',routeMap:{mapPoints:[B,C,D,B]}};
 const day={day:1,km:150,cum:150,legs:[out,loop,back,out]};
 w.BAMCO_DATA={roadCatalog:[{id:'1',...routeMap},{id:'2',...routeMap,active:false}]};
 await show(day);
 assert.equal(maps.length,1);
 assert.equal(select('.dc-part').length,4);
 assert.equal(select('.dc-legend span').length,2);
 assert.equal(select('.dc-direction').length,3);
 assert.deepEqual(lines(),[[A,D,B],[B,C,D,B],[B,D,A]]);
 assert.deepEqual(routeMap.mapPoints,[A,D,B]);
 assert.deepEqual(select('.dc-pin').map(pin=>pin.textContent),['۱ / ۴','۲ / ۳ / ۵']);
 assert.match(select('.dc-total')[0].textContent,/۱۵۰ کیلومتر/);
 select('.dc-part')[2].click();
 assert.deepEqual(lines(),[[B,D,A]]);
 assert.equal(select('.dc-part')[2].getAttribute('aria-pressed'),'true');
 select('.dc-fit')[0].click();
 assert.equal(lines().length,3);
 const partial={...out,roadKm:100,km:50,routeMap:{...routeMap,mapPoints:[A,B]}};
 const split=[{day:1,km:50,legs:[{...partial,offset:0,destination:'توقف'}]},
              {day:2,km:50,legs:[{...partial,offset:50,origin:'توقف'}]}];
 let unloaded=false;maps[0].on('unload',()=>{unloaded=true});
 const count=requests.length;
 await show(split);
 assert.equal(requests.length,count);
 assert.equal(select('.dc-day').length,2);
 assert.deepEqual(lines(),[[A,[50.5,35]],[[50.5,35],B]]);
 assert.match(select('.dc-total')[0].textContent,/۱۰۰ کیلومتر/);
 assert.ok(unloaded);
 await show([{day:1,km:184,legs:[{...back,routeMap:null},{...out,routeMap:null,roadId:'2'},
  {...out,routeMap:{mapPoints:[A,null,B]}},{...out,origin:'<img>',destination:'دیگر',routeMap:{mapPoints:[C,D]}}]}]);
 assert.deepEqual(lines(),[[B,D,A],[C,D]]);
 assert.equal(select('.dc-part:disabled').length,2);
 assert.equal(select('.dc-path img').length,0);
 assert.match(select('.dc-part').at(-1).textContent,/شروع مجدد/);
 await show({day:3,km:12,legs:[{...loop,routeMap:{mapPoints:[B,B]}}]});
 assert.equal(select('.leaflet-container').length,0);
 assert.equal(select('.dc-part:disabled').length,1);
 w.fetch=async()=>({ok:true,json:async()=>({code:'Ok',routes:[{distance:46000,geometry:{coordinates:[A,C,B]}}]})});
 await show({day:1,km:46,legs:[out]});
 assert.deepEqual(lines(),[[A,C,B]]);
 w.document.documentElement.lang='en';
 w.document.dispatchEvent(new w.CustomEvent('bamco:language',{detail:{language:'en'}}));
 await tick();
 assert.match(root.textContent,/Day total46 km/);
 assert.equal(select('.leaflet-container').length,1);
 root.replaceChildren();await tick();
 w.close();
 console.log('Drive map order, revisits, selection, split roads, totals, missing geometry and cleanup passed');
})().catch(err=>{console.error(err);process.exitCode=1});
