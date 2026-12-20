const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const w=new JSDOM('<main></main>',{url:'https://example.test',runScripts:'outside-only'}).window,d=w.document;
w.HTMLElement.prototype.scrollIntoView=()=>{};
for(const name of ['weighting-results','weighting-consistency'])w.eval(fs.readFileSync(name+'.js','utf8'));
const {analyze,mount}=w.BAMCO_WEIGHTING_CONSISTENCY;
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
const rows=[{id:'one',name:'<img src=x onerror=alert(1)>',forms:{0:perfect,1:form([1,9,4],[4,2,1])}},{id:'empty',name:'Empty',forms:{}}],before=JSON.stringify(rows);
for(const li of [0,1,2]){
 mount(d.querySelector('main'),{rows,li,groupTitle:g=>'Group '+g,items:g=>['One','Two','Three']});
 assert(!d.querySelector('img'));assert.equal(d.querySelectorAll('select').length,2);assert.equal(d.querySelectorAll('select')[1].options.length,4);
 const pick=d.querySelectorAll('select')[1];pick.value='1';pick.dispatchEvent(new w.Event('change'));assert(d.querySelector('.bw-consistency-note'));assert.equal(JSON.stringify(rows),before);
 const expert=d.querySelector('select');expert.value='1';expert.dispatchEvent(new w.Event('change'));assert(!d.querySelector('.bw-consistency-note'));assert(d.querySelector('.bw-status'));
}
mount(d.querySelector('main'),{rows:[],li:0,groupTitle:g=>String(g),items:()=>['A','B','C']});assert(d.querySelector('.bw-status'));
w.close();console.log('PASS expert consistency: published example, exact consistency, rank/tie conflicts, best/worst bounds, BW=1, incomplete data, translations, escaped names and read-only review.');
