// Dashboard illustrations use the same paths in the UI and the canvas report.
(()=>{
'use strict';
const colors={
 mint:['#156853','#e5f8ee','#89dfbd','#409e82'],
 sky:['#225f91','#e8f4ff','#a0d4ff','#618fca'],
 lilac:['#65429c','#f3edff','#cdb5ff','#9875cf'],
 apricot:['#905118','#fff1df','#ffc685','#da9054'],
 rose:['#98425e','#ffeef3','#ffaebf','#d77591'],
 sea:['#14647a','#dff7f9','#81dbe1','#3798af'],
 gold:['#8c5711','#fff6da','#ffdb79','#d8a137']
};
const path=(d,fill='none',stroke='none',width=3)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const dot=(x,y,r,fill,stroke='none',w=3)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const box=(x,y,w,h,r,fill,stroke='none',sw=3)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const group=(transform,body)=>`<g transform="${transform}">${body}</g>`;
const repeat=(count,draw)=>Array.from({length:count},(_,i)=>draw(i)).join('');
const white='#fff',navy='#38566c',pink='#ff9098',yellow='#ffd267';
function smile(x,y,scale=1,mood='happy',ink=navy){
 const eye=dx=>dot(dx,0,2.65,ink)+dot(dx-.7,-.85,.85,white);
 return group(`translate(${x} ${y}) scale(${scale})`,eye(-10)+eye(10)+
  '<g fill="'+pink+'" opacity=".83"><ellipse cx="-15" cy="5" rx="4.3" ry="2.4"/><ellipse cx="15" cy="5" rx="4.3" ry="2.4"/></g>'+
  (mood==='curious'?dot(0,5,2.25,ink):path(mood==='concern'?'M-4 7Q0 3 4 7':'M-4 4Q0 9 4 4','none',ink,2.1)));
}
function car(body,edge){
 return box(24,70,15,20,5,navy)+box(73,70,15,20,5,navy)+
  path('M22 58 31 34Q33 28 40 28H72Q79 28 81 34L90 58Z',body,edge)+
  path('M34 52 39 36H73L78 52Z','#e7f8ff',edge,2)+path('M44 47 50 39M54 47 60 39','none',white,4)+
  box(17,51,78,32,13,body,edge)+path('M23 60h11m44 0h11','none','#fffcdd',6)+
  path('M27 77h58','none',edge,2)+smile(56,62,.91);
}
const illustrations={};
function define(id,tone,draw){
 const [ink,wash,fill,edge]=colors[tone];
 const art=draw(fill,edge,ink);
 const sparkle=path('M0-7Q.9-.9 6 0 .9.9 0 7-.9.9-6 0-1-.9 0-7Z',edge);
 const body=`<g stroke-linecap="round" stroke-linejoin="round"><ellipse cx="56" cy="96" rx="35" ry="4.5" fill="${edge}" opacity=".16"/>
  <circle cx="56" cy="54" r="44" fill="${wash}" /><circle cx="31" cy="27" r="11" fill="white" opacity=".55"/>
  ${group('translate(13 28)',sparkle)}${group('translate(95 17) scale(1.13)',path('M0-8Q1-1 7 0 1 1 0 8-1 1-7 0-1-1 0-8Z',yellow))}
  ${dot(22,12,2.7,'#f3a5bb')}${dot(102,68,2.7,edge)}${dot(12,82,2.2,'#f8bc6f')}${art}</g>`;
 illustrations[id]={ink,wash,fill,edge,body};
}
// Indicators
define('C1','mint',(a,b)=>path('M55 13Q71 24 90 26C92 55 84 78 56 91 28 78 20 55 22 26Q41 24 55 13Z',a,b)+
 path('M56 22Q69 30 82 32 82 64 56 81 30 64 30 32 43 30 56 22Z','#c7f5de',white,2)+path('M47 41l6 6 13-14','none',b,5)+smile(56,58));
define('C2','sky',(a,b)=>path('M35 49V35a21 21 0 0 1 42 0v14','none',b,12)+path('M35 49V35a21 21 0 0 1 42 0v14','none','#e6f4ff',6)+box(22,41,68,47,12,a,b)+path('M31 51h11','none',white,4)+smile(56,60,1.22)+dot(56,76,3,navy)+box(54,77,4,5,2,navy));
define('C3','apricot',(a,b)=>box(37,13,38,19,7,'#ffe9c3',b)+path('M33 76Q21 61 27 42Q28 34 39 34H73Q84 34 85 42Q91 61 79 76Z',a,b)+
 path('M35 40q-4 14 2 26m40-26q4 14-2 26','none','#ffebce',5)+box(23,69,66,19,8,'#ffe1b3',b)+path('M37 78h38','none',b,2)+smile(56,50));
define('C4','sea',(a,b)=>dot(56,53,37,'#dcf7fd',b)+repeat(4,i=>group('rotate('+i*90+' 56 53)',path('M56 52Q35 24 57 23T63 45L61 53Z',a,b,2)))+dot(56,53,15,white,b,2)+smile(56,51,.65)+path('M6 48h11M2 57h18M92 46h14M96 54h14','none',b,2.4));
define('C5','lilac',(a,b)=>dot(56,53,34,'#f4f3ff',b,14)+dot(56,53,34,'none',a,8)+path('M21 45Q56 30 91 45L86 56 72 56Q61 57 62 87H50Q51 57 40 56H26Z',a,b)+dot(56,52,16,'#ffe3ec',b,2.4)+smile(56,50,.72)+path('M31 32q5-7 14-10','none',white,3));
define('C6','gold',(a,b)=>box(44,13,24,12,4,b)+box(30,21,52,69,11,'#fff9e7',b)+box(36,43,40,41,7,a)+path('M59 27 44 48h11l-2 11 15-21H57z','#ffb33f',white,2)+smile(56,68,.93));
define('C7','mint',(a,b)=>dot(53,56,35,'#b6e4ff','#619dbe')+path('M21 44Q31 20 56 22L52 33 37 40 38 50 25 52ZM35 72 46 69 55 75 54 88 43 87ZM72 59 87 52 85 69 76 81 68 77Z',a,b,1.5)+
 path('M61 41Q58 16 92 14 94 44 65 44Z','#91dc9f',b)+path('M59 49 81 25','none',b,2.6)+smile(52,56,1.12));
define('C8','rose',(a,b)=>box(23,17,60,74,13,a,b)+dot(53,34,8,white,b,2)+dot(53,34,4,b)+dot(53,65,21,'#fff4f7',b)+smile(53,62,1.02)+path('M90 41q9 11 0 22m7-30q16 19 0 38','none',b,3.8));
define('C9','sky',(a,b)=>repeat(4,i=>group('rotate('+i*90+' 56 54)',path('M39 14v11m11-11v11m12-11v11m11-11v11','none',b,5)))+box(25,23,62,62,12,a,b)+
 box(33,31,46,46,9,'#d7f0ff',b,2)+circlePins()+smile(56,53,1.06));
function circlePins(){return dot(40,38,2,'#7197b0')+dot(72,70,2,'#7197b0')}
define('C10','apricot',(a,b)=>path('M34 61V26a12 12 0 0 1 24 0v35a19 19 0 1 1-24 0Z','#fff7eb',b)+dot(46,75,14,'#ffb294')+box(41,36,10,40,5,'#ffb294')+smile(46,73,.66)+repeat(6,i=>group('rotate('+i*60+' 81 40)',path('M81 40V24m-4 4 4 4 4-4','none','#75bcd7',2.8))));
define('C11','lilac',(a,b)=>path('M56 23V85M36 86h40M23 35 88 28','none',b,6)+dot(56,31,12,'#ffdd8e',b)+smile(56,30,.52)+path('M10 60 24 36 38 60M74 53 87 29 101 53','none',b,2.4)+path('M8 60h32Q36 82 14 70Z M71 53h32Q100 74 77 63Z',a,b));
define('C12','sea',(a,b)=>repeat(8,i=>group('rotate('+i*45+' 56 53)',box(49,12,14,24,4,a,b,2.8)))+dot(56,53,32,a,b)+dot(56,53,22,'#dcf9fb',b,2.6)+smile(56,51,1.05));
define('C13','mint',(a,b)=>box(46,10,20,12,4,a,b)+path('M81 32 88 24M85 21l6 6','none',b,5)+dot(56,56,35,a,b)+dot(56,56,28,'#ebfff6',b,2)+path('M56 34v12l11-6M35 55h3m36 0h3M56 74v3','none',b,3)+smile(56,59,1.09));
define('C14','rose',(a,b)=>path('M38 81q-8-10 1-24l39-39q6-6 13 1t1 13L51 75Z',a,b)+path('m42 54 14 14m16-45 14 14','none',white,4)+
 path('M18 81q6-2 7-14t16-10q18 5 10 19-9 13-33 5Z','#ffe0ac','#d78c59')+smile(38,70,.59)+path('M34 15Q37 30 49 31 37 32 34 47 31 33 19 31 31 29 34 15Z',yellow,'#e1a650',2.3));
define('C15','gold',(a,b)=>box(19,68,65,18,8,'#f3b74e',b)+path('M30 74v8m10-8v8m10-8v8m10-8v8m10-8v8','none',b,2)+dot(59,47,33,a,b)+dot(59,47,26,'#ffeb9e','#f5b952',2.5)+path('M43 32q6-5 12-5','none',white,4)+smile(59,48,1.25));

// Report sections
define('award','gold',(a,b)=>path('M32 30H15Q14 55 38 55M80 30h17Q98 55 74 55','none',b,6)+box(50,62,12,22,3,a,b)+box(34,80,44,10,5,'#ffb762',b)+path('M29 24h54Q81 68 56 68T29 24Z',a,b)+box(25,18,62,10,5,'#ffe898',b)+path('M36 35l2 9','none',white,4)+smile(56,44,1.19));
define('focus','sea',(a,b)=>group('rotate(-45 50 48)',box(43,65,14,41,7,'#ffcb94','#c78453'))+dot(50,47,33,a,b)+dot(50,47,25,'#efffff',b)+path('M34 38q3-6 10-7','none','#b8e3f3',4)+smile(50,47,1.1,'curious'));
define('share','lilac',(a,b)=>path('M52 18a36 36 0 1 0 41 39H52Z',a,b)+path('M60 11v38h37Q95 15 60 11Z',yellow,'#e5a84e')+path('M26 45q4-11 13-14','none',white,4)+smile(46,64,1.1));
define('strength','mint',(a,b)=>path('M56 11 69 35 96 39 76 60 81 87 56 74 30 88 35 60 15 40 43 35Z',a,b,3.8)+smile(56,50,1.19)+path('M32 45l11-2','none',white,3));
define('review','gold',(a,b)=>box(45,68,22,22,7,'#cedfee','#86a7be')+path('M45 79h22','none','#86a7be',3)+
 path('M44 70C42 58 26 56 26 39a30 28 0 0 1 60 0C86 56 70 58 68 70Z',a,b)+path('M35 32q2-7 11-10M13 44H6m15 17-6 5m76-5 6 5','none','#fff6c9',4)+smile(56,43,1.22));
define('weakness','rose',(a,b)=>path('M48 22Q56 9 64 22l33 51q6 12-9 12H24Q9 85 15 73Z',a,b)+path('M56 32v11','none',white,6)+dot(56,51,3,white)+smile(56,66,1.18,'concern'));
define('dailyNotes','mint',(a,b)=>box(25,19,62,73,11,a,b)+box(32,27,48,57,6,white)+box(41,13,30,17,5,'#ffdc97','#d6a059')+smile(56,46,1.06)+path('M40 64h31M40 72h18','none',b,3));
define('feedback','rose',(a,b)=>path('M31 27q0-12 12-12h42q11 0 11 12v18q0 11-11 11v11L70 56H43q-12 0-12-11Z','#b7dae9','#729ab5')+
 path('M16 45q0-13 13-13h34q14 0 14 13v19q0 11-13 11H45L29 87V75q-13 0-13-11Z',a,b)+smile(47,51,1.25));
// A smiling checklist with a magnifying glass for the opinion review.
define('alignment','lilac',(a,b)=>group('rotate(-7 51 53)',
 box(20,17,62,74,12,a,b)+box(26,23,50,62,8,'#fffdfd',b,1.8)+
 box(36,12,30,15,6,'#ffe19b','#d79d49',2.4)+dot(51,17,2.4,'#fff9ec')+
 smile(51,42,1.13)+
 path('M33 60l3 3 5-6 M33 72l3 3 5-6','none','#45b18c',2.8)+
 path('M46 61h14 M46 73h10','none','#b8a4df',3.3))+
 path('M86 78l11 12','none','#634e9f',10)+path('M86 78l11 12','none',a,5.3)+
 dot(75,66,19,'#9bdfdb','#397f89',2.6)+dot(75,66,14.7,'#ebfffa',white,1.4)+
 path('M67 66l5 5 10-11','none','#288977',3.6)+
 path('M61 65q1-8 9-12','none',white,2.1));
define('technical','lilac',(a,b)=>path('M56 31V16M28 66 16 77M84 66 97 55','none',b,7)+dot(56,13,6,yellow,'#d7a348')+box(31,59,50,32,12,a,b)+box(11,39,12,23,5,'#ffcf91',b)+box(89,39,12,23,5,'#ffcf91',b)+box(18,25,76,45,17,'#ede7ff',b)+box(26,32,60,31,11,'#385477')+smile(56,45,1.35,'happy','#aff6e4')+dot(56,80,5,'#f77dac',white,2)+dot(99,51,6,'#aae7cc',b,2));
define('performance','sky',(a,b)=>box(18,51,21,35,6,'#9bdfbf','#4caa88')+box(46,36,21,50,6,a,b)+box(74,20,21,66,6,'#d5bbf7','#987ac8')+smile(56.5,53,.48)+smile(28.5,65,.48)+smile(84.5,39,.48)+path('M13 87h86','none',navy,3));
define('trends','sea',(a,b)=>box(15,21,82,60,12,'#e7fbfe',b)+box(36,81,40,9,4,a,b)+path('M24 56 42 39 60 49 85 30','none',b,4)+dot(24,56,5,yellow,'#d8a34c',2)+dot(42,39,5,'#fdb9cc','#d87389',2)+dot(60,49,5,a,b,2)+dot(85,30,5,'#9be5b9','#489a76',2)+smile(56,66,.96));
define('radar','lilac',(a,b)=>dot(56,53,39,'#eeeafe',b)+path('M18 53h76M56 15v76','none','#c9b8ec',2)+path('M55 22 86 43 67 77 33 70 28 42Z',a,b)+repeat(5,i=>dot([55,86,67,33,28][i],[22,43,77,70,42][i],4,'#ffe698','#e9a550',1.8))+smile(56,51,1.05));
define('drop','lilac',(a,b)=>path('M56 12C50 26 25 46 25 64a31 29 0 0 0 62 0C87 46 62 26 56 12Z',a,b)+path('M38 57q3-7 11-16','none',white,5)+smile(56,65));
define('fuel','apricot',(a,b)=>path('M65 45h7q8 0 8 9v14q0 11 8 11t8-11V41L84 26','none',b,5)+box(23,16,45,71,8,a,b)+box(30,23,31,22,5,'#ecffff',b,2)+path('M36 38q10-16 20 0m-10 2 6-7','none','#6a9fba',2.4)+box(17,82,58,8,4,'#ffdfa1',b)+smile(46,61,1.07));
define('equipment','lilac',(a,b)=>box(42,14,28,21,6,'#f7f3ff',b)+box(16,26,80,61,11,a,b)+path('M16 40V55Q56 68 96 55V40Q96 26 85 26H27Q16 26 16 40Z','#ebddff',b)+smile(52,44,.95)+box(45,58,14,12,3,yellow,'#cf9851',2)+dot(88,76,15,'#68cbaa','#42977d',2)+path('M81 76l5 5 9-10','none',white,3));
define('camera','sky',(a,b)=>box(35,21,42,19,7,a,b)+box(15,31,82,53,12,a,b)+dot(56,57,21,white,b)+dot(56,57,16,'#c7e9fd','#a3ccdd',2)+dot(84,42,5,yellow)+smile(56,55,.8));
define('compare','sky',()=>group('translate(30 -1) scale(.8)',car('#c9b8ff','#9470c9'))+group('translate(-6 18) scale(.85)',car('#8edfc3','#47a581')));
// These two headers distinguish the expert from evaluator feedback, and cargo from the vehicle overview.
define('expertOwl','apricot',(a,b)=>
 dot(54,63,31,a,b)+dot(54,73,18,'#fff5db')+
 path('M24 37Q18 20 24 11L43 19Q54 15 66 19L84 11Q90 26 84 37C97 80 10 80 24 37Z','#ffde9e',b)+
 dot(40,42,15,white)+dot(68,42,15,white)+
 [40,68].map(x=>dot(x,42,12,'none',navy,2.7)+dot(x,42,4,navy)+dot(x-1,40.5,1.3,white)).join('')+
 path('M52 41q2-3 4 0','none',navy,2.5)+path('M50 50Q54 46 58 50L54 55Z',yellow,b,1.8)+
 path('M31 55h5m36 0h5','none',pink,4)+
 path('M54 77 44 72Q40 77 44 82ZM54 77 64 72Q68 77 64 82Z','#81d6bd','#408e80',2)+
 path('M79 10h17q5 0 5 5v12q0 5-5 5H86l-7 6 1-6q-6 0-6-5V15q0-5 5-5Z','#e7f6ff','#6797c2',2.4)+
 repeat(3,i=>dot(81+6*i,21,1.7,'#5284b1')));
define('pickup','sky',(a,b)=>
 path('M11 45h42V29q0-7 7-7h14q6 0 9 6l8 17 7 3q4 2 4 7v16q0 5-5 5H14q-5 0-5-5V47Z',a,b)+
 path('M61 44V30h12q4 0 6 5l4 9Z','#efffff',b,2)+
 path('M10 45h43M64 54h6','none',b,4)+path('M95 57h6','none','#ffeca2',5)+
 [27,82].map(x=>dot(x,75,12,navy)+dot(x,75,6,white)).join('')+smile(32,54,.92)+
 box(13,25,32,14,3,yellow,'#ce9141',2.5)+path('M20 26v6m8-6v4m8-4v6','none','#a7752b',2.2));
['mint','sky','apricot','lilac','rose','sea'].forEach((tone,i)=>define('car'+i,tone,car));
const aliases={bed:'car1',overview:'car0',executive:'award',summary:'performance',summaryNav:'performance',details:'focus',pointSummary:'strength',points:'strength',testNotes:'feedback',notes:'feedback',quality:'share',distribution:'share',records:'dailyNotes',photos:'camera',routes:'car1',fuelLog:'fuel'};
const resolve=key=>Object.hasOwn(illustrations,key)?key:Object.hasOwn(aliases,key)?aliases[key]:'dailyNotes';
const get=key=>illustrations[resolve(key)];
function style(key){
 const {ink,wash,edge,fill}=get(key);
 return `--art-ink:${ink};--art-wash:${wash};--art-edge:${edge};--art-fill:${fill}`;
}
function svg(key){
 return `<svg xmlns="http://www.w3.org/2000/svg" width="224" height="208" viewBox="0 0 112 104">${get(key).body}</svg>`;
}
// Use one symbol per design, even in a long list of evaluator comments.
function image(key){
 if(!document.getElementById('rd-symbols')){
  const sheet=document.createElementNS('http://www.w3.org/2000/svg','svg');
  sheet.id='rd-symbols';sheet.setAttribute('aria-hidden','true');sheet.style.cssText='position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  sheet.innerHTML='<defs>'+Object.entries(illustrations).map(([id,a])=>`<symbol id="rd-art-${id}" viewBox="0 0 112 104">${a.body}</symbol>`).join('')+'</defs>';
  document.body.append(sheet);
 }
 return `<svg aria-hidden="true" focusable="false" class="rd-art" viewBox="0 0 112 104"><use href="#rd-art-${resolve(key)}"/></svg>`;
}
// The sidebar only has 21 px per icon. Use simpler silhouettes and larger faces
// than the full illustrations to keep each one readable in both tab states.
function compactSymbols(){
 const green='#339178',blue='#5383b9',purple='#8661b3',red='#cb6f86',gold='#bb7d39';
 const mint='#9ce1ca',sky='#b1dcff',lilac='#d9c2ff',rose='#ffbccb',cream='#ffdb94';
 const line=(d,stroke,w=2)=>path(d,'none',stroke,w);
 const face=(x,y,s=1,ink='#2e445f')=>group(`translate(${x} ${y}) scale(${s})`,
   dot(-4.9,0,1.6,ink)+dot(4.9,0,1.6,ink)+line('M-2 2Q0 5 2 2',ink,1.7)+
   line('M-7 2.6h1.7m10.6 0H7',pink,1.8));
 const star=(x,y,r)=>group(`translate(${x} ${y}) scale(${r})`,path('M0-5Q1-1 5 0Q1 1 0 5Q-1 1-5 0Q-1-1 0-5Z',yellow));
 return {
  overview:path('M5 14 8 7q1-2 4-2h8q3 0 4 2l3 7',sky,blue,2)+
   box(4,21,6,7,2,navy)+box(22,21,6,7,2,navy)+box(2,13,28,12,5,mint,green,2)+
   dot(6,18,1.7,white)+dot(26,18,1.7,white)+face(16,18,.91),
  opinions:path('M4 13Q1 7 4 3l7 3q5-2 10 0l7-3q3 4 0 10C34 34-2 34 4 13Z',cream,gold,2)+
   dot(10,14,5,white,navy,1.8)+dot(22,14,5,white,navy,1.8)+line('M15 14h2',navy)+
   dot(10,14,2,navy)+dot(22,14,2,navy)+path('M13 19h6l-3 4Z','#ee8846')+line('M6 20h2m16 0h2',pink,2.5),
  alignment:box(3,4,21,24,4,'#f9f5ff',purple,2)+box(8,2,11,6,2,cream,gold,1.6)+
   face(13,13,.9)+line('M7 21l2 2 4-5',green,2.5)+line('M25 25l5 5',purple,3.8)+
   dot(22,22,6.6,mint,green,2)+line('M19 22l2 2 4-4',green,2.2),
  equipment:box(10,3,12,9,3,'none',purple,2.4)+box(2,8,28,20,4,lilac,purple,2)+
   path('M2 13q0-5 5-5h18q5 0 5 5v5Q16 22 2 18Z','#f4eaff',purple,1.8)+
   box(13,19,6,5,1.5,cream,gold,1.5)+face(16,13,.93),
  bed:path('M2 13h13V6h8l5 8 2 2v8H2Z',sky,blue,2)+path('M19 9h3l3 5h-6Z',white)+
   box(2,6,11,5,1.5,cream,gold,1.5)+face(9,17,.75)+dot(8,25,3.7,navy)+dot(24,25,3.7,navy)+
   dot(8,25,1.5,white)+dot(24,25,1.5,white),
  summaryNav:box(3,3,26,26,4,'#f3f9ff',blue,2)+box(4,4,24,7,3,sky)+face(16,7,.8)+
   box(7,19,4,6,1,mint,green,1.5)+box(14,15,4,10,1,cream,gold,1.5)+box(21,12,4,13,1,lilac,purple,1.5),
  details:line('M20 20l9 9',gold,6)+line('M20 20l9 9',cream,2.6)+dot(13,13,11,'#cbf3f0',green,2.5)+
   line('M7 9q2-3 6-3',white,2.6)+face(13,13,1.1)+star(27,5,.9),
  trends:box(2,4,28,23,5,'#e1faff','#478eac',2)+line('M6 15l6-6 6 4 8-6',green,2.5)+
   dot(12,9,2.6,yellow)+dot(18,13,2.4,pink)+face(16,19),
  pointSummary:path('M14 4q2-3 4 0l4 7 7 1q3 .5 1 3l-6 6 1 7q0 2-3 1l-6-3-7 3q-2 1-2-2l1-6-6-6q-2-2 1-3l7-1Z',cream,gold,2)+
   face(16,16,1.12),
  feedback:path('M13 3h12q5 0 5 5v7q0 4-4 4v5l-8-5h-5q-5 0-5-5V8q0-5 5-5Z',sky,blue,2)+
   path('M7 9h13q5 0 5 5v6q0 5-5 5h-6l-8 5v-5q-4 0-4-5v-6q0-5 5-5Z',rose,red,2)+face(13,16,1.15),
  technical:line('M16 8V4',purple,2.4)+dot(16,3,2.4,yellow,gold,1.4)+box(8,20,16,10,4,lilac,purple,2)+
   box(2,8,28,16,6,'#eee4ff',purple,2)+box(5,11,22,10,4,navy)+face(16,15,1.04,'#acffde')+dot(16,27,1.7,pink)+star(27,4,.86),
  compare:line('M3 9h24l-5-5',purple,2.8)+line('M29 23H5l5 5',green,2.8)+
   dot(8,9,6.8,lilac,purple,2)+face(8,8,.7)+dot(24,23,6.8,mint,green,2)+face(24,22,.7),
  fuel:line('M20 13q4 0 4 4v5q0 3 3 3t3-3V10l-5-5',gold,2.4)+
   box(4,3,17,25,3,cream,gold,2)+box(7,6,11,7,1.5,'#e0faff','#6596ac',1.5)+face(12.5,18.5,.92)+line('M3 28h20',gold,3),
  routes:path('M2 15l9-4 10 4 9-4v15l-9 4-10-4-9 4Z',mint,green,2)+
   path('M11 13l10 4v11l-10-4Z','#e3fff4')+path('M16 24Q6 16 6 11a10 9 0 0 1 20 0q0 6-10 13Z',rose,red,2)+face(16,10,1.01),
  calendar:box(3,5,26,24,4,'#fff8e9',gold,2)+box(4,6,24,7,3,rose)+
   line('M10 3v6m12-6v6',navy,3)+face(16,19,1.18),
  mileage:path('M10 5h12l8 23H2Z','#a1b7d0',navy,2)+line('M16 8v3m0 4v3m0 5v3',white,2.5)+star(27,6,1)
 };
}
const compact=compactSymbols();
function navigation(key){
 return `<svg class="rd-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><g stroke-linecap="round" stroke-linejoin="round">${compact[key]||compact.summaryNav}</g></svg>`;
}
window.BAMCO_REPORT_ART={style,svg,image,get,resolve,navigation};
})();
