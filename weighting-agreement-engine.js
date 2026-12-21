// Descriptive agreement only. Never read or replace the active assessment weights.
(() => {
'use strict';
const sum = values => values.reduce((a,b) => a+b, 0);
const mean = values => values.length ? sum(values)/values.length : null;
const unit = value => Math.max(0, Math.min(1, value));

// Highest weight ranks first. Use unrounded posterior means and midranks for ties.
function midranks(weights) {
  const order = weights.map((_,j)=>j).sort((a,b)=>weights[b]-weights[a]);
  const ranks = [];
  for (let start=0, end; start<order.length; start=end) {
    end=start+1;
    while (end<order.length && weights[order[start]]===weights[order[end]]) end++;
    for (let k=start; k<end; k++) ranks[order[k]]=(start+end+1)/2;
  }
  return ranks;
}

// With midranks, each respondent's sum of squared deviations already includes
// the tie correction (n³−n−Σ(t³−t))/12. All-flat panels have no ordinal signal.
function concordance(ranks) {
  const n=ranks[0].length, center=(n+1)/2, totals=Array(n).fill(0);
  let squares=0;
  for (const row of ranks) row.forEach((value,j)=>{
    const d=value-center;
    totals[j]+=d;
    squares+=d*d;
  });
  return squares ? unit(sum(totals.map(v=>v*v))/(ranks.length*squares)) : null;
}

function similarity(a,b) {
  return unit(1-0.5*sum(a.map((x,j)=>Math.abs(x-b[j]))));
}

// Each person supplies weights[g] in the original catalog order. Use the same
// cohort across the entire scope, and give every section equal weight.
function aggregate(people,indices,items) {
  if (people.length<2 || !indices.length) return {
    indices, experts:people.map(({id,name})=>({id,name,rank:null,score:null})),
    matrix:[], sections:[], w:null, score:null
  };
  const sections=indices.map(g=>{
    const vectors=people.map(person=>person.weights[g]);
    const ranks=vectors.map(midranks);
    const matrix=vectors.map(a=>vectors.map(b=>similarity(a,b)));
    return {g,vectors,ranks,matrix,w:concordance(ranks)};
  });
  const matrix=people.map((_,i)=>people.map((_,k)=>mean(sections.map(s=>s.matrix[i][k]))));
  const scores=matrix.map((row,i)=>mean(row.filter((_,k)=>k!==i)));
  // Ignore only machine precision differences when awarding a shared rank.
  const keys=scores.map(score=>Number(score.toFixed(12)));
  const order=people.map((_,i)=>i).sort((i,k)=>keys[k]-keys[i]);
  let rank;
  const experts=order.map((i,p)=>{
    if (!p || keys[i]!==keys[order[p-1]]) rank=p+1;
    return {id:people[i].id,name:people[i].name,rank,score:scores[i]};
  });
  const reorder=m=>order.map(i=>order.map(k=>m[i][k]));
  return {
    indices, experts, score:mean(scores), matrix:reorder(matrix),
    w:mean(sections.map(s=>s.w).filter(Number.isFinite)),
    sections:sections.map(({g,vectors,ranks,matrix,w})=>({
      g,w,matrix:reorder(matrix),score:mean(matrix.map((row,i)=>mean(row.filter((_,k)=>k!==i)))),
      items:items(g).map((name,j)=>{
        const weights=order.map(i=>vectors[i][j]), total=sum(weights);
        const min=Math.min(...weights), max=Math.max(...weights);
        const peers=weights.map(x=>(total-x)/(weights.length-1));
        return {g,j,name,min,max,spread:max-min,weights,peers,ranks:order.map(i=>ranks[i][j])};
      })
    }))
  };
}

// A bounded, memory-only cache keyed by worker version + the exact two vectors.
// It contains neither identities nor form records. Failed fits are retryable.
const cache=new Map();
const abortError=()=>new DOMException('Aborted','AbortError');
function fitJobs(jobs,workerUrl,onProgress,signal) {
  const total=jobs.length;
  let next=0, done=0;
  const report=()=>onProgress?.({done,total});
  report();
  if (signal?.aborted) throw abortError();
  if (!total) return;
  return new Promise((resolve,reject)=>{
    const workers=new Set();
    function stop(worker) {
      clearTimeout(worker.timer);
      worker.onmessage=worker.onerror=worker.onmessageerror=null;
      worker.terminate();
      workers.delete(worker);
    }
    function finish(error) {
      signal?.removeEventListener('abort',cancel);
      workers.forEach(stop);
      if (error) reject(error); else resolve();
    }
    const cancel=()=>finish(abortError());
    signal?.addEventListener('abort',cancel,{once:true});
    function assign(worker) {
      if (next>=total) {
        stop(worker);
        if (!workers.size) finish();
        return;
      }
      const id=next++, job=jobs[id];
      function receive(result,broken=false) {
        if (!workers.has(worker)) return;
        clearTimeout(worker.timer);
        const weights=result?.weights;
        if (!Array.isArray(weights) || weights.length!==job.judgments[0].best.length ||
            !weights.every(w=>Number.isFinite(w) && w>=0 && w<=1) || Math.abs(sum(weights)-1)>1e-8) {
          job.reason='error';
        } else if (result.diagnostics?.converged===false) {
          job.reason='convergence';
        } else {
          job.weights=weights;
          if (cache.size>=1024) cache.delete(cache.keys().next().value);
          cache.set(job.key,weights);
        }
        done++;
        if (broken) {
          stop(worker);
          if (!workers.size) {
            while (next<total) { jobs[next++].reason='error'; done++; }
            finish();
          }
        }
        report();
        if (workers.has(worker)) assign(worker);
      }
      worker.onmessage=({data})=>{ if (data?.id===id) receive(data.result); };
      worker.onerror=worker.onmessageerror=()=>receive(null,true);
      worker.timer=setTimeout(()=>receive(null,true),60000);
      // One respondent, no parent, no options: identical to Individual results.
      try { worker.postMessage({id,judgments:job.judgments}); }
      catch { receive(null,true); }
    }
    const limit=Math.min(total,4,Math.max(1,(window.navigator?.hardwareConcurrency || 3)-1));
    for (let i=0; i<limit; i++) {
      try { workers.add(new Worker(workerUrl)); } catch { break; }
    }
    if (!workers.size) {
      jobs.forEach(job=>job.reason='error');
      done=total;
      finish();
      report();
    } else workers.forEach(assign);
  });
}

async function run({rows,indices,items,workerUrl,onProgress,signal}) {
  if (signal?.aborted) throw abortError();
  const api=window.BAMCO_BAYES_RESULTS;
  const issues=[], excluded=[], candidates=[], pending=new Map(), tasks=new Map();
  indices=[...new Set(indices)];
  const counts=new Map(indices.map(g=>[g,items(g).length]));
  for (const row of rows) {
    if (row.is_example) continue;
    const {id,name}=row;
    const incomplete=indices.filter(g=>!api.complete(row.forms?.[g],counts.get(g)));
    if (incomplete.length) {
      excluded.push({id,name,incomplete,completed:indices.length-incomplete.length,total:indices.length});
    } else candidates.push(row);
  }
  if (candidates.length<2) return {...aggregate(candidates,indices,items),issues,excluded};
  for (const row of candidates) {
    const fits=indices.map(g=>{
      const judgments=api.judgments([row],g);
      const key=JSON.stringify([workerUrl,judgments]);
      if (cache.has(key)) return {weights:cache.get(key)};
      if (!pending.has(key)) pending.set(key,{key,judgments});
      return pending.get(key);
    });
    tasks.set(row,fits);
  }
  await fitJobs([...pending.values()],workerUrl,onProgress,signal);
  if (signal?.aborted) throw abortError();
  const people=[];
  for (const [{id,name},fits] of tasks) {
    const weights={};
    fits.forEach((fit,k)=>{
      const g=indices[k];
      if (fit.weights) weights[g]=fit.weights;
      else issues.push({id,name,g,reason:fit.reason});
    });
    if (fits.every(f=>f.weights)) people.push({id,name,weights});
  }
  return {...aggregate(people,indices,items),issues,excluded};
}
window.BAMCO_AGREEMENT_ENGINE={run,aggregate};
})();
