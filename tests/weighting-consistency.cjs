const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const w=new JSDOM('<main></main>',{url:'https://example.test',runScripts:'outside-only'}).window,d=w.document;
w.HTMLElement.prototype.scrollIntoView=()=>{};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
w.HTMLDialogElement.prototype.close=function(){this.open=false};
for(const name of ['weighting-results','weighting-board','weighting-consistency'])w.eval(fs.readFileSync(name+'.js','utf8'));
const {analyze,rankExperts,mount}=w.BAMCO_WEIGHTING_CONSISTENCY;
const form=(bo,ow)=>({best:0,worst:bo.length-1,bo,ow});
const paper=analyze(form([1,2,4,3,8],[8,4,4,2,1]),5);
assert.equal(paper.ratio,1/7);assert.equal(paper.local[3],1/28);assert.equal(paper.bounds.length,0);
const perfect=form([1,2,4],[4,2,1]);assert.equal(analyze(perfect,3).ratio,0);assert.equal(analyze(perfect,3).order.length,0);
assert.equal(analyze(form([1,1,1],[1,1,1]),3).ratio,0);
assert.equal(analyze(form([1,9,9],[9,9,1]),3).ratio,1);
for(const f of [form([1,2,1],[1,1,1]),form([1,9,4],[4,2,1])]){const result=analyze(f,3);assert.equal(result.ratio,null);assert(result.bounds.length);assert(result.order.length)}
const reverse=analyze(form([1,2,3,6],[6,2,3,1]),4);assert(reverse.order.some(([i,j])=>i===1&&j===2));
const tie=analyze(form([1,2,2,6],[6,2,3,1]),4);assert(tie.order.some(([i,j])=>i===1&&j===2));
for(const f of [null,form([1,null,4],[4,2,1]),form([1,2,4],[3,2,1]),{...perfect,best:2},form([1,10,4],[4,2,1])]){assert.equal(analyze(f,3).complete,false);assert.equal(analyze(f,3).ratio,null)}
const section=f=>analyze(f,f.bo.length),good=section(perfect),numerical=section(form([1,2,5],[5,2,1])),ordering=section(form([1,4,4],[4,4,1])),outside=section(form([1,9,4],[4,2,1]));
const rankedInput=[{id:'bound',sections:[outside,good]},{id:'order',sections:[ordering,good]},{id:'silver',sections:[numerical,good]},{id:'gold',sections:[good,good]},{id:'partial',sections:[good]},{id:'sample',sections:[good,good],is_example:true}];
const ranks=rankExperts(rankedInput,[0,1]);
assert.deepEqual(Array.from(ranks,row=>row.id),['gold','silver','order','bound','partial']);
assert.deepEqual(Array.from(ranks,row=>row.rank),[1,2,3,4,null]);
assert.equal(ranks[1].ratio,numerical.ratio/2);assert.equal(ranks[3].ratio,null,'invalid CR never improves the mean');
assert.equal(ranks[4].boundRate,null);assert.equal(ranks[4].completed,1);
assert.equal(rankExperts(rankedInput,[0]).find(row=>row.id==='partial').rank,1,'a partially completed questionnaire may rank in its complete main section');
const tied=rankExperts([{id:'first',sections:[good]},{id:'second',sections:[good]},{id:'third',sections:[numerical]}],[0]);
assert.deepEqual(Array.from(tied,row=>row.rank),[1,1,3]);
assert.deepEqual(Array.from(rankExperts([...rankedInput].reverse(),[0,1]),row=>[row.id,row.rank]),Array.from(ranks,row=>[row.id,row.rank]));
assert(rankExperts(rankedInput,[]).every(row=>row.rank===null));
// Every section has equal influence, independently of its criterion count.
const large=section(form([1,2,3,4,8],[8,2,3,4,1]));
const normalized=rankExperts([{id:'mixed',sections:[large,outside]}],[0,1])[0];
assert.equal(normalized.boundRate,(large.bounds.length/5+outside.bounds.length/3)/2);
assert.equal(normalized.orderRate,(large.order.length/10+outside.order.length/3)/2);
const rows=[{id:'one',name:'<img src=x onerror=alert(1)>',forms:{0:perfect,1:form([1,9,4],[4,2,1])}},{id:'empty',name:'Empty',forms:{}}],before=JSON.stringify(rows);
for(const li of [0,1,2]){
 mount(d.querySelector('main'),{rows,li,groupTitle:g=>'Group '+g,items:g=>['One','Two','Three']});
 assert(!d.querySelector('img[src="x"],[onerror]'));assert.equal(d.querySelectorAll('.wb-rail .wb-link').length,6);assert.equal(d.querySelectorAll('.wb-figure').length,3);assert.equal(d.querySelectorAll('select').length,2);assert.equal(d.querySelector('[data-consistency-group]').options.length,4);
 assert(!d.querySelector('.cc-dialog').open);assert(!d.querySelector('.bw-ranking .bw-table'),'overview uses readable people rows instead of a technical table');
 assert.equal(d.querySelectorAll('.bw-medal-card').length,3);assert(d.querySelector('.bw-ranking .bw-status'),'no overall medals for incomplete questionnaires');
 d.querySelector('[data-rank-scope="main"]').click();assert(d.querySelector('[data-medal="gold"] .bw-medal-name').textContent.includes('<img'));
 assert.equal(d.querySelector('[data-rank-scope="main"]').getAttribute('aria-pressed'),'true');
 d.querySelector('[data-rank-scope="sub"]').click();assert.equal(d.querySelector('[data-rank-scope=sub]').getAttribute('aria-pressed'),'true');
 d.querySelector('[data-rank-scope=\"1\"]').click();assert(!d.querySelector('.bw-ranking .bw-status'));
 assert(d.querySelector('.cc-state[data-tone="peach"]'),'a relative winner with errors is still marked for review');
 d.querySelector('[data-medal="gold"] .cc-why').click();assert(d.querySelector('.cc-dialog').open);assert.equal(d.querySelector('[data-consistency-group]').value,'1');
 assert(!d.querySelector('.cc-numbers').open,'comparison numbers are available on demand');
 const pick=d.querySelector('[data-consistency-group]');pick.value='1';pick.dispatchEvent(new w.Event('change'));assert(d.querySelector('.bw-consistency-note'));assert.equal(JSON.stringify(rows),before);
 d.querySelector('.cc-close').click();assert(!d.querySelector('.cc-dialog').open);
 d.querySelector('.cc-person-row .cc-detail-link').click();assert(d.querySelector('.cc-dialog').open);assert.equal(d.querySelector('[data-consistency-expert]').value,'0');assert.equal(pick.value,'1');
 const expert=d.querySelector('[data-consistency-expert]');expert.value='1';expert.dispatchEvent(new w.Event('change'));assert(!d.querySelector('.bw-consistency-note'));assert(d.querySelector('.bw-status'));
 assert.equal(d.querySelectorAll('.cc-section-winner').length,4);
 d.querySelector('.cc-dialog').dispatchEvent(new w.Event('cancel',{cancelable:true}));assert(!d.querySelector('.cc-dialog').open);
}
const medalRows=[{id:'a',name:'First',forms:{0:perfect}},{id:'b',name:'Second',forms:{0:perfect}},{id:'c',name:'Third',forms:{0:form([1,2,5],[5,2,1])}}];
mount(d.querySelector('main'),{rows:medalRows,li:0,groupTitle:g=>'G'+g,items:()=>['A','B','C']});
d.querySelector('[data-rank-scope="main"]').click();assert(d.querySelector('[data-medal="gold"] .bw-medal-shared'));assert.match(d.querySelector('[data-medal="gold"] .bw-medal-name').textContent,/First.*Second/);assert.equal(d.querySelector('[data-medal="bronze"] .bw-medal-name').textContent,'Third');
mount(d.querySelector('main'),{rows:[],li:0,groupTitle:g=>String(g),items:()=>['A','B','C']});assert(d.querySelector('.bw-status'));
w.close();console.log('PASS expert consistency: published example, bounds and rank conflicts, normalized section/main/overall medal rankings, ties, incomplete forms, translations, details navigation, escaped names and unchanged data.');
