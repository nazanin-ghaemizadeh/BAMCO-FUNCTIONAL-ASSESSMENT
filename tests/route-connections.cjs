const assert=require('node:assert/strict'),fs=require('node:fs'),T=require('../route-bank-tools.js');
const initial=JSON.parse(fs.readFileSync('database/routes-2026-12-05.json','utf8'));
const added=JSON.parse(fs.readFileSync('database/routes-connections-2026-12-06.json','utf8'));
const sources=JSON.parse(fs.readFileSync('database/routes-connections-2026-12-06-sources.json','utf8'));
const all=[...initial,...added],normalize=s=>s.replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c\u200e\u200f]+/g,'');
assert.equal(added.length,14);assert.equal(new Set(all.map(r=>r.id)).size,117);
const graph=new Map(),pairs=new Set(),positions=new Map();
for(const {definition:d} of all){
 assert(d.mapPoints.length>=2&&d.mapPoints.length<=64,d.name);
 assert(d.mapPoints.every(T.validPoint),d.name);
 assert.equal(d.mapPoints.length,d.mapStops.length,d.name);
 assert.deepEqual(d.mapPoints[0],d.originPoint,d.name);
 assert.deepEqual(d.mapPoints.at(-1),d.destinationPoint,d.name);
 assert(new Set(d.mapPoints.map(p=>p.join(','))).size>=2,d.name);
 for(const [name,point]of [[d.origin,d.originPoint],[d.destination,d.destinationPoint]]){
  const key=normalize(name);if(positions.has(key))assert.deepEqual(point,positions.get(key),name+' has one shared marker');else positions.set(key,point);
 }
 if(!d.active||d.routeId==='offroad')continue;
 const a=normalize(d.origin),b=normalize(d.destination);
 if(a===b)continue;
 const key=[a,b].sort().join('|');assert(!pairs.has(key),d.name+' duplicates an existing connection');pairs.add(key);
 for(const [from,to]of [[a,b],[b,a]]){if(!graph.has(from))graph.set(from,new Set());graph.get(from).add(to)}
}
assert.equal(positions.size,73);assert.equal(graph.size,71);
for(const [city,neighbors]of graph)assert(neighbors.size>=2,city+' must connect to at least two other places excluding dirt roads');
for(const {id,definition:d}of added){
 assert.equal(d.name,d.origin+' — '+d.destination);assert(d.bidirectional);assert(d.notes.length>50);assert(Number.isInteger(d.km)&&d.km>0);
 const source=sources.find(s=>s.id===id);assert(source);assert.equal(d.km,Math.round(source.distanceMeters/1000));assert(source.maximumEndpointSnapMeters<250);
}
console.log('PASS 14 new connections, 117 mapped routes, 73 consistent endpoints, no reverse duplicates, and all 71 non-dirt-road points have at least two destinations.');
