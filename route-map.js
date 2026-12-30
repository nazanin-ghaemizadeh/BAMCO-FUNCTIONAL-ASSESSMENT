(()=>{'use strict';
const coords={'تهران':[51.389,35.6892],'قم':[50.8764,34.6416],'کرج':[50.9916,35.84],'دیزین':[51.423,36.05],'ساری':[53.0586,36.5659],'فیروزکوه':[52.7751,35.7569],'قزوین':[50.0041,36.2688],'کاشان':[51.4272,33.985],'اصفهان':[51.666,32.6539],'یزد':[54.3675,31.8974],'کرمان':[57.0788,30.2839],'شهداد':[57.6969,30.4214],'کلوت شهداد':[57.84414,30.81978],'بم':[58.3568,29.106],'زاهدان':[60.8729,29.4963],'جیرفت':[57.7382,28.6751],'شیراز':[52.5311,29.5926],'مشهد':[59.6168,36.2605],'گرگان':[54.4342,36.8456],'رشت':[49.5887,37.2808],'شاهرود':[54.9763,36.4182],'اراک':[49.6892,34.0917],'ساوه':[50.3566,35.0213],'تبریز':[46.2919,38.08],'اهواز':[48.67,31.32],'بندرعباس':[56.28,27.18],'بوشهر':[50.84,28.92],'چالوس':[51.42,36.65],'یاسوج':[51.59,30.67],'گناوه':[50.52,29.58],'کنگان':[52.06,27.84],'شهرکرد':[50.86,32.33],'دزفول':[48.4,32.38],'خرم آباد':[48.36,33.49],'کرمانشاه':[47.07,34.31],'سنندج':[47.0,35.31],'اردبیل':[48.29,38.25],'زنجان':[48.48,36.67],'بیرجند':[59.22,32.86],'دامغان':[54.35,36.17],'طبس':[56.92,33.59],'بروجرد':[48.75,33.9],'آمل':[52.35,36.47],'سراب':[47.53,37.94],'ارومیه':[45.07,37.55],'جاسک':[57.77,25.65],'چابهار':[60.64,25.29],'نهبندان':[60.04,31.54],'سیرجان':[55.67,29.45],'حاجی آباد':[55.9,28.31],'مریوان':[46.18,35.53],'چلگرد':[50.12,32.46],'لواسان':[51.63,35.82],'وردیج':[51.13,35.8],'گرمسار':[52.34,35.22],'آران و بیدگل':[51.48,34.06],'آزادبر':[51.27,36.12],'طالقان':[50.77,36.17],'آبادان':[48.29,30.35],'بندر ماهشهر':[49.19,30.56]};
const tehran=[{name:'میدان آزادی',coord:[51.338,35.6997]},{name:'میدان ونک',coord:[51.409,35.7575]},{name:'میدان تجریش',coord:[51.429,35.805]},{name:'میدان انقلاب',coord:[51.391,35.701]},{name:'میدان آزادی',coord:[51.338,35.6997]}];
let request=0,map=null;const cache=new Map();
class RouteNotice extends Error{}
const local=value=>window.BAMCO_I18N?.text?.(value)??value;
// Only the fallback road router needs this guard. Approved bank maps and
// the stored drive itineraries use their own geometry.
function unavailable(p,ps){
 if(p.routeId==='offroad')return 'مسیر خارج‌جاده باید با مسیر مجاز و نقاط تأییدشده انتخاب شود؛ مسیریاب جاده‌ای آن را تأیید نمی‌کند.';
 if(p.needsRoute||ps.length<2||new Set(ps.map(x=>x.coord?.join(','))).size<2)return 'نقاط مسیر برای این روز تعریف نشده‌اند.';
 return '';
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=x=>Number(x).toLocaleString((String(document.documentElement.lang||'').toLowerCase().startsWith('fa')||document.documentElement.dir==='rtl')?'fa-IR':'en-US',{maximumFractionDigits:1});
function points(p){
 if(Array.isArray(p.points)&&p.points.length>1)return p.points;
 const city=p.origin||'تهران',day=Number(p.day);
 const pt=(name,coord)=>({name,coord});
 // Urban days use one continuous cross-city itinerary, not repeated short circuits.
 if(p.routeId==='urban'&&city==='تهران')return [
  pt('آزادی',[51.338,35.6997]),pt('صادقیه',[51.334,35.718]),pt('چیتگر',[51.207,35.744]),
  pt('شهرک غرب',[51.374,35.758]),pt('تجریش',[51.429,35.805]),pt('تهرانپارس',[51.55,35.73]),
  pt('نارمک',[51.50,35.73]),pt('پیروزی',[51.48,35.69]),pt('شهرری',[51.44,35.59]),
  pt('یافت‌آباد',[51.33,35.65]),pt('آزادی',[51.338,35.6997])
 ];
 if(p.routeId==='urban'&&city==='ساری')return [
  pt('مرکز ساری',[53.0586,36.5659]),pt('شمال‌غرب ساری',[53.025,36.60]),pt('شمال ساری',[53.0586,36.605]),pt('شمال‌شرق ساری',[53.095,36.60]),pt('شرق ساری',[53.105,36.575]),pt('شمال‌شرق مرکزی',[53.085,36.585]),pt('مرکز ساری',[53.0586,36.5659]),pt('جنوب‌شرق ساری',[53.095,36.535]),pt('جنوب ساری',[53.055,36.525]),pt('جنوب‌غرب ساری',[53.015,36.535]),pt('غرب ساری',[53.005,36.57]),pt('مرکز غربی ساری',[53.03,36.565]),pt('مرکز ساری',[53.0586,36.5659]),pt('شمال‌غرب ساری',[53.025,36.60]),pt('شرق ساری',[53.105,36.575]),pt('جنوب‌غرب ساری',[53.015,36.535]),pt('مرکز ساری',[53.0586,36.5659])
 ];
 // A highway circuit via Qazvin and Karaj gives a real long-distance route
 // for the 250 km Tehran highway days.
 if(!p.driveBankRoute&&p.routeId==='mountain'&&(day===5||day===25)&&city==='تهران'&&(!p.destination||p.destination===city))return [pt('تهران',[51.389,35.6892]),pt('دیزین',[51.423,36.05]),pt('تهران',[51.389,35.6892])];
 if(!p.driveBankRoute&&p.routeId==='rural'&&(day===4||day===24)&&city==='تهران'&&(!p.destination||p.destination===city))return [
  pt('تهران',[51.389,35.6892]),pt('قزوین',[50.0041,36.2688]),
  pt('کرج',[50.9916,35.84]),pt('تهران',[51.389,35.6892])
 ];
 let origin=city,destination=p.destination;
 if(!destination){const names=Object.keys(coords).filter(n=>String(p.name||p.route).includes(n)).sort((a,b)=>String(p.name||p.route).indexOf(a)-String(p.name||p.route).indexOf(b));origin=names[0]||city;destination=names.at(-1)||origin;}
 const result=[pt(origin,coords[origin])];
 if(String(p.name||p.route).includes('فیروزکوه'))result.push(pt('فیروزکوه',coords['فیروزکوه']));
 result.push(pt(destination,coords[destination]));
 return result.every(x=>x.coord)?result:[];
}
function html(p){
 const ps=points(p),notice=unavailable(p,ps);
 if(notice){
  request++;window.BAMCO_ROUTE_MAP.last=null;
  return '<div class="route-info"><h3>'+esc(local(p.name||p.route||'مسیر روز'))+'</h3><div class="route-day-target"><span>'+esc(local('هدف پیمایش این روز'))+'</span><strong>'+number(p.km)+' <small>'+esc(local('کیلومتر'))+'</small></strong></div><p role="status">'+esc(local(notice))+'</p></div>';
 }
 const url='https://www.google.com/maps/dir/?api=1&travelmode=driving&origin='+encodeURIComponent(ps[0]?.coord.slice().reverse().join(',')||p.origin||'تهران')+'&destination='+encodeURIComponent(ps.at(-1)?.coord.slice().reverse().join(',')||p.destination||'تهران')+(ps.length>2?'&waypoints='+encodeURIComponent(ps.slice(1,-1).map(x=>x.coord.slice().reverse().join(',')).join('|')):'');
 queueMicrotask(()=>mount(p));return '<div class="map-grid"><div id="roadMap" class="map-frame road-map" aria-label="نقشه مسیر جاده‌ای"></div><div class="route-info"><h3>'+esc(p.name||p.route||'مسیر روز')+'</h3><div class="route-day-target"><span>هدف پیمایش این روز</span><strong>'+number(p.km)+' <small>کیلومتر</small></strong></div>'+'<h3>توالی مسیر روز</h3><ol style="list-style:none;padding-inline-start:0;margin-inline:0">'+ps.map((x,i)=>'<li>'+number(i+1)+'. '+esc(x.name)+'</li>').join('')+'</ol><div id="roadStatus" role="status">در حال دریافت مسیر جاده‌ای…</div><a class="map-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">بازکردن مسیر با نقاط میانی در گوگل مپ</a></div></div>';
}
async function leaflet(){if(window.L)return;await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='./vendor/leaflet-1.9.4.js';script.onload=resolve;script.onerror=reject;document.head.append(script)})}
function kmBetween(a,b){const rad=Math.PI/180,dlat=(b[1]-a[1])*rad,dlon=(b[0]-a[0])*rad;return 6371*2*Math.asin(Math.sqrt(Math.sin(dlat/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dlon/2)**2))}
function trim(geometry,target){let sum=0,out=[geometry[0]];for(let i=1;i<geometry.length;i++){const dist=kmBetween(geometry[i-1],geometry[i]);if(sum+dist>target){const f=(target-sum)/dist;out.push(geometry[i-1].map((v,j)=>v+(geometry[i][j]-v)*f));break}out.push(geometry[i]);sum+=dist}return out}
async function mount(p){
 const token=++request,host=document.getElementById('roadMap'),status=document.getElementById('roadStatus');
 if(!host)return;
 let ps=points(p);
 try{
  const notice=unavailable(p,ps);
  if(notice)throw new RouteNotice(notice);
  const getRoad=async list=>{
   const path=list.map(x=>x.coord.join(',')).join(';');
   if(cache.has(path))return cache.get(path);
   const response=await fetch('https://router.project-osrm.org/route/v1/driving/'+path+'?overview=full&geometries=geojson&steps=true',{signal:AbortSignal.timeout(20000)});
   if(!response.ok)throw new RouteNotice('مسیریاب جاده‌ای پاسخ نداد.');
   const body=await response.json(),road=body.routes?.[0];
   if(body.code!=='Ok'||!road||!(road.distance>0))throw new RouteNotice('مسیر جاده‌ای معتبر پیدا نشد.');
   cache.set(path,road);return road;
  };
  let road=await getRoad(ps);
  const planned=Number(p.km);
  // If a one-way route is shorter than the daily target, route the legal return
  // leg as part of one continuous out-and-back journey (never repeat a short lap).
  if(road.distance/1000<planned&&ps[0].coord.join(',')!==ps.at(-1).coord.join(',')){
   ps=[...ps,ps[0]];
   road=await getRoad(ps);
  }
  if(token!==request||!host.isConnected)return;
  const routeKm=road.distance/1000;
  if(routeKm+0.5<planned)throw new RouteNotice('مسیر جاده‌ای انتخاب‌شده '+number(routeKm)+' کیلومتر است و برای هدف '+number(planned)+' کیلومتر کافی نیست؛ نقشه عمداً به‌عنوان مسیر تأییدشده نمایش داده نمی‌شود.');
  await leaflet();if(token!==request||!host.isConnected)return;
  if(map){map.remove();map=null}
  map=L.map(host).setView(ps[0].coord.slice().reverse(),11);
  window.BAMCO_ROUTE_BANK_TOOLS?.localizeMap?.(map,document.documentElement.lang);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'}).addTo(map);
  const geo=road.geometry.coordinates;
  const geomKm=geo.slice(1).reduce((sum,b,i)=>sum+kmBetween(geo[i],b),0);
  const traveled=trim(geo,Math.min(geomKm,planned*(geomKm/routeKm)));
  const line=traveled.map(x=>[x[1],x[0]]);
  if(line.length<2)throw new RouteNotice('هندسه مسیر برای نمایش کافی نیست.');
  L.polyline(line,{color:'#257461',weight:7,opacity:.9}).addTo(map);
  const startCoord=line[0],endCoord=line.at(-1);
  L.marker(startCoord,{alt:local('شروع مسیر')}).addTo(map).bindPopup(esc(local('شروع مسیر')));
  L.circleMarker(endCoord,{radius:8,color:'#a575bd',fillOpacity:1}).addTo(map).bindPopup(esc(local('پایان '+number(planned)+' کیلومتر')));
  map.fitBounds(L.latLngBounds(line),{padding:[22,22]});map.invalidateSize();
  const info={roadKm:routeKm,plannedKm:planned,displayedKm:planned,points:ps,endCoordinate:endCoord.slice().reverse(),duration:road.duration};
  status.textContent='مسیر جاده‌ای بر اساس شبکه واقعی راه‌ها؛ طول پیمایش نمایش‌داده‌شده: '+number(planned)+' کیلومتر.';
  status.append(document.createElement('br'),'فقط بخشی از مسیر که با هدف روزانه تطبیق دارد نمایش داده شده است؛ ترافیک زنده لحاظ نشده است.');
  const list=host.parentElement.querySelector('ol');
  const visited=[ps[0]];let passed=0;for(let i=0;i<(road.legs||[]).length;i++){passed+=road.legs[i].distance;if(passed<=planned*1000+1)visited.push(ps[i+1]);else break;}
  if(list)list.innerHTML=visited.map((x,i)=>'<li>'+number(i+1)+'. '+esc(x.name)+'</li>').join('');
  const link=host.parentElement.querySelector('a.map-link');
  if(link){
   const url=new URL(link.href);
   url.searchParams.set('origin',ps[0].coord.slice().reverse().join(','));
   url.searchParams.set('destination',endCoord.slice().reverse().join(','));
   url.searchParams.set('waypoints',ps.slice(1,-1).map(x=>x.coord.slice().reverse().join(',')).join('|'));
   link.href=url.href;
  }
  window.BAMCO_ROUTE_MAP.last=info;
 }catch(error){
  if(token===request&&status){
   status.textContent=local(error instanceof RouteNotice?error.message:'دریافت مسیر ممکن نشد.');
   host.parentElement.querySelector('a.map-link')?.remove();
   host.textContent=local(unavailable(p,ps)?'طول مسیر تأیید نشد.':'مسیر با کیلومتر هدف تطبیق داده نشد؛ نمایش نقشه تأییدنشده متوقف شد.');
   window.BAMCO_ROUTE_MAP.last=null;
  }
 }
}
// Driveability uses the approved, fixed workbook schedule. Its road geometries
// are served with the site so opening a day does not depend on a public router.
let driveRoads;
function loadDriveRoads(){
 if(!driveRoads){
  driveRoads=fetch(window.BAMCO_RELEASE?.asset('./assets/drive-routes.json')||'./assets/drive-routes.json?v=1').then(response=>{
   if(!response.ok)throw new Error('Route data unavailable');
   return response.json();
  }).catch(error=>{driveRoads=null;throw error});
 }
 return driveRoads;
}

// Valhalla encodes latitude then longitude as signed deltas at 1e-6 degrees.
function decodeShape(shape){
 const line=[],position=[0,0];
 for(let index=0;index<shape.length;){
  for(let axis=0;axis<2;axis++){
   let value=0,shift=0,chunk;
   do{
    chunk=shape.charCodeAt(index++)-63;
    value|=(chunk&31)<<shift;
    shift+=5;
   }while(chunk>=32);
   position[axis]+=(value&1)?~(value>>>1):value>>>1;
  }
  line.push([position[0]/1e6,position[1]/1e6]);
 }
 return line;
}
function driveHtml(p){
 const metric=(label,value)=>'<div class="route-day-target"><span>'+label+'</span><strong>'+value+' <small>کیلومتر</small></strong></div>';
 queueMicrotask(()=>mountDrive(p));
 return '<div class="map-grid drive-route-view" data-drive-day="'+p.day+'"><div class="map-frame road-map" aria-label="نقشه مسیر جاده‌ای"></div>'+
  '<div class="route-info"><h3>'+esc(p.route)+'</h3><p class="drive-stage">مرحله '+number(p.stage)+' · روز '+number(p.stageDay)+' · '+esc(p.type)+'</p>'+
  '<div class="drive-variant"></div><div class="drive-metrics">'+metric('پیمایش برنامه',number(p.km))+
  metric('طول مسیر روی نقشه','<b data-road-km>…</b>')+'</div>'+
  '<p class="drive-difference" role="status">در حال دریافت مسیر جاده‌ای…</p>'+
  '<p>پیمایش تجمعی برنامه: '+number(p.cum)+' کیلومتر</p><h3>توالی مسیر روز</h3>'+
  '<ol class="drive-stops"></ol></div></div>';
}
async function mountDrive(p){
 const view=document.querySelector('.drive-route-view[data-drive-day="'+p.day+'"]');
 if(!view)return;
 const token=++request,active=()=>view.isConnected&&token===request;
 const host=view.querySelector('.road-map'),status=view.querySelector('[role="status"]');
 const controls=view.querySelector('.drive-variant');
 const retry=()=>{
  const button=document.createElement('button');
  button.type='button';button.textContent='تلاش دوباره';
  button.onclick=()=>mountDrive(p);
  status.append(' ',button);
 };
 try{
  const data=await loadDriveRoads();
  if(!active())return;
  const routes=data.routes[p.route];
  if(!routes?.length)throw new Error('Missing itinerary');
  controls.replaceChildren();
  for(const [index,route] of routes.entries()){
   if(routes.length===1)break;
   const button=document.createElement('button');
   button.type='button';button.textContent=route.label;
   controls.append(button);button.onclick=()=>draw(index);
  }
  async function draw(index){
   if(!active())return;
   const route=routes[index];
   for(const [n,button] of [...controls.children].entries())button.setAttribute('aria-pressed',String(n===index));
   view.dataset.variant=index;
   const lines=route.legs.map(leg=>decodeShape(leg.shape));
   const km=route.legs.reduce((sum,leg)=>sum+leg.meters,0)/1000;
   view.querySelector('[data-road-km]').textContent=number(km);
   const delta=Math.round((km-p.km)*10)/10;
   status.textContent=delta===0?'مطابق پیمایش برنامه':
    number(Math.abs(delta))+' کیلومتر '+(delta>0?'بیشتر از برنامه':'کمتر از برنامه');
   const stops=[{name:route.start,at:lines[0][0],km:0}];
   const list=view.querySelector('ol');list.replaceChildren();
   for(const [i,leg] of route.legs.entries()){
    stops.push({name:leg.to,at:lines[i].at(-1),km:leg.meters/1000});
   }
   for(const [i,stop] of stops.entries()){
    const li=document.createElement('li'),ordinal=document.createElement('span'),name=document.createElement('span');
    ordinal.textContent=number(i+1)+'.';name.textContent=stop.name;
    li.append(ordinal,name);
    if(i){
     const link=document.createElement('a'),distance=document.createElement('small');
     const url=new URL('https://www.google.com/maps/dir/');
     url.search=new URLSearchParams({api:'1',travelmode:'driving',origin:lines[i-1][0].join(','),destination:stop.at.join(',')});
     link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';
     link.title='مسیریابی این بخش در گوگل مپ';link.textContent=number(stop.km)+' کیلومتر';
     distance.append(link);li.append(distance);
    }
    list.append(li);
   }
   window.BAMCO_ROUTE_MAP.last={plannedKm:p.km,roadKm:km,displayedKm:km,points:stops,endCoordinate:stops.at(-1).at.slice().reverse()};
   try{
    await leaflet();
    if(!active()||Number(view.dataset.variant)!==index)return;
    if(map)map.remove();
    map=L.map(host);
    window.BAMCO_ROUTE_BANK_TOOLS?.localizeMap?.(map,document.documentElement.lang);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Valhalla'}).addTo(map);
    for(const line of lines)L.polyline(line,{color:'#176c61',weight:5,opacity:.9}).addTo(map);
    stops.forEach((stop,i)=>{
     const endpoint=i===0||i===stops.length-1;
     const marker=L.circleMarker(stop.at,{radius:endpoint?7:4,weight:2,color:'#fff',fillColor:i===0?'#17523c':endpoint?'#813d64':'#286a83',fillOpacity:1}).addTo(map);
     marker.bindPopup(esc(number(i+1)+'. '+(window.BAMCO_I18N?.text(stop.name)??stop.name)));
    });
    map.fitBounds(L.latLngBounds(lines.flat()),{padding:[20,20],maxZoom:15});
   }catch{
    if(active()){status.append(' · ','نقشه بارگیری نشد.');retry()}
   }
  }
  await draw(0);
 }catch{
  if(!active())return;
  window.BAMCO_ROUTE_MAP.last=null;status.textContent='دریافت مسیر ممکن نشد.';retry();
 }
}

let bankMapId=0;
function bankHtml(d){const id='bank-assessment-map-'+(++bankMapId);queueMicrotask(()=>{const host=document.getElementById(id);if(host)window.BAMCO_ROUTE_BANK_TOOLS.mountRoute(host,d,{language:document.documentElement.lang})});return '<section id="'+id+'" class="bank-assessment-map"></section>'}
function bankDriveHtml(p,d){
 const metric=(label,value)=>'<div class="route-day-target"><span>'+label+'</span><strong>'+number(value)+' <small>کیلومتر</small></strong></div>';
 return '<section class="drive-bank-route" data-drive-day="'+p.day+'"><div class="route-info"><h3>'+esc(p.route)+'</h3><p class="drive-stage">'+(p.legNumber?'مسیر '+number(p.legNumber)+' · ':'')+esc(p.type)+(p.roundTrip?' · رفت‌وبرگشت':'')+'</p><div class="drive-metrics">'+metric(p.legNumber?'پیمایش این مسیر':'پیمایش برنامه این روز',p.km)+metric('پیمایش تجمعی برنامه',p.cum)+'</div></div>'+bankHtml({...d,routeId:p.routeId})+'</section>';
}
// The schedule, not the current contents of the route bank, owns the order and
// orientation of the legs. A return journey can legitimately revisit a point.
let chainId=0;
const routeColors={urban:'#28765d',rural:'#376ba0',hot:'#bc6616',mountain:'#785ba0',offroad:'#8f5d2f'};
const chainWords={
 title:['نقشه کل پیمایش','Full itinerary','全程路线'],
 daily:['نقشه مسیر روز','Day route','当日路线'],
 day:['روز','Day','天'],km:['کیلومتر','km','公里'],
 total:['جمع روز','Day total','当日合计'],overall:['جمع کل','Grand total','总里程'],
 cumulative:['تجمعی','Cumulative','累计'],
 fit:['نمای کامل','Show all','显示全部'],
 urban:['شهری','Urban','城市'],rural:['برون‌شهری','Interurban','城际'],hot:['گرمسیری','Hot climate','高温'],
 mountain:['کوهستانی','Mountain','山区'],offroad:['خارج‌جاده / خاکی','Off-road','越野'],
 loop:['گردش در شهر','City circuit','市内循环'],
 route:['مسیر','Route','路线'],gap:['شروع مجدد','New start','重新出发'],
 approx:['نمای تقریبی بر اساس نقاط بانک مسیرها','Approximate view from route bank points','基于路线库坐标的示意图'],
 partial:['محل توقف بین راه تقریبی است.','Mid-route stops are approximate.','中途停车位置为估算值。'],
 missing:['مسیر بدون مختصات کافی','Route without enough coordinates','路线坐标不完整'],
 noMap:['نقشه بارگیری نشد.','Map unavailable.','无法加载地图。'],
 retry:['تلاش دوباره','Retry','重试']
};
const chainLocale=()=>window.BAMCO_I18N?.language||document.documentElement.lang||'fa';
const chainWord=key=>chainWords[key]?.[({fa:0,en:1,zh:2})[chainLocale()]||0]||key;
const chainNumber=n=>Number(n).toLocaleString(chainLocale()==='fa'?'fa-IR':'en-US',{maximumFractionDigits:3});
const chainName=name=>window.BAMCO_BANKS?.translation?.(name,chainLocale())||local(name);
const validXY=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=44&&p[0]<=64&&p[1]>=24&&p[1]<=40;
const latLng=p=>[p[1],p[0]];
// Locate a fraction along a polyline, accounting for unequal spans. Only the
// schedule determines the distance total. The geometry is for display.
function pointAt(path,fraction){
 const lengths=path.slice(1).map((b,i)=>kmBetween(path[i],b));
 let left=lengths.reduce((a,b)=>a+b,0)*Math.min(1,Math.max(0,fraction));
 for(let i=0;i<lengths.length;i++){
  const span=lengths[i];if(!span)continue;
  if(left<=span||i===lengths.length-1){
   const a=path[i],b=path[i+1],f=Math.min(1,left/span);
   return {i,xy:a.map((v,j)=>v+(b[j]-v)*f),
    bearing:Math.atan2(a[1]-b[1],(b[0]-a[0])*Math.cos(a[1]*Math.PI/180))*180/Math.PI};
  }
  left-=span;
 }
 return null;
}
function visiblePath(item,path){
 if(!item.partial)return path;
 const {offset=0,km,roadKm}=item.leg;
 const a=pointAt(path,offset/roadKm),b=pointAt(path,(Number(offset)+Number(km))/roadKm);
 return a&&b?[a.xy,...path.slice(a.i+1,b.i+1),b.xy]:[];
}
function chainRows(days){
 const rows=[];
 let last=null,stop=0;
 for(const day of days)for(const leg of day.legs?.length?day.legs:[day]){
  const stored=leg.routeMap;
  const source=stored||(leg.roadId&&(window.BAMCO_DATA?.roadCatalog||[]).find(d=>d.id===leg.roadId.replace(/:reverse$/,'')));
  const d=source||leg;
  const start=leg.origin||d.origin,finish=leg.destination||d.destination;
  const reversed=d.origin!==d.destination&&((d.destination&&d.destination===start)||(d.origin&&d.origin===finish)||
   (source&&!stored&&leg.roadId?.endsWith(':reverse')));
  const locate=(name,point)=>validXY(point)?point:coords[name]||window.BAMCO_ROUTE_BANK_TOOLS?.knownPoint?.(name);
  let path=Array.isArray(d.mapPoints)&&d.mapPoints.length?d.mapPoints:
   [locate(d.origin||start,d.originPoint),locate(d.destination||finish,d.destinationPoint)];
  if(reversed)path=path.slice().reverse();
  // Never connect through a missing intermediate stop. Do not invent a
  // circuit when the bank only records a city's center.
  if((!stored&&d.active===false)||path.length<2||!path.every(validXY)||!pointAt(path,.5))path=[];
  const partial=leg.routeId!=='urban'&&leg.offset!=null&&leg.roadKm>0;
  const gap=Boolean(last&&last.finish!==start);
  const from=(!last||gap)?++stop:last.to;
  const item={day,leg,start,finish,path,partial,gap,from,to:++stop,index:rows.length};
  item.display=visiblePath(item,path);
  rows.push(item);last=item;
 }
 return rows;
}
function chainHtml(input){
 const programme=Array.isArray(input),days=programme?input:[input],id='drive-chain-'+(++chainId);
 queueMicrotask(()=>{const root=document.getElementById(id);if(root)mountChain(root,days,programme)});
 return '<section id="'+id+'" class="drive-chain" data-no-translate></section>';
}
function chainMarkup(days,rows,programme){
 const w=chainWord,n=chainNumber;
 const km=value=>'<bdi>'+n(value)+' '+w('km')+'</bdi>';
 const title=programme?w('title'):w('daily')+' '+n(days[0].day);
 const total=days.reduce((a,d)=>a+Number(d.km),0),types=[...new Set(rows.map(r=>r.leg.routeId))];
 const color=key=>routeColors[key]||'#356653';
 const legend=types.map(key=>'<span style="--segment:'+color(key)+'">'+esc(w(key))+'</span>').join('');
 const details=rows.map(({day,leg,start,finish,index,gap,from,to,display},i)=>{
  const segment=color(leg.routeId);
  const firstInDay=day!==rows[i-1]?.day;
  const caption=start===finish&&leg.routeId==='urban'?w('loop'):w(leg.routeId);
  return (programme&&firstInDay?'<li class="dc-day"><b>'+w('day')+' '+n(day.day)+'</b>'+km(day.km)+'</li>':'')+
   '<li><button type="button" class="dc-part" data-dc-index="'+index+'" aria-pressed="false" style="--segment:'+segment+'"'+(!display.length?' disabled':'')+'>'+
    '<span class="dc-caption">'+(gap?w('gap')+' · ':'')+esc(caption)+'</span>'+km(leg.km)+
    '<span class="dc-path"><i>'+n(from)+'</i><bdi>'+esc(chainName(start))+'</bdi>'+
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12h19m-7-7 7 7-7 7"/></svg>'+
    '<bdi>'+esc(chainName(finish))+'</bdi><i>'+n(to)+'</i></span>'+
    (!display.length?'<small>'+w('missing')+'</small>':'')+'</button></li>';
 }).join('');
 const fit='<button type="button" class="dc-fit" disabled><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>'+w('fit')+'</button>';
 return '<header><h3>'+title+'</h3>'+fit+'</header><div class="dc-legend">'+legend+'</div>'+
  '<div class="dc-columns"><div class="dc-map" role="region" aria-label="'+title+'"></div>'+
  '<aside><ol>'+details+'</ol><div class="dc-total"><strong>'+(programme?w('overall'):w('total'))+'</strong>'+km(total)+'</div>'+
  (!programme&&days[0].cum!=null?'<div class="dc-total dc-cum">'+w('cumulative')+km(days[0].cum)+'</div>':'')+
  '</aside></div><p role="status">'+w('approx')+(rows.some(r=>r.partial)?' · '+w('partial'):'')+'</p>';
}
// Display stored geometry first. Only the daily map asks the same road router
// as the bank for more detail. The full-program view uses the saved points.
const chainRoadCache=new Map();
async function streetPath(row,signal){
 if(row.leg.routeId==='offroad'||row.path.length<2||row.path.length>64)return null;
 const path=row.path.map(p=>p.join(',')).join(';');
 if(chainRoadCache.has(path))return chainRoadCache.get(path);
 const response=await fetch('https://router.project-osrm.org/route/v1/driving/'+path+'?overview=full&steps=false&geometries=geojson',{signal});
 if(!response.ok)return null;
 const result=await response.json(),route=result.routes?.[0],line=route?.geometry?.coordinates;
 if(result.code!=='Ok'||!Array.isArray(line)||line.length<2||!line.every(validXY)||!pointAt(line,.5))return null;
 const reference=Number(row.leg.roadKm||row.leg.km);
 if(reference>0&&route.distance>Math.max(reference*3000,reference*1000+25000))return null;
 if(kmBetween(line[0],row.path[0])>1||kmBetween(line.at(-1),row.path.at(-1))>1)return null;
 if(chainRoadCache.size>=64)chainRoadCache.delete(chainRoadCache.keys().next().value);
 chainRoadCache.set(path,line);return line;
}
async function mountChain(root,days,programme){
 const rows=chainRows(days),w=chainWord,n=chainNumber;
 root.innerHTML=chainMarkup(days,rows,programme);
 const canvas=root.querySelector('.dc-map'),fit=root.querySelector('.dc-fit'),list=root.querySelector('ol');
 const buttons=[...list.querySelectorAll('button[data-dc-index]')];
 if(!rows.some(r=>r.display.length)){canvas.textContent=w('missing');return}
 let view,layer,resize,selection=-1,disposed=false;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 function destroy(){
  if(disposed)return;disposed=true;clearTimeout(timer);controller.abort();detached.disconnect();
  document.removeEventListener('bamco:language',refresh);resize?.disconnect();view?.remove();
 }
 function refresh(){destroy();if(root.isConnected)mountChain(root,days,programme)}
 const detached=new MutationObserver(()=>{if(!root.isConnected||!canvas.isConnected)destroy()});
 detached.observe(document.body,{childList:true,subtree:true});
 document.addEventListener('bamco:language',refresh);
 function focus(index){
  if(disposed)return;
  selection=index;
  for(const [i,b] of buttons.entries())b.setAttribute('aria-pressed',String(i===index));
  draw(true);
 }
 function draw(fitBounds){
  layer.clearLayers();
  const bounds=[],pins=new Map(),arrows=new Set(),selected=rows[selection];
  function pin(xy,name,position){
   const key=xy.map(v=>v.toFixed(5)).join(',');
   if(!pins.has(key))pins.set(key,{xy,name,stops:new Set()});
   pins.get(key).stops.add(position);
  }
  for(const item of rows){
   const {display,line,start,finish,index,from,to,leg}=item;
   if(!display.length)continue;
   const path=(line||display).map(latLng),active=!selected||selected===item;
   if(active){
    for(const point of path)bounds.push(point);
    pin((line||display)[0],start,from);pin((line||display).at(-1),finish,to);
   }
   const color=routeColors[leg.routeId]||'#356653';
   if(!active)continue;
   const pathId=path.map(p=>p.join(',')).join(';');
   // A repeated traversal is still numbered in the list and at its stops,
   // but identical lines and arrows are drawn once.
   if(arrows.has(pathId))continue;
   arrows.add(pathId);
   const track=window.L.polyline(path,{color,weight:programme&&!selected?4:6,opacity:.88,
    dashArray:line||leg.routeId==='offroad'?null:'9 6',lineCap:'round'}).addTo(layer);
   const detail=n(from)+' · '+chainName(start)+' / '+n(to)+' · '+chainName(finish)+' · '+n(leg.km)+' '+w('km');
   track.bindTooltip(esc(detail),{sticky:true});track.on('click',()=>{
    focus(index);buttons[index]?.scrollIntoView?.({block:'nearest'});
   });
   // Offset the chevron from the midpoint so that the opposite direction
   // gets a distinct arrow even on identical return geometry.
   const arrow=pointAt(line||display,0.38);
   if(arrow&&(!programme||selected)){
    const icon=window.L.divIcon({className:'dc-direction',
     html:'<svg aria-hidden="true" viewBox="0 0 22 22" style="transform:rotate('+arrow.bearing+'deg);color:'+color+'"><path fill="currentColor" stroke="#fff" stroke-width="2" d="M3 2 20 11 3 20 7 11Z"/></svg>',
     iconSize:[22,22],iconAnchor:[11,11]});
    window.L.marker(latLng(arrow.xy),{icon,keyboard:false,interactive:false,zIndexOffset:-500}).addTo(layer);
   }
  }
  const last=rows.at(-1).to;
  for(const {xy,name,stops} of pins.values()){
   const numbers=[...stops].map(n),title=chainName(name)+' · '+numbers.join(' / ');
   const caption=numbers.length>4?numbers[0]+' … '+numbers.at(-1):numbers.join(' / ');
   const kind=stops.has(1)?' dc-first':stops.has(last)?' dc-last':'';
   const icon=window.L.divIcon({className:'dc-pin'+kind,html:'<span dir="ltr">'+esc(caption)+'</span>',iconSize:[30,30],iconAnchor:[15,15]});
   const marker=window.L.marker(latLng(xy),{icon,keyboard:true,title,alt:title}).addTo(layer);
   marker.bindTooltip(esc(title),{direction:'top',offset:[0,-15]});
   marker.bindPopup(esc(title));
  }
  if(bounds.length&&fitBounds)view.fitBounds(window.L.latLngBounds(bounds),{padding:[46,40],maxZoom:14,animate:false});
 }
 try{
  await leaflet();if(disposed||!root.isConnected)return;
  const L=window.L;
  view=L.map(canvas,{scrollWheelZoom:false,zoomSnap:.5,zoomAnimation:false,markerZoomAnimation:false});
  window.BAMCO_ROUTE_BANK_TOOLS?.localizeMap?.(view,chainLocale());
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'+(programme?'':' · OSRM')}).addTo(view);
  layer=L.layerGroup().addTo(view);
  fit.disabled=false;fit.onclick=()=>focus(-1);
  buttons.forEach((b,index)=>{b.onclick=()=>focus(selection===index?-1:index)});
  draw(true);
  if(typeof ResizeObserver==='function'){
   resize=new ResizeObserver(()=>{if(!disposed)view.invalidateSize()});resize.observe(canvas);
  }
  if(!programme){
   // Preserve the saved order even while requests settle, with no route
   // drawn across missing points or detached maps.
   for(const row of rows){
    if(controller.signal.aborted||disposed)break;
    const line=await streetPath(row,controller.signal).catch(()=>null);
    if(disposed||!root.isConnected)return;
    if(line)row.line=visiblePath(row,line);
   }
   if(!disposed&&rows.some(r=>r.line))draw(false);
  }
 }catch{
  if(disposed||!root.isConnected)return;
  destroy();canvas.textContent=w('noMap');
  const retry=document.createElement('button');retry.type='button';retry.textContent=w('retry');
  retry.onclick=refresh;canvas.append(retry);
 }finally{clearTimeout(timer)}
}

window.BAMCO_ROUTE_MAP={chainHtml,bankHtml,bankDriveHtml,html,driveHtml,points,coords,mount,trim,last:null};
})();
