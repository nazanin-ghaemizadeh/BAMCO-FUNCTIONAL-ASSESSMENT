const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');
const w = {};
vm.runInNewContext(fs.readFileSync('snapshot-merge.js','utf8'), {window:w});
const merge = (...args) => structuredClone(w.BAMCO_RECONCILE(...args));
const time = i => new Date(Date.UTC(2026, 11, 21, 12, 0, i)).toISOString();
const event = i => ({at:time(i),action:'reportChange'});
const doc = results => ({missions:{'results:general':results}});
const results = merged => merged.snapshot.missions['results:general'];
const key = 'drive:fa:opinion-1';
const technical = i => ({
  at:time(i), fingerprint:'run'+i, prompt:'prompt'+i,
  report:{suggestions:Array.from({length:5},()=>({improvementOpportunity:'test'+i,probableCauses:[]}))}
});
const alignment = i => ({
  caseId:'case-a',at:time(i),opinionVersion:'version'+i,stamp:'stamp'+i,
  report:{claims:[{quote:'opinion'+i,verdict:'insufficient',reason:'missing',supports:[],opposes:[]}],omissions:[]},
  tests:[{title:'test'+i,citations:[]}]
});

test('independent reviews and their history survive simultaneous saves',()=>{
  const a=doc({technicalReview:technical(1),history:[event(1)]});
  const b=doc({alignmentReviews:{[key]:alignment(2)},history:[event(2)]});
  const original=structuredClone([a,b]);
  const merged=merge({missions:{}},a,b);
  assert.deepEqual(merged.conflicts,[]);
  assert.deepEqual(results(merged),{technicalReview:technical(1),alignmentReviews:{[key]:alignment(2)},history:[event(1),event(2)]});
  assert.deepEqual([a,b],original);
});

test('each report is chosen intact by instant, with independent opinion and language keys',()=>{
  const base=doc({technicalReview:technical(1), alignmentReviews:{[key]:alignment(1)}});
  const mine=doc({technicalReview:technical(5),alignmentReviews:{[key]:alignment(3),'drive:en:opinion-1':alignment(4)}});
  const theirs=doc({technicalReview:{...technical(2),at:'2026-12-21T15:30:02+03:30'},alignmentReviews:{[key]:alignment(6),'drive:fa:opinion-2':alignment(1)}});
  for(const preferServer of [true,false]){
    const merged=merge(base,mine,theirs,preferServer);
    assert.deepEqual(merged.conflicts,[]);
    assert.deepEqual(results(merged), {technicalReview:technical(5),alignmentReviews:{[key]:alignment(6),'drive:en:opinion-1':alignment(4),'drive:fa:opinion-2':alignment(1)}});
  }
});

test('omitted results or incomplete reruns never remove the previous complete report',()=>{
  const saved={technicalReview:technical(4),alignmentReviews:{[key]:alignment(5)}};
  const before=doc(saved);
  for(const missing of [{},{missions:{}},doc({}),doc({technicalReview:null,alignmentReviews:{}}),
    doc({technicalReview:{at:time(6)},alignmentReviews:{[key]:{at:time(7),report:{claims:[]}}}}),
    doc({technicalReview:{at:time(8),report:{suggestions:[{}]}},alignmentReviews:{[key]:{...alignment(9),report:{claims:[null],omissions:[]}}}}),
    doc({technicalReview:technical(2),alignmentReviews:{[key]:alignment(1)}})]){
    for (const merged of [merge(before,missing,before),merge(before,before,missing),merge(before,missing,missing)]) {
      assert.deepEqual(results(merged),saved);
      assert.deepEqual(merged.conflicts,[]);
    }
  }
});

test('never import foreign case results, including when a key is absent locally',()=>{
  const foreign=doc({technicalReview:{...technical(6),caseId:'case-b'},alignmentReviews:{[key]:{...alignment(6),caseId:'case-b'}}});
  const stored=doc({technicalReview:technical(2),alignmentReviews:{[key]:alignment(1)}});
  assert.deepEqual(results(merge(stored,foreign,stored)),stored.missions['results:general']);
  const empty=results(merge({},foreign,{},false,'case-a'));
  assert(!empty?.technicalReview && !empty?.alignmentReviews?.[key]);
});

test('history keeps the latest 300 events without changing unrelated conflict choices',()=>{
  const records = Array.from({length:300},(_,i)=>event(i));
  const base=doc({photos:{cover:'base'},history:records});
  const mine=doc({photos:{cover:'mine'},history:[...records,event(300)]});
  const theirs=doc({photos:{cover:'theirs'},history:[{action:'reportChange',at:time(299)},event(301)]});
  for(const preferServer of [true,false]){
    const merged=merge(base,mine,theirs,preferServer);
    assert.deepEqual(merged.conflicts.map(c=>c.path),[['missions','results:general','photos','cover']]);
    assert.equal(results(merged).photos.cover,preferServer?'theirs':'mine');
    assert.deepEqual(results(merged).history,[...records.slice(2),event(300),event(301)]);
  }
});
