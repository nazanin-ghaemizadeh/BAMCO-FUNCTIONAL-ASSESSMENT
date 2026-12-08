'use strict';
let runtime;
self.onmessage=async({data})=>{
 try{
  importScripts(data.modelUrl,data.solverUrl);
  const O=self.BAMCO_DURABILITY_OPTIMIZER;
  self.postMessage({type:'progress',message:'در حال بررسی بانک مسیر و ساخت مدل…'});
  const prepared=O.prepare(data.input);
  if(prepared.errors.length){self.postMessage({type:'result',result:{errors:prepared.errors,warnings:prepared.warnings}});return;}
  runtime??=await Module({locateFile:()=>data.wasmUrl,print:()=>{},printErr:()=>{}});
  const seconds=Math.max(1,Math.min(180,Number(data.seconds)||30)),began=performance.now();let candidate=null;
  for(const size of [4,10]){
   const seed=O.aggregate(O.seedInput(data.input,size));if(seed.errors)continue;
   self.postMessage({type:'progress',message:'در حال ساخت حلقه‌های متصل برای حالت‌های بار…'});
   const first=O.solve(runtime,seed.lp,{time_limit:Math.max(1,seconds*.18),mip_rel_gap:0,output_flag:false,random_seed:7});
   try{candidate=O.pack(seed,first);if(O.validate(prepared,candidate.days).length)candidate=null;else{candidate.lowerBound=prepared.lowerBound+prepared.prefix.length;candidate.optimal=candidate.dayCount===candidate.lowerBound;candidate.status=candidate.optimal?'Optimal':'Feasible';candidate.warnings=prepared.warnings;break;}}catch{}
  }
  if(candidate?.optimal){self.postMessage({type:'result',result:candidate});return;}
  const maxDays=candidate?candidate.remainingDays-1:prepared.maxDays;
  const built=O.model({...data.input,maxDays});
  if(built.errors){if(candidate){candidate.optimal=maxDays<prepared.lowerBound;candidate.status=candidate.optimal?'Optimal':'Feasible';}self.postMessage({type:'result',result:candidate||{errors:built.errors,warnings:prepared.warnings}});return;}
  self.postMessage({type:'progress',message:candidate?'برنامهٔ معتبر '+candidate.dayCount.toLocaleString('fa-IR')+'روزه پیدا شد؛ در حال بررسی برنامهٔ کوتاه‌تر…':'در حال بررسی مدل کامل بانک مسیر…',stats:built.stats});
  const solved=O.solve(runtime,built.lp,{time_limit:Math.max(1,seconds-(performance.now()-began)/1000),mip_rel_gap:0,output_flag:false,random_seed:7});
  let result;
  if(solved.Status==='Infeasible')result=candidate?{...candidate,optimal:true,status:'Optimal'}:{errors:['در محدودهٔ '+built.input.maxDays.toLocaleString('fa-IR')+' روز باقی‌مانده، برنامه‌ای با همهٔ شروط وجود ندارد. حد روزهای جستجو، سهم جاده‌ها و مسافت مسیرهای بانک را بررسی کنید.'],warnings:built.input.warnings,status:solved.Status};
  else{try{result=O.decode(built,solved);}catch(error){result=candidate||{errors:[solved.Status==='Time limit reached'?'زمان جستجو تمام شد و هنوز برنامهٔ معتبر پیدا نشده است؛ زمان جستجو را افزایش دهید.':'برنامهٔ معتبر پیدا نشد: '+error.message],warnings:built.input.warnings,status:solved.Status};}}
  self.postMessage({type:'result',result});
 }catch(error){self.postMessage({type:'error',message:'محاسبه انجام نشد: '+error.message});}
};
