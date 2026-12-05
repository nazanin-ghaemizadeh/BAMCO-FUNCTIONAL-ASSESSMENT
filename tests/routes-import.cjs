const fs=require('fs'),assert=require('node:assert/strict'),Excel=require('exceljs'),T=require('../route-bank-tools.js');
(async()=>{
const rows=JSON.parse(fs.readFileSync('database/routes-2026-12-05.json','utf8'));
assert.equal(rows.length,103);assert.equal(new Set(rows.map(r=>r.id)).size,103);
const counts={urban:11,rural:31,hot:24,mountain:34,offroad:3};
for(const [kind,count]of Object.entries(counts))assert.equal(rows.filter(r=>r.definition.routeId===kind).length,count);
for(const r of rows){const d=r.definition;assert(d.notes);assert(d.active);assert(d.km>0);assert(d.mapStops.length>=2);assert.equal(d.mapStops.length,d.mapPoints.length);assert(d.mapPoints.every(T.validPoint));}
// Every card must have a drawable path anchored to its actual origin/destination.
for(const {definition:d} of rows){
 assert.deepEqual(d.mapPoints[0],d.originPoint,d.name);
 assert.deepEqual(d.mapPoints.at(-1),d.destinationPoint,d.name);
 assert(new Set(d.mapPoints.map(p=>p.join(','))).size>=2,d.name);
}
// A highway's name does not mean the route visits the city at its far end.
for(const [order,roadCity]of [[32,'قزوین'],[38,'بندرعباس'],[56,'بیرجند'],[81,'چالوس'],[84,'چالوس']]){
 const d=rows.find(r=>r.definition.importOrder===order).definition;
 assert(d.notes.includes(roadCity),d.name+' keeps its complete road description');
 assert(!d.mapStops.includes(roadCity),d.name+' must not detour to '+roadCity);
}
const book=T.buildWorkbook(Excel,rows,{language:'fa'}),round=new Excel.Workbook();await round.xlsx.load(await book.xlsx.writeBuffer());
assert.deepEqual(round.worksheets.map(s=>s.name),['همه مسیرها','خلاصه مسیرها']);
assert.equal(round.worksheets[0].rowCount,105);
rows.forEach((r,i)=>{const d=r.definition,s=round.worksheets[0];assert.equal(s.getCell(i+3,2).value,d.name);assert.equal(s.getCell(i+3,9).value,d.notes);assert.equal(s.getCell(i+3,6).value,d.km)});
assert.equal(round.worksheets[1].getCell('E8').value,21728);assert.equal(round.worksheets[1].getCell('B8').value,103);assert.equal(round.worksheets[1].getCell('B9').value,73);
console.log('PASS 103 imported routes, stored map stops, complete descriptions, exact workbook rows and summary totals.');
})().catch(e=>{console.error(e);process.exit(1)});
