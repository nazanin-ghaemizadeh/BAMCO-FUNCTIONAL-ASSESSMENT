const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {JSDOM}=require('jsdom');
const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
(async()=>{
 const dom=new JSDOM('<html lang="fa"><body><textarea data-fr-note>لرزش ندارد</textarea><span data-local-comment>لرزش ندارد</span></body></html>',{runScripts:'outside-only'});
 const w=dom.window,d=w.document,requests=[];
 w.BAMCO_PORTAL={token:async()=>'test'};
 w.fetch=async(url,{body})=>{
  const {lang,texts}=JSON.parse(body);
  requests.push({lang,texts});
  if(requests.length===2)return {ok:false};
  return {ok:true,json:async()=>({translations:texts.map(()=>lang==='en'?'No vibration':'无振动')})};
 };
 w.eval(fs.readFileSync('comment-translation.js','utf8'));
 const note=d.querySelector('[data-local-comment]'),field=d.querySelector('textarea');
 d.documentElement.lang='en';await tick();
 assert.equal(note.textContent,'No vibration');
 assert.equal(d.querySelector('.comment-preview span').textContent,'No vibration');
 assert.equal(requests.length,1);assert.deepEqual(requests[0].texts,['لرزش ندارد']);
 assert.equal(field.value,'لرزش ندارد');
 d.documentElement.lang='zh';await tick();
 note.querySelector('button').click();await tick();
 assert.equal(note.textContent,'无振动');
 d.documentElement.lang='fa';await tick();
 assert.equal(note.textContent,field.value);
 assert(!field.hasAttribute('data-comment-source'));
 const source={lang:'en',blocks:[{kind:'analysis',rows:[['مشاهده','استاندارد\nhttps://example.test/']]},{kind:'notes',rows:[['Day 1','لرزش ندارد']]}]};
 await w.BAMCO_COMMENTS.translateReport(source);
 assert.deepEqual(source.blocks[0].rows[0],['No vibration','No vibration\nhttps://example.test/']);
 assert.equal(source.blocks[1].rows[0][1],'No vibration');
 assert(!requests.some(r=>r.texts.some(t=>t.includes('https://'))));
 const terms=['دنده کمک سنگین (Low Range)','نسبت خزشی (Crawl Ratio)','مانع متقاطع (Cross-Axle)',
  'دامنه حرکت چرخ (Wheel Travel)','دسته‌دنده ستونی (Column Shifter)','اینترکولر آب به هوا (Water-to-Air)',
  'بررسی صدای Squeak/Rattle/Buzz از داشبورد'];
 const before=requests.length,standard={lang:'fa',blocks:[{rows:[terms.slice()]}]};
 await w.BAMCO_COMMENTS.translateReport(standard);
 assert.deepEqual(standard.blocks[0].rows[0],terms);
 assert.equal(requests.length,before);
 await w.BAMCO_COMMENTS.translateReport({lang:'en',blocks:[{rows:[[terms[0]]]}]});
 assert.deepEqual(requests.at(-1),{lang:'en',texts:[terms[0]]});
 dom.window.close();
 if(require('node:module').stripTypeScriptTypes){
  let handler,allowed=false,called=0;
  const src=fs.readFileSync('supabase/functions/assessment-comment-translation/index.ts','utf8');
  vm.runInNewContext(require('node:module').stripTypeScriptTypes(src),{
   Response,AbortSignal,Deno:{serve:fn=>handler=fn,env:{get:()=> 'test'}},
   fetch:async(url,{body})=>{
    if(url.endsWith('bamco_access_profile'))return Response.json({grants:allowed?['results']:[]});
    called++;assert.equal(JSON.parse(body).store,false);
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({translations:['No vibration']})}]}]});
   }
  });
  const post=(lang='en')=>handler(new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer fixture'},body:JSON.stringify({lang,texts:['لرزش ندارد']})}));
  assert.equal((await post()).status,403);allowed=true;
  assert.equal((await post('fr')).status,400);assert.equal(called,0);
  assert.deepEqual(await (await post()).json(),{translations:['No vibration']});
 }
 console.log('PASS comment translations, source preservation, retry, permissions and response format');
})().catch(err=>{console.error(err);process.exit(1)});
