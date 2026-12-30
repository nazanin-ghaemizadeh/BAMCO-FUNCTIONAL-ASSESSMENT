const assert=require('node:assert/strict');
const {solve,normalizeCity,routeCities}=require('../drive-solver.js');
const {driveDay}=require('../durability-planner.js');
const profile=shares=>Object.fromEntries(['urban','hot','rural','offroad','mountain'].map(k=>[k,{cap:100,share:shares[k]||0}]));
const road=(id,origin,destination,km=100,mapStops=[],routeId='rural')=>({id,origin,destination,km,mapStops,routeId});
const legs=days=>days.flatMap(day=>day.legs);
const points=days=>legs(days).flatMap(l=>routeCities(l.routeMap));
const args={profile:profile({rural:100}),startCity:'A',endCity:'A',target:300,limits:{maxPasses:1},
 catalog:[road('ab','A','B',100,['A','past','B']),road('bc','B','C'),road('ca','C','A'),
  road('bd','B','D',100,['B','new','D']),road('da','D','A')]};

assert.equal(normalizeCity('  كيان   شهر '),'کیان شهر');
assert.deepEqual(routeCities({origin:'تهران',destination:'قزوین',
 mapStops:['تهران - مرکز','نقطه ۲','Point 3','جاده بالای شمشک–دیزین','كرج','قزوین']}),['تهران','کرج','قزوین']);
assert.deepEqual(routeCities({origin:'دربندسر',destination:'دیزین',
 mapStops:['دربندسر - اتصال به محور شمشک–دیزین']}),['دربندسر','دیزین']);

// Required stops are an unordered set. Intermediate names count both ways.
const directed={...args,catalog:args.catalog.map(r=>({...r,bidirectional:false}))};
const previousDays=solve({...directed,requiredCities:['C','B','B','A']}).map(d=>driveDay(d));
assert.deepEqual(legs(previousDays).map(x=>x.roadId),['ab','bc','ca']);
const reverse=solve({...args,startCity:'B',endCity:'A',target:100,requiredCities:['past']});
assert.equal(legs(reverse)[0].roadId,'ab:reverse');
assert.deepEqual(points(reverse),['B','past','A']);
assert.throws(()=>solve({...args,startCity:'B',endCity:'A',target:100,forbiddenCities:['past']}));
assert.throws(()=>solve({...args,requiredCities:['missing']}));
assert.throws(()=>solve({...args,requiredCities:['B'],forbiddenCities:['B']}),/هم‌زمان/);
assert.throws(()=>solve({...args,forbiddenCities:['A']}),/ممنوع/);
assert.throws(()=>solve({...args,requiredCities:['C'],forbiddenCities:['past']}));
assert.throws(()=>solve({...args,requiredCities:['C'],catalog:args.catalog.map(r=>({...r,active:r.destination!=='C'&&r.origin!=='C'}))}));

// A frozen prefix can satisfy a mandatory city even when its bank road was
// retired. Prohibitions are forward-looking, including the point of resumption.
const lockedDays=previousDays.slice(0,1);
const saved=structuredClone(previousDays);
const changed={...args,previousDays,lockedDays,requiredCities:['past','new','D'],forbiddenCities:['C']};
const result=solve({...changed,catalog:args.catalog.slice(1)});
assert.deepEqual(result[0],saved[0]);
assert.deepEqual(previousDays,saved);
assert.deepEqual(legs(result).map(x=>x.roadId),['ab','bd','da']);
assert.deepEqual(result.map(d=>d.day),[1,2,3]);
assert.deepEqual(legs(result).map(x=>x.km),[100,100,100]);
const revised=solve({...changed,requiredCities:['new'],forbiddenCities:['past','C']});
assert(!points(revised.slice(1)).includes('past'));
assert.throws(()=>solve({...changed,forbiddenCities:['B']}),/ممنوع/);
assert.throws(()=>solve({...changed,lockedDays:previousDays.slice(1)}),/ترتیب/);
assert.throws(()=>solve({...changed,target:50}),/اضافه/);
assert.deepEqual(solve({...args,lockedDays:previousDays}),previousDays);

// The reverse direction and an urban loop consume the same pass budget as
// before the cut. History contributes to each road quota, not only total km.
const outBack={...args,target:200,catalog:[args.catalog[0]],lockedDays};
assert.throws(()=>solve(outBack));
assert.deepEqual(legs(solve({...outBack,limits:{maxPasses:2}})).map(l=>l.roadId),['ab','ab:reverse']);
const urban={...args,target:100,profile:profile({urban:100}),catalog:[road('loop','A','A',300,[],'urban')]};
const first=solve(urban);
assert.throws(()=>solve({...urban,target:200,lockedDays:first}));
const mixed=solve({...args,profile:profile({urban:50,rural:50}),catalog:[...urban.catalog,...args.catalog],
 target:200,lockedDays:first,endCity:'B'});
assert.deepEqual(legs(mixed).map(l=>l.routeId),['urban','rural']);

// Freezing inside a split road keeps the exact kilometre mark, charges the
// road only once and completes the same road before another can be taken.
const split={...args,target:230,endCity:'B',limits:{maxPasses:1,splitOther:true},catalog:[road('long','A','B',230)]};
const journey=solve(split);
for(const n of [1,2]){
 const resumed=solve({...split,lockedDays:journey.slice(0,n),previousDays:journey});
 assert.deepEqual(resumed,journey);
 assert.deepEqual(legs(resumed).map(l=>l.offset),[0,100,200]);
}
const extended=solve({...split,catalog:[...split.catalog,road('bc','B','C')],target:330,endCity:'C',
 lockedDays:journey.slice(0,1),requiredCities:['B']});
assert.deepEqual(legs(extended).map(l=>l.roadId),['long','long','long','bc']);
assert.throws(()=>solve({...split,endCity:'C',lockedDays:journey.slice(0,1),forbiddenCities:['B']}));
console.log('Drive city constraints and frozen prefixes passed');
