const assert=require('node:assert/strict');
const pdf=require('../drive-route-pdf.js');
const leg=(origin,destination,km,routeId='rural')=>({origin,destination,km,routeId});
const plan=[
 {day:1,km:9999,legs:[leg('تهران','کرج',46),leg('کرج','تهران',46),leg('تهران','تهران',100,'urban')]},
 {day:2,legs:[leg('تهران','تهران',250,'urban'),leg('تهران','بم',250,'hot')]}
];
const summary=pdf.describe(plan);
assert.deepEqual(summary.days.map(day=>[day.km,day.total]),[[192,192],[500,692]]);
assert.deepEqual(summary.totals,{urban:350,rural:92,hot:250,mountain:0,offroad:0});
assert.equal(summary.start,'تهران');assert.equal(summary.end,'بم');
assert.equal(summary.links.length,3);assert.equal(summary.links[0].count,2);assert.equal(summary.links[0].back,true);
assert.equal(summary.links[1].km,350);
assert.equal(pdf.describe([{...leg('بم','جیرفت',230),roundTrip:true}]).end,'بم');
assert.throws(()=>pdf.describe([]));
assert.throws(()=>pdf.describe([leg('بم','',45)]));
// Record actual drawing instructions and verify PDF object offsets without a browser dependency.
const labels=[];
const ctx=new Proxy({measureText:s=>({width:s.length*12}),fillText:(s,x,y)=>labels.push([s,x,y])},{
 get:(obj,key)=>obj[key]??(()=>{})
});
global.document={createElement:()=>({
 getContext:()=>ctx,toBlob(cb,type){assert.equal(type,'image/jpeg');cb(new Blob([Uint8Array.of(255,216,255,217)],{type}))}
})};
async function check(days,mode,count){
 labels.length=0;
 const blob=await pdf.create(days,mode,{title:'آزمون قابلیت رانندگی',target:650,language:'fa'});
 assert.equal(blob.type,'application/pdf');
 const bytes=Buffer.from(await blob.arrayBuffer()).toString('latin1');
 assert(bytes.startsWith('%PDF-1.4'));
 assert(bytes.includes('/Type /Pages /Count '+count+' '));
 assert.equal(bytes.match(/\/Subtype \/Image/g).length,count);
 const xref=Number(bytes.match(/startxref\n(\d+)/)[1]);
 assert.equal(bytes.slice(xref,xref+4),'xref');
 const offsets=[...bytes.matchAll(/(\d{10}) 00000 n/g)];
 assert.equal(offsets.length,count*3+3);
 offsets.forEach((m,i)=>assert(bytes.startsWith((i+1)+' 0 obj',Number(m[1]))));
 for(const [,x,y] of labels)assert(x>=0&&x<=1480&&y>=0&&y<=1047);
}
(async()=>{
 await check(plan,'daily',1);
 assert.deepEqual(labels.filter(([,x])=>x===182||x===88).slice(-4).map(([v])=>v),['۱۹۲','۱۹۲','۵۰۰','۶۹۲']);
 await check(plan,'overview',1);
 assert(labels.some(([s])=>s==='شهری ۳۵۰'));
 const long=Array.from({length:27},(_,i)=>({day:i+1,...leg('شهر '+i,'شهر '+(i+1),110)}));
 await check(long,'daily',3);await check(long,'overview',2);
 await check([{day:1,legs:long}],'daily',1);
 console.log('Driving route PDF totals, layout, pagination and cross-references passed');
})().catch(err=>{console.error(err);process.exitCode=1});
