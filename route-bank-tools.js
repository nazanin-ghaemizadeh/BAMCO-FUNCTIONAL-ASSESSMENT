(function(root){
'use strict';
const localized=(s,lang)=>lang==='fa'?s:root.BAMCO_BANKS?.translation?.(s,lang)??root.BAMCO_I18N?.text?.(s,lang)??s;
const palette={urban:{color:'#367f6a',fill:'#edf8f1'},rural:{color:'#476c96',fill:'#edf4fc'},hot:{color:'#b96b19',fill:'#fff3e2'},mountain:{color:'#8065a0',fill:'#f4eefb'},offroad:{color:'#926c44',fill:'#f8f1e8'}};
const labels={fa:{title:'بانک مسیرها',routes:'همه مسیرها',summary:'خلاصه مسیرها',no:'ردیف',name:'نام مسیر',type:'نوع مسیر',origin:'مبدأ',destination:'مقصد',km:'مسافت مرجع (کیلومتر)',direction:'جهت حرکت',status:'وضعیت',notes:'مسیر عبوری',both:'دوطرفه',one:'یک‌طرفه',active:'فعال',inactive:'غیرفعال',all:'کل نتایج فیلترشده',selected:'مسیرهای انتخاب‌شده',count:'تعداد مسیر',cities:'شهرهای مبدأ و مقصد',map:'نقشه مسیرها',overview:'اتصال مستقیم مبدأ و مقصد مسیرها.',missing:'موقعیت مشخص نشده',unselected:'شهرهای خارج از انتخاب فعلی',fit:'نمای ایران',retry:'تلاش مجدد',mapError:'نقشه بارگیری نشد.',show:'مسیریابی در گوگل مپ'},en:{title:'Route bank',routes:'Routes',summary:'Route summary',no:'No.',name:'Route name',type:'Route type',origin:'Origin',destination:'Destination',km:'Reference distance (km)',direction:'Direction',status:'Status',notes:'Waypoints and notes',both:'Both directions',one:'One way',active:'Active',inactive:'Inactive',all:'All filtered routes',selected:'Selected routes',count:'Routes',cities:'Origin / destination cities',map:'Route map',overview:'Straight connections between route origins and destinations.',missing:'Location not defined',unselected:'Cities outside the current selection',fit:'Show Iran',retry:'Retry',mapError:'Map could not load.',show:'Directions in Google Maps'},zh:{title:'路线库',routes:'路线',summary:'路线汇总',no:'序号',name:'路线名称',type:'路线类型',origin:'起点',destination:'终点',km:'参考距离（公里）',direction:'方向',status:'状态',notes:'途经地点及备注',both:'双向',one:'单向',active:'启用',inactive:'停用',all:'全部筛选路线',selected:'所选路线',count:'路线数量',cities:'起点及终点城市',map:'路线地图',overview:'路线起点与终点的直线连接。',missing:'位置未定义',unselected:'当前选择以外的城市',fit:'查看伊朗',retry:'重试',mapError:'无法加载地图。',show:'在谷歌地图中查看路线'}};
const names={urban:['شهری','Urban','城市'],rural:['برون‌شهری','Interurban','城际'],hot:['گرمسیری','Hot climate','高温'],mountain:['کوهستانی','Mountain','山区'],offroad:['خارج‌جاده / خاکی','Off-road','越野']};
const langIndex={fa:0,en:1,zh:2};
const unit={fa:'مسیر',en:'routes',zh:'条路线'};
const normalize=s=>String(s||'').trim().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c\u200e\u200f]+/g,'');
function locate(records,coords){
 const lookup=new Map(Object.entries(coords).map(([name,point])=>[normalize(name),point]));
 return records.map(row=>{const d=row.definition,a=validPoint(d.originPoint)?d.originPoint:lookup.get(normalize(d.origin)),b=validPoint(d.destinationPoint)?d.destinationPoint:lookup.get(normalize(d.destination));return {row,a,b,missing:[!a&&d.origin,!b&&d.destination].filter(Boolean)}});
}
const asset=p=>root.BAMCO_RELEASE?.asset(p)||p;
const pending=new Map();
function script(src,ready){
 if(ready())return Promise.resolve();if(pending.has(src))return pending.get(src);
 const task=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=asset(src);s.onload=()=>ready()?resolve():reject(Error('Library unavailable'));s.onerror=()=>{s.remove();reject(Error('Library unavailable'))};document.head.append(s)}).catch(e=>{pending.delete(src);throw e});pending.set(src,task);return task;
}
let geography;
function loadGeography(){return geography??=(Promise.all(['iran-boundary','route-cities'].map(name=>fetch(asset('./assets/'+name+'.json')).then(r=>{if(!r.ok)throw Error('Map data');return r.json()}))).catch(e=>{geography=null;throw e}))}
// Shared online city resolution for distance calculation and map markers.
let distanceCities;const distanceCache=new Map(),cityCache=new Map();
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=44&&p[0]<=64&&p[1]>=24&&p[1]<=40;
try{for(const [key,point] of Object.entries(JSON.parse(root.localStorage?.getItem('bamco-route-cities-v1')||'{}')))if(validPoint(point))cityCache.set(key,point)}catch{}
function rememberCity(name,point){cityCache.set(normalize(name),point);try{root.localStorage?.setItem('bamco-route-cities-v1',JSON.stringify(Object.fromEntries([...cityCache].slice(-500))))}catch{}return point}
function knownPoint(name){return cityCache.get(normalize(name))}
async function cityReference(){
 distanceCities??=fetch(asset('./assets/route-cities.json')).then(r=>{if(!r.ok)throw Error('distanceUnavailable');return r.json()}).catch(e=>{distanceCities=null;throw e});
 const coords=await distanceCities;for(const [name,point]of Object.entries(coords))if(!cityCache.has(normalize(name)))cityCache.set(normalize(name),point);return coords;
}
async function requestJSON(url,{signal,timeout=20000}={}){
 if(signal?.aborted)throw Error('aborted');
 const controller=new AbortController(),abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,timeout);
 try{const r=await fetch(url,{signal:controller.signal});if(!r.ok)throw Error('distanceUnavailable');return await r.json()}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
async function resolveCity(name,{signal}={}){
 if(signal?.aborted)throw Error('aborted');if(!normalize(name))throw Error('missingCities');
 await cityReference();if(signal?.aborted)throw Error('aborted');if(knownPoint(name))return knownPoint(name);
 const url='https://photon.komoot.io/api/?'+new URLSearchParams({q:name.trim(),bbox:'44,24,64,40',limit:'10'});
 const data=await requestJSON(url,{signal,timeout:15000});if(signal?.aborted)throw Error('aborted');
 const candidates=(data.features||[]).filter(f=>f.properties?.countrycode==='IR'&&['city','town','village','hamlet'].includes(f.properties?.osm_value)&&validPoint(f.geometry?.coordinates));
 const exact=candidates.filter(f=>normalize(f.properties.name)===normalize(name));
 const matches=exact.length?exact:candidates;
 // Do not silently choose a province, road or an ambiguous same-name settlement.
 if(matches.length!==1)throw Error(matches.length?'ambiguousCity':'unknownCity');
 return rememberCity(name,matches[0].geometry.coordinates);
}
async function resolveMapCoordinates(records,coords,{signal}={}){
 const result={...coords};for(const [name,point]of cityCache)result[name]=point;
 const missing=[...new Set(locate(records,result).flatMap(x=>x.missing))];
 for(const name of missing){if(signal?.aborted)break;try{result[name]=await resolveCity(name,{signal})}catch{}}
 return result;
}
// Distances use the road network, never a straight-line estimate.
async function roadDistance(origin,destination,{signal}={}){
 const aName=normalize(origin),bName=normalize(destination);
 if(signal?.aborted)throw Error('aborted');if(!aName||!bName)throw Error('missingCities');if(aName===bName)throw Error('sameCity');
 const a=await resolveCity(origin,{signal}),b=await resolveCity(destination,{signal});if(signal?.aborted)throw Error('aborted');
 const path=a.join(',')+';'+b.join(',');if(distanceCache.has(path))return distanceCache.get(path);
 const data=await requestJSON('https://router.project-osrm.org/route/v1/driving/'+path+'?overview=false&steps=false',{signal});
 const meters=data.routes?.[0]?.distance;if(data.code!=='Ok'||!Number.isFinite(meters)||meters<=0||meters>200000000)throw Error('distanceUnavailable');
 const km=Math.round(meters/1000*1000)/1000;distanceCache.set(path,km);return km;
}
function node(tag,text='',cls=''){const e=document.createElement(tag);e.textContent=text;e.className=cls;return e}
// Leaflet creates the title and accessibility labels after the map is mounted.
function labelControls(host,language){
 const [zoomIn,zoomOut,close,credit]={
  fa:['بزرگ‌نمایی','کوچک‌نمایی','بستن','کتابخانه جاوااسکریپت برای نقشه‌های تعاملی'],
  en:['Zoom in','Zoom out','Close popup','A JavaScript library for interactive maps'],
  zh:['放大','缩小','关闭弹窗','交互式地图 JavaScript 库']
 }[language]||[];
 if(!host||!zoomIn)return;
 for(const [selector,label] of [['.leaflet-control-zoom-in',zoomIn],['.leaflet-control-zoom-out',zoomOut]]){
  const control=host.querySelector(selector);
  if(control){control.title=label;control.setAttribute('aria-label',label)}
 }
 host.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label',close);
 const leaflet=host.querySelector('.leaflet-control-attribution a[href="https://leafletjs.com"]');
 if(leaflet)leaflet.title=credit;
}
function localizeMap(map,language){
 if(typeof map?.getContainer!=='function')return;
 const update=()=>labelControls(map.getContainer(),root.BAMCO_I18N?.language||language);
 update();map.on?.('popupopen',update);
}
root.document?.addEventListener('bamco:language',event=>{
 root.document.querySelectorAll('.leaflet-container').forEach(host=>labelControls(host,event.detail.language));
});
function mountMap(host,records,{language='fa',enabledTypes=new Set(Object.keys(palette)),renderCard,onTypesChange=()=>{},fitRoutes=false}={}){
 const t=labels[language]||labels.fa,li=langIndex[language]??0,fmt=n=>n.toLocaleString(language==='fa'?'fa-IR':language);
 const ui={fa:{close:'بستن',previous:'قبلی',next:'بعدی',city:'مسیرهای',empty:'برای نمایش مسیرها، یک نوع مسیر را روشن کنید.',tiles:'نقشه زمینه در دسترس نیست؛ نمای ساده نمایش داده می‌شود.'},en:{close:'Close',previous:'Previous',next:'Next',city:'Routes at',empty:'Turn on a route type to display routes.',tiles:'Basemap unavailable; showing the simplified map.'},zh:{close:'关闭',previous:'上一条',next:'下一条',city:'路线：',empty:'请启用一种路线类型。',tiles:'底图不可用，正在显示简化地图。'}}[language]||{};
 const mapController=new AbortController();let map,disposed=false,resize,retriedCleanup,drawLayers=()=>{};
 const bar=node('div','','bank-map-heading'),heading=node('h2',t.map);
 const fit=node('button',fitRoutes?({fa:'نمای مسیر',en:'Fit route',zh:'适合路线'}[language]||'Fit route'):t.fit,'assessment-action');fit.type='button';fit.disabled=true;bar.append(heading,fit);
 const legend=node('div','','bank-map-legend');legend.setAttribute('role','group');legend.setAttribute('aria-label',t.type);
 const syncLegend=()=>{for(const button of legend.children)button.setAttribute('aria-pressed',String(enabledTypes.has(button.dataset.route)))};
 for(const [key,p]of Object.entries(palette)){
  const button=node('button','','bank-map-type');button.type='button';button.dataset.route=key;button.style.setProperty('--route-color',p.color);button.style.setProperty('--route-bg',p.fill);
  const illustration=node('span','','bank-map-type-icon');illustration.setAttribute('aria-hidden','true');illustration.innerHTML='<svg viewBox="0 0 96 96"><use href="./assets/route-types.svg?v=06b7be2620213e0f#'+key+'"></use></svg>';
  button.append(illustration,node('span',names[key][li]));button.onclick=()=>{enabledTypes.has(key)?enabledTypes.delete(key):enabledTypes.add(key);syncLegend();drawLayers();onTypesChange()};legend.append(button);
 }
 syncLegend();
 const canvas=node('div','','bank-map-canvas');canvas.setAttribute('aria-label',t.map);canvas.setAttribute('role','region');canvas.tabIndex=0;
 const caption=node('p',t.overview,'bank-map-caption'),status=node('div','','bank-map-status');status.setAttribute('role','status');
 host.replaceChildren(bar,legend,canvas,caption,status);
 const cleanup=()=>{disposed=true;mapController.abort();retriedCleanup?.();resize?.disconnect();if(map){map.remove();map=null}};
 (async()=>{
  try{
   if(!document.querySelector('[data-bank-leaflet]')){const css=document.createElement('link');css.rel='stylesheet';css.href=asset('./vendor/leaflet-1.9.4.css');css.dataset.bankLeaflet='';document.head.append(css)}
   const [[boundary,reference]]=await Promise.all([loadGeography(),script('./vendor/leaflet-1.9.4.js',()=>root.L)]);
   if(disposed||!host.isConnected)return;
   let coords={...reference};
   const L=root.L;map=L.map(canvas,{scrollWheelZoom:false,minZoom:3,maxZoom:14,zoomSnap:.5,attributionControl:true}).setView([32.4,53.7],5);
   localizeMap(map,language);
   map.attributionControl.setPrefix(false);
   const country=L.geoJSON(boundary,{style:{color:'#598d7d',weight:1.7,fillColor:'#f5faf6',fillOpacity:.07},interactive:false}).addTo(map);
   map.attributionControl.addAttribution('<a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">Natural Earth</a>');
   const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'}).addTo(map);
   let loadedTiles=0;tiles.on('tileload',()=>{loadedTiles++;country.setStyle({fillOpacity:.07});canvas.classList.remove('is-basemap-unavailable');canvas.removeAttribute('title')});tiles.on('tileerror',()=>{if(!loadedTiles){country.setStyle({fillOpacity:1});canvas.classList.add('is-basemap-unavailable');canvas.title=ui.tiles}});
   const reset=()=>{const points=fitRoutes?locate(records,coords).flatMap(item=>[item.a,item.b].filter(Boolean).map(p=>[p[1],p[0]])):[];map?.fitBounds(points.length?L.latLngBounds(points):country.getBounds(),{padding:[35,35],maxZoom:11,animate:false})};fit.disabled=false;fit.onclick=reset;
   const routeLayer=L.layerGroup().addTo(map),markerLayer=L.layerGroup().addTo(map);let routeLines=[];
   const highlight=id=>{for(const item of routeLines)item.line.setStyle({weight:item.id===id?5:2.6,opacity:!id?item.opacity:item.id===id?1:.18})};
   const popupFor=(rows,name)=>{
    const container=node('div','','bank-route-popup'),body=node('div','','bank-route-popup-body');let index=0;
    const nav=node('div','','bank-route-popup-nav'),previous=node('button',ui.previous,'assessment-action'),next=node('button',ui.next,'assessment-action'),position=node('span');previous.type=next.type='button';
    const head=node('div','','bank-route-popup-head'),close=node('button',ui.close,'bank-route-popup-close');close.type='button';close.onclick=()=>map.closePopup();head.append(node('div',name?ui.city+' '+name:'','bank-route-popup-city'),close);container.append(head);
    const update=()=>{body.replaceChildren(renderCard?renderCard(rows[index]):node('article',rows[index].definition.name,'bank-card'));highlight(rows[index].id);previous.disabled=index===0;next.disabled=index===rows.length-1;position.textContent=fmt(index+1)+' / '+fmt(rows.length)};
    previous.onclick=()=>{index--;update();map.getPopup?.()?.update()};next.onclick=()=>{index++;update();map.getPopup?.()?.update()};nav.append(previous,position,next);container.append(body);if(rows.length>1)container.append(nav);update();return container;
   };
   const openCards=(rows,name,point)=>{map.closePopup();L.popup({className:'bank-route-map-popup',closeButton:false,maxWidth:350,minWidth:260,maxHeight:470,autoPanPadding:[14,14]}).setLatLng(point).setContent(popupFor(rows,name)).openOn(map)};
   map.on('popupclose',()=>highlight(null));
   drawLayers=()=>{
    if(!map||disposed)return;map.closePopup();routeLayer.clearLayers();markerLayer.clearLayers();routeLines=[];status.replaceChildren();
    const visible=records.filter(r=>enabledTypes.has(r.definition.routeId)),located=locate(visible,coords),endpoints=new Map();
    if(!enabledTypes.size)status.append(node('p',ui.empty,'bank-map-empty'));
    for(const {row,a,b}of located){
     const d=row.definition,p=palette[d.routeId]||palette.rural;
     if(a&&b&&a.join(',')!==b.join(',')){
      // The overview shows the connection between city pins as one straight segment.
      const connection=[[a[1],a[0]],[b[1],b[0]]];
      const opacity=d.active ? .75 : .4;
      L.polyline(connection,{color:'#fff',weight:5.5,opacity:.8,interactive:false}).addTo(routeLayer);
      const line=L.polyline(connection,{color:p.color,weight:2.6,opacity,dashArray:d.routeId==='offroad'?'5 5':null}).addTo(routeLayer);
      line.bindTooltip(node('span',localized(d.name,language)),{sticky:true});line.on('click',event=>openCards([row],null,event.latlng));routeLines.push({id:row.id,line,opacity});
     }
     for(const [name,point]of [[d.origin,a],[d.destination,b]])if(point){const key=point.join(',');if(!endpoints.has(key))endpoints.set(key,{point,name,rows:new Map()});endpoints.get(key).rows.set(row.id,row)}
    }
    for(const {point,name:cityName,rows}of endpoints.values()){
     const name=localized(cityName,language);
     const related=[...rows.values()],types=[...new Set(related.map(r=>r.definition.routeId))],color=types.length===1?(palette[types[0]]||palette.rural).color:'#286c54';
     const marker=L.marker([point[1],point[0]],{title:ui.city+' '+name,keyboard:true,icon:L.divIcon({className:'bank-map-pin',html:'<span style="--pin-color:'+color+'"></span>',iconSize:[22,22],iconAnchor:[11,11]})}).addTo(markerLayer);
     marker.getElement()?.setAttribute('role','button');marker.getElement()?.setAttribute('aria-label',ui.city+' '+name);
     marker.bindTooltip(node('span',name),{direction:'top',offset:[0,-8],className:'bank-city-label',permanent:visible.length<=10});marker.on('click',()=>openCards(related,name,[point[1],point[0]]));
    }
    const missing=located.filter(x=>x.missing.length);
    if(missing.length){const details=node('details','','bank-map-missing');details.append(node('summary',t.missing+' · '+fmt(missing.length)));for(const x of missing){const item=node('button',localized(x.row.definition.name,language),'assessment-action');item.type='button';item.onclick=()=>{const point=x.a||x.b;openCards([x.row],null,point?[point[1],point[0]]:map.getCenter())};details.append(item)}status.append(details)}
   };
   drawLayers();reset();
   if(locate(records,coords).some(item=>item.missing.length))resolveMapCoordinates(records,coords,{signal:mapController.signal}).then(resolved=>{if(!disposed){coords=resolved;drawLayers();if(fitRoutes)reset()}});
   resize=new ResizeObserver(()=>{if(map)map.invalidateSize()});resize.observe(canvas);
  }catch(error){if(disposed||!host.isConnected)return;console.warn('Route bank map:',error);canvas.textContent=t.mapError;const retry=node('button',t.retry,'assessment-action');retry.type='button';retry.onclick=()=>{cleanup();retriedCleanup=mountMap(host,records,{language,enabledTypes,renderCard,onTypesChange,fitRoutes})};status.replaceChildren(retry)}
 })();
 return cleanup;
}
// A single road preview shared by route editing and assessment days.
function routeStops(d){return Array.isArray(d.mapStops)&&d.mapStops.length>=2?d.mapStops:[d.origin,d.destination]}
async function resolveStop(name,{signal}={}){
 await cityReference();if(knownPoint(name))return knownPoint(name);
 const data=await requestJSON('https://photon.komoot.io/api/?'+new URLSearchParams({q:name,bbox:'44,24,64,40',limit:'10'}),{signal});
 const roadName=normalize(name.split('،')[0]),city=name.split('،').at(-1)?.trim(),center=knownPoint(city);
 const found=(data.features||[]).filter(f=>f.properties?.countrycode==='IR'&&validPoint(f.geometry?.coordinates)&&normalize(f.properties.name)===roadName&&(!center||Math.hypot(f.geometry.coordinates[0]-center[0],f.geometry.coordinates[1]-center[1])<.5));
 const unique=[...new Map(found.map(f=>[f.geometry.coordinates.join(','),f])).values()];
 if(unique.length!==1)throw Error('موقعیت دقیق «'+name+'» مشخص نیست؛ نقطه را روی نقشه تعیین کنید.');
 return rememberCity(name,unique[0].geometry.coordinates);
}
function mountRoute(host,d,{editable=false,onPoints=()=>{},language='fa',showDetails=true}={}){
 // The shared observer localizes source labels, including open maps on a language change.
 const fa=language==='fa'||!!root.BAMCO_I18N,controller=new AbortController(),number=n=>Number(n).toLocaleString(fa?'fa-IR':'en');
 let disposed=false,map,revision=0,markersLayer,pathLayer,routeController,routeTimer,resize,selected=-1,roadLine,ignoreMapClickUntil=0;
 let points=(d.mapPoints||[]).map((p,i)=>validPoint(p)?{point:[...p],name:d.mapStops?.[i]||''}:null).filter(Boolean),history=[];
 const canvas=node('div','','bank-single-map'),status=node('p','','bank-route-status'),info=node('p',localized(d.notes||'',language),'bank-route-description');
 info.dataset.translateExact='';
 status.setAttribute('role','status');canvas.style.cssText='height:'+ (editable?420:320)+'px;width:100%;border-radius:14px;min-height:260px;';
 const heading=node('h3',fa?(editable?'رسم مسیر روی نقشه':'نقشه مسیر'):(editable?'Draw route on map':'Route map'));
 const controls=node('div','','bank-route-map-controls'),counter=node('span','','bank-map-point-count');
 function action(label,fn){const b=node('button',label,'assessment-action');b.type='button';b.onclick=fn;controls.append(b);return b}
 let undo,remove,clear;
 if(editable){
  undo=action(fa?'برگرداندن':'Undo',()=>{const previous=history.pop();if(!previous)return;points=previous;selected=points.length-1;render()});
  remove=action(fa?'حذف نقطه':'Delete point',()=>{if(selected<0)return;remember();points.splice(selected,1);selected=Math.min(selected,points.length-1);render()});
  clear=action(fa?'رسم مجدد':'Redraw',()=>{if(!points.length)return;remember();points=[];selected=-1;render()});
 }
 const fit=action(fa?'نمای مسیر':'Fit route',()=>{if(points.length)fitPoints();else focusEndpoints()});fit.disabled=true;
 controls.append(counter);host.replaceChildren(heading,controls,canvas,...(showDetails?[status,...(d.notes?[info]:[])]:[]));
 const observer=new MutationObserver(()=>{if(!host.isConnected)cleanup()});observer.observe(document.body,{childList:true,subtree:true});
 function cleanup(){if(disposed)return;disposed=true;clearTimeout(routeTimer);routeController?.abort();controller.abort();observer.disconnect();resize?.disconnect();map?.remove();map=null;}
 cleanup.update=value=>{const previousKind=d.routeId;d={...d,...value};info.textContent=localized(d.notes||'',language);if(!map)return;if(previousKind!==d.routeId)render();else{paintMarkers();if(!points.length)focusEndpoints()}};
 function remember(){history.push(points.map(p=>({point:[...p.point],name:p.name})));if(history.length>64)history.shift()}
 function names(){return points.map((p,i)=>i===0?(d.origin||p.name||(fa?'مبدأ':'Start')):i===points.length-1?(d.destination||p.name||(fa?'مقصد':'End')):p.name||(fa?'نقطه ':'Point ')+number(i+1))}
 function updateControls(){if(editable){undo.disabled=!history.length;remove.disabled=selected<0;clear.disabled=!points.length}counter.textContent=number(points.length)+(fa?' نقطه':' points')}
 function paintMarkers(){
  markersLayer.clearLayers();const labels=names();
  points.forEach((entry,i)=>{
   const coincident=points.map((p,index)=>p.point.join(',')===entry.point.join(',')?index:-1).filter(index=>index>=0);
   const title=coincident.map(index=>number(index+1)).join(' / ')+' - '+labels[i],marker=root.L.marker([entry.point[1],entry.point[0]],{draggable:editable,keyboard:true,autoPanOnFocus:false,title,alt:title,zIndexOffset:editable&&selected===i?1000:0,bubblingMouseEvents:false,icon:root.L.divIcon({className:'bank-route-point'+(editable&&selected===i?' is-selected':''),html:'<span>'+number(i+1)+'</span>',iconSize:[30,30],iconAnchor:[15,15]})}).addTo(markersLayer);
   marker.bindTooltip(node('span',title));
   if(editable){
    marker.on('mousedown',event=>{if(event.originalEvent)root.L.DomEvent.preventDefault(event.originalEvent)});
    marker.on('click',event=>{if(event.originalEvent)root.L.DomEvent.stopPropagation(event.originalEvent);selected=coincident.length>1&&coincident.includes(selected)?coincident[(coincident.indexOf(selected)+1)%coincident.length]:i;queueMicrotask(()=>{if(!disposed){paintMarkers();updateControls()}})});
    marker.on('dragstart',()=>{remember();selected=i});
    marker.on('dragend',()=>{ignoreMapClickUntil=Date.now()+150;const location=marker.getLatLng(),value=[location.lng,location.lat];if(validPoint(value))entry.point=value;else history.pop();queueMicrotask(render)});
   }
  });
 }
 function fitPoints(){if(roadLine)map.fitBounds(roadLine.getBounds(),{padding:[30,30],maxZoom:14});else if(points.length)map.fitBounds(root.L.latLngBounds(points.map(p=>[p.point[1],p.point[0]])),{padding:[30,30],maxZoom:13})}
 async function focusEndpoints(){const origin=d.origin,destination=d.destination;try{await cityReference();if(disposed||points.length||origin!==d.origin||destination!==d.destination)return;const found=[knownPoint(origin),knownPoint(destination)].filter(validPoint);if(found.length)map.fitBounds(root.L.latLngBounds(found.map(p=>[p[1],p[0]])),{padding:[40,40],maxZoom:12})}catch{}}
 function render(){
  if(disposed||!map)return;const current=++revision;clearTimeout(routeTimer);routeController?.abort();pathLayer.clearLayers();roadLine=null;paintMarkers();updateControls();
  const coordinates=points.map(p=>[...p.point]);onPoints(coordinates,names());
  if(points.length<2){status.textContent=editable?'':(fa?'نقشه این مسیر هنوز رسم نشده است.':'This route has not been drawn yet.');return}
  const colour=palette[d.routeId]?.color||'#28765d';
  const outline=root.L.polyline(coordinates.map(p=>[p[1],p[0]]),{color:colour,weight:4,dashArray:d.routeId==='offroad'?null:'8 7'}).addTo(pathLayer);roadLine=outline;
  if(d.routeId==='offroad'){status.textContent=fa?'نمای تقریبی مسیر بر اساس نقاط انتخاب‌شده.':'Approximate route connecting the selected points.';return}
  status.textContent=fa?'در حال اتصال نقاط روی جاده…':'Connecting points along roads…';
  routeTimer=setTimeout(async()=>{
   routeController=new AbortController();const signal=routeController.signal;
   try{
    const path=coordinates.map(p=>p.join(',')).join(';'),body=await requestJSON('https://router.project-osrm.org/route/v1/driving/'+path+'?overview=full&geometries=geojson&steps=false',{signal,timeout:12000});
    if(disposed||current!==revision)return;const road=body.routes?.[0];if(body.code!=='Ok'||!road?.geometry?.coordinates?.length)throw Error('route');
    // A restricted road can make the router substitute a distant detour for the selected axis.
    const referenceKm=Number(d.km);
    if(Number.isFinite(referenceKm)&&referenceKm>0&&road.distance>Math.max(referenceKm*3000,referenceKm*1000+25000)){
     status.textContent=fa?'مسیر پیشنهادی مسیریاب با مسافت مرجع هم‌خوان نیست؛ اتصال نمایشی نقاط نشان داده می‌شود.':'The routed distance differs substantially from the reference; showing the selected point connections.';
     return;
    }
    pathLayer.removeLayer(outline);roadLine=root.L.polyline(road.geometry.coordinates.map(p=>[p[1],p[0]]),{color:colour,weight:5}).addTo(pathLayer);
    const km=(road.distance/1000).toLocaleString(fa?'fa-IR':'en',{maximumFractionDigits:1});
    status.textContent=fa?'طول مسیر پیشنهادی روی نقشه: '+km+' کیلومتر · نمای تقریبی':'Suggested road distance: '+km+' km · Approximate route';
   }catch{if(!disposed&&current===revision)status.textContent=fa?'اتصال نمایشی نقاط؛ مسیریاب جاده‌ای در دسترس نیست.':'Selected points are connected; road routing is unavailable.'}
  },250);
 }
 (async()=>{try{
  if(!document.querySelector('[data-bank-leaflet]')){const css=node('link');css.rel='stylesheet';css.href=asset('./vendor/leaflet-1.9.4.css');css.dataset.bankLeaflet='';document.head.append(css)}
  await script('./vendor/leaflet-1.9.4.js',()=>root.L);if(disposed)return;
  map=root.L.map(canvas,{doubleClickZoom:!editable,zoomAnimation:!editable,markerZoomAnimation:!editable,maxBounds:[[24,44],[40,64]],maxBoundsViscosity:.8}).setView([32,54],5);root.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap · OSRM'}).addTo(map);
  localizeMap(map,language);
  if(editable)canvas.addEventListener('pointerdown',()=>canvas.focus({preventScroll:true}),{capture:true});
  pathLayer=root.L.layerGroup().addTo(map);markersLayer=root.L.layerGroup().addTo(map);fit.disabled=false;
  if(editable)map.on('click',event=>{
   const value=[event.latlng.lng,event.latlng.lat];if(Date.now()<ignoreMapClickUntil||!validPoint(value))return;
   if(points.length>=64){(showDetails?status:counter).textContent=fa?'برای این مسیر حداکثر ۶۴ نقطه می‌توانید انتخاب کنید.':'A route can contain up to 64 points.';return}
   remember();const index=selected<0?points.length:selected+1;points.splice(index,0,{point:value,name:''});selected=index;render();
  });
  if(!editable&&!points.length){for(const name of routeStops(d).filter(Boolean)){try{points.push({point:await resolveStop(name,{signal:controller.signal}),name})}catch{}}}
  if(disposed)return;selected=points.length-1;render();if(points.length)fitPoints();else focusEndpoints();
  if(typeof ResizeObserver==='function'){resize=new ResizeObserver(()=>map?.invalidateSize());resize.observe(canvas)}
 }catch{if(!disposed)(showDetails?status:canvas).textContent=fa?'نقشه بارگیری نشد.':'Map unavailable.'}})();
 return cleanup;
}

function excelFonts(){
 return typeof module==='object'&&module.exports?require('./excel-fonts.js'):root.BAMCO_EXCEL_FONTS;
}
function buildWorkbook(Excel,records,{language='fa',now=new Date()}={}){
 const categoryOrder=['urban','rural','hot','mountain','offroad'];records=[...records].sort((a,b)=>categoryOrder.indexOf(a.definition.routeId)-categoryOrder.indexOf(b.definition.routeId)||(a.definition.importOrder??Infinity)-(b.definition.importOrder??Infinity));
 const t=labels[language]||labels.fa,li=langIndex[language]??0,rtl=language==='fa',font=excelFonts().faces[language];
 const book=new Excel.Workbook();book.creator='BAMCO';book.created=now;book.modified=now;
 const sheet=book.addWorksheet(t.routes,{views:[{rightToLeft:rtl,state:'frozen',ySplit:2}],pageSetup:{paperSize:8,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:2'}});
 const widths=[6.5,17.5,12.375,9.375,13,17.75,11.625,10,69.875];sheet.columns=widths.map(width=>({width}));
 const title=(s,heading,last)=>{s.mergeCells(1,1,1,last);s.getCell(1,1).value=heading;s.getCell(1,1).font={name:font,size:22,bold:true,color:{argb:'FFFFFFFF'}};s.getCell(1,1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF1D584A'}};s.getCell(1,1).alignment={horizontal:'center',vertical:'middle'};s.getRow(1).height=42};
 title(sheet,rtl?'بانک نهایی مسیرهای آزمون خودرو':t.title,9);
 const headers=['no','name','type','origin','destination','km','direction','status','notes'].map(k=>t[k]);
 const data=records.map((r,i)=>{const d=r.definition;return [i+1,localized(d.name,language),names[d.routeId]?.[li]||d.routeId,localized(d.origin,language),localized(d.destination,language),typeof d.km==='number'?d.km:null,d.bidirectional?t.both:t.one,d.active?t.active:t.inactive,localized(d.notes||'',language)]});
 sheet.addTable({name:'Routes',ref:'A2',headerRow:true,totalsRow:false,style:{theme:'TableStyleMedium4',showRowStripes:false},columns:headers.map(name=>({name,filterButton:true})),rows:data});
 function styleRow(row,{header=false,fill='FFFFFF',color='254C3E'}={}){row.eachCell({includeEmpty:true},cell=>{cell.font={name:font,size:12,bold:header,color:{argb:'FF'+(header?'FFFFFF':color)}};cell.alignment={horizontal:'center',vertical:'middle',wrapText:true,readingOrder:rtl?'rtl':'ltr'};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+(header?'317A65':fill)}};cell.border=Object.fromEntries(['top','bottom','left','right'].map(k=>[k,{style:'thin',color:{argb:'FFD5E4DC'}}]))})}
 styleRow(sheet.getRow(2),{header:true});sheet.getRow(2).height=30;
 records.forEach((r,i)=>{const d=r.definition,row=sheet.getRow(i+3),p=palette[d.routeId]||palette.rural;styleRow(row,{fill:p.fill.slice(1),color:p.color.slice(1)});row.height=Math.min(409,Math.max(54,...data[i].map((v,j)=>Math.ceil(String(v??'').length/(widths[j]*1.15))*18+14)));row.getCell(3).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+p.fill.slice(1)}};row.getCell(3).font={name:font,size:12,bold:true,color:{argb:'FF'+p.color.slice(1)}};row.getCell(6).numFmt='#,##0.###';row.getCell(8).font={name:font,size:12,bold:true,color:{argb:d.active?'FF26704F':'FF886B8D'}};row.getCell(9).alignment={horizontal:rtl?'right':'left',vertical:'middle',wrapText:true}});
 sheet.autoFilter={from:'A2',to:'I'+Math.max(2,records.length+2)};sheet.pageSetup.printArea='A1:I'+Math.max(2,records.length+2);
 const summary=book.addWorksheet(t.summary,{views:[{rightToLeft:rtl}],pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:1}});summary.columns=[{width:40},{width:8.875},{width:8},{width:10},{width:17}];title(summary,t.summary,5);
 summary.addRow([t.type,t.count,t.active,t.inactive,rtl?'مجموع کیلومتر':language==='zh'?'总里程（公里）':'Total km']);styleRow(summary.getRow(2),{header:true});summary.getRow(2).height=30;
 for(const id of categoryOrder){const p=palette[id],rs=records.filter(r=>r.definition.routeId===id),row=summary.addRow([names[id][li],rs.length,rs.filter(r=>r.definition.active).length,rs.filter(r=>!r.definition.active).length,rs.reduce((sum,r)=>sum+Number(r.definition.km||0),0)]);styleRow(row,{fill:p.fill.slice(1),color:p.color.slice(1)});row.height=30}
 const total=summary.addRow([rtl?'تعداد کل مسیر':t.count,records.length,records.filter(r=>r.definition.active).length,records.filter(r=>!r.definition.active).length,records.reduce((sum,r)=>sum+Number(r.definition.km||0),0)]);styleRow(total,{header:true});total.height=30;
 const cityRow=summary.addRow([rtl?'تعداد نقاط یکتای مبدأ و مقصد':t.cities,new Set(records.flatMap(r=>[r.definition.origin,r.definition.destination]).map(normalize)).size]);summary.mergeCells('B9:E9');styleRow(cityRow);cityRow.height=34;

 return excelFonts().apply(book,language);
}
async function downloadExcel(records,options){
 await script('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',()=>root.ExcelJS);
 const book=buildWorkbook(root.ExcelJS,records,options),buffer=await book.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
 const a=node('a');a.href=url;a.download='BAMCO-routes-'+new Date().toISOString().slice(0,10)+'.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function buildDriveWorkbook(Excel,days,{now=new Date(),language='fa'}={}){
 const li=langIndex[language]??0,rtl=li===0,font=excelFonts().faces[language]||excelFonts().faces.fa;
 const t=(fa,en,zh)=>[fa,en,zh][li];
 const records=days.flatMap((day,index)=>{
  const legs=day.legs?.length?day.legs:[day];
  return legs.map((leg,i)=>({...leg,day:index+1,first:i===0,last:i===legs.length-1}));
 });
 if(!records.length||records.some(leg=>!leg.route||!Number.isFinite(leg.km)||leg.km<=0))throw Error('Invalid driving program');
 const book=new Excel.Workbook();book.creator='BAMCO';book.created=now;book.modified=now;book.calcProperties.fullCalcOnLoad=true;
 const sheet=book.addWorksheet(t('برنامه قابلیت رانندگی','Drivability plan','驾驶性试验计划'),{
  properties:{tabColor:{argb:'FF216451'}},
  views:[{rightToLeft:rtl,state:'frozen',ySplit:2,showGridLines:false,zoomScale:85}],
  pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:2',horizontalCentered:true,
   margins:{left:.25,right:.25,top:.4,bottom:.4,header:.15,footer:.15}}
 });
 const widths=[11,39,24,18,22,25,26];sheet.columns=widths.map(width=>({width}));
 const headers=t(['روز','مسیر','نوع جاده','نوع پیمایش','پیمایش (کیلومتر)','جمع روز (کیلومتر)','پیمایش تجمعی (کیلومتر)'],
   ['Day','Route','Road type','Trip type','Distance (km)','Daily total (km)','Cumulative (km)'],
   ['天数','路线','道路类型','行程类型','里程（公里）','当日合计（公里）','累计里程（公里）']);
 const format=rtl?'[$-3020429]':'';
 const metric=value=>format+(Number.isInteger(value)?'#,##0':'#,##0.0##');
 const rounded=n=>Math.round(n*1000)/1000;
 const last=records.length+3,end=last-1;
 const dayRange='$A$3:$A$'+end,kmRange='$E$3:$E$'+end;
 let subtotal=0,total=0;
 const rows=records.map((leg,index)=>{
  if(leg.first)subtotal=0;
  subtotal+=leg.km;total+=leg.km;
  // Only distance column E contains individual kilometres. Group summaries
  // follow their day even if a reader sorts the table by another column.
  const row=index+3;
  const route=leg.offset!=null&&leg.origin&&leg.destination?[leg.origin,leg.destination].map(x=>localized(x,language)).join(' - '):localized(leg.route,language);
  return [
   leg.day,String(route).replace(/\s*[→←↔⟶⟵ـ–—]\s*/g,' - '),
   rtl?leg.type||names[leg.routeId]?.[0]||'':names[leg.routeId]?.[li]||localized(leg.type||'',language),
   leg.roundTrip===true?t('رفت‌وبرگشت','Round trip','往返'):t('یک‌طرفه','One way','单程'),leg.km,
   leg.last?{formula:'SUMIF('+dayRange+',A'+row+','+kmRange+')',result:rounded(subtotal)}:null,
   leg.last?{formula:'SUMIF('+dayRange+',"<="&A'+row+','+kmRange+')',result:rounded(total)}:null
  ];
 });
 sheet.mergeCells('A1:G1');sheet.getCell('A1').value=t('برنامه آزمون قابلیت رانندگی','Drivability test plan','驾驶性试验计划');
 sheet.addTable({name:'DrivingProgram',ref:'A2',headerRow:true,totalsRow:false,style:{theme:'TableStyleMedium4',showRowStripes:false},columns:headers.map(name=>({name,filterButton:true})),rows});
 const color=hex=>({argb:'FF'+hex});
 function style(cell,bg,ink,bold=false,size=rtl?14:12,dayStart=false){
  cell.font={name:font,size,bold,color:color(ink)};
  cell.alignment={horizontal:'center',vertical:'middle',wrapText:true,readingOrder:rtl?'rtl':'ltr'};
  cell.fill={type:'pattern',pattern:'solid',fgColor:color(bg)};
  const edge={style:'thin',color:color('DCE9E3')};
  cell.border={left:edge,right:edge,bottom:edge,top:dayStart?{style:'medium',color:color('9BBEB0')}:edge};
 }
 style(sheet.getCell('A1'),'153F35','FFFFFF',true,rtl?21:17);sheet.getRow(1).height=44;
 sheet.getRow(2).eachCell((cell,col)=>style(cell,col<6?'22634F':col===6?'276F68':'345678','FFFFFF',true,rtl?14:12));
 sheet.getRow(2).height=42;
 records.forEach((leg,index)=>{
  const row=sheet.getRow(index+3),p=palette[leg.routeId]||palette.rural;
  const base=leg.day%2?'FFFFFF':'F4F8F7',ink='244A40';
  const lines=rows[index].slice(0,5).map((value,col)=>Math.ceil(String(value).length/Math.max(1,widths[col]-4)));
  row.height=Math.min(409,Math.max(32,...lines.map(n=>n*21+10)));
  style(row.getCell(1),leg.day%2?'DDEEE6':'E2EBF4',ink,true,rtl?15:12,leg.first);
  row.getCell(1).numFmt=format+'0';
  style(row.getCell(2),base,ink,false,undefined,leg.first);
  style(row.getCell(3),p.fill.slice(1),p.color.slice(1),true,undefined,leg.first);
  style(row.getCell(4),base,ink,false,undefined,leg.first);
  style(row.getCell(5),base,ink,true,undefined,leg.first);
  row.getCell(5).numFmt=metric(leg.km);
  for(const col of [6,7]){
   const cell=row.getCell(col);
   style(cell,leg.last?(col===6?'D1EDE1':'DDE9F8'):(col===6?'F1FAF6':'F3F7FC'),col===6?'12573F':'284F78',true,rtl?16:13,leg.first);
   if(leg.last)cell.numFmt=metric(rows[index][col-1].result);
  }
 });
 sheet.mergeCells(last,1,last,4);sheet.getCell(last,1).value=t('جمع کل پیمایش','Total distance','总里程');
 const final=sheet.getCell(last,5);
 final.value={formula:'SUM(E3:E'+end+')',result:rounded(total)};final.numFmt=metric(rounded(total));
 sheet.mergeCells(last,6,last,7);
 sheet.getCell(last,6).value=t(days.length.toLocaleString('fa-IR')+' روز',days.length+(days.length===1?' day':' days'),days.length+' 天');
 for(const col of [1,5,6])style(sheet.getCell(last,col),'153F35','FFFFFF',true,rtl?16:13);
 sheet.getRow(last).height=38;
 sheet.pageSetup.printArea='A1:G'+last;
 return excelFonts().apply(book,language);
}
async function downloadDriveExcel(days,{language='fa'}={}){
 const Excel=root.BAMCO_EXCEL?.load?await root.BAMCO_EXCEL.load():await script('./vendor/exceljs.min.js',()=>root.ExcelJS).then(()=>root.ExcelJS);
 const book=buildDriveWorkbook(Excel,days,{language}),buffer=await book.xlsx.writeBuffer();
 const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
 const a=node('a');a.href=url;a.download='BAMCO-driving-program-'+new Date().toISOString().slice(0,10)+'.xlsx';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
const api={localizeMap,mountRoute,routeStops,roadDistance,resolveCity,knownPoint,resolveMapCoordinates,validPoint,palette,locate,mountMap,buildWorkbook,downloadExcel,buildDriveWorkbook,downloadDriveExcel};if(typeof module==='object'&&module.exports)module.exports=api;else root.BAMCO_ROUTE_BANK_TOOLS=api;
})(typeof window!=='undefined'?window:globalThis);
