const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<html lang="fa" dir="rtl"><body><button id="nav"><svg><path/></svg><span>نظرات ارزیابان</span></button><button id="portalClose" aria-label="بستن">×</button><button id="portalReveal" aria-pressed="false" aria-label="نمایش رمز عبور"><svg/></button><button id="dayFormExcel" aria-label="دانلود اکسل فرم روزانه"><svg/></button><button id="prefix">➕ افزودن سرنشین</button><button id="score">۸ / ۱۰</button><button id="download" data-minutes-download><svg/></button><button id="photo" data-evidence><img src="photo.jpg"></button><button id="chart" class="rd-quality-track"><i></i></button><button id="options"><span class="vehicle-dropdown-arrow">⌄</span><span>گزینه‌ها</span></button></body></html>',{runScripts:'outside-only'});
const w=dom.window,d=w.document,$=id=>d.getElementById(id);
w.eval(fs.readFileSync('text-buttons.js','utf8'));
const tick=()=>new Promise(r=>setTimeout(r,5));
(async()=>{
 await tick();
 assert.equal($('nav').textContent,'نظرات ارزیابان');
 assert.equal($('portalClose').textContent,'بستن');
 assert.equal($('portalReveal').textContent,'نمایش');
 assert.equal($('dayFormExcel').textContent,'دانلود اکسل فرم روزانه');
 assert.equal($('prefix').textContent.trim(),'افزودن سرنشین');
 assert.equal($('score').textContent,'۸ / ۱۰');
 assert.equal($('download').textContent,'دانلود');
 assert($('photo').querySelector('img')&&!$('photo').querySelector('[data-text-button-generated]'));
 assert($('chart').querySelector('i')&&!$('chart').querySelector('[data-text-button-generated]'));
 $('portalReveal').setAttribute('aria-pressed','true');await tick();assert.equal($('portalReveal').textContent,'پنهان');
 $('dayFormExcel').setAttribute('aria-label','Download Excel');await tick();assert.equal($('dayFormExcel').textContent,'Download Excel');
 for(const kind of ['technical','alignment']){const exportButton=d.createElement('button');exportButton.dataset.reviewExcel=kind;exportButton.setAttribute('aria-label','خروجی اکسل');exportButton.innerHTML='<svg><path/></svg>';d.body.append(exportButton);await tick();assert.equal(exportButton.textContent,'');assert(!exportButton.querySelector('[data-text-button-generated]'));}
 const control=d.createElement('button');control.innerHTML='<svg></svg> ویرایش';let clicked=0;control.onclick=()=>clicked++;d.body.append(control);await tick();control.click();assert.equal(clicked,1);assert.equal(control.textContent.trim(),'ویرایش');
 control.innerHTML='<svg/><span>ذخیره</span>';await tick();assert(!control.hasAttribute('data-text-button-only-label'));assert.equal(control.textContent,'ذخیره');
 d.documentElement.lang='en';await tick();assert.equal($('download').textContent,'Download');
 assert.equal(d.querySelectorAll('#dayFormExcel [data-text-button-generated]').length,1);
 console.log('PASS text-only buttons, dynamic labels, multilingual updates and preserved actions/media');
 w.close();
})().catch(err=>{w.close();console.error(err);process.exitCode=1});
