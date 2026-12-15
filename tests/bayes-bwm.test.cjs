'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script = path.join(__dirname,'../bayes-bwm.js');
require(script);
const {solve} = globalThis.BayesBwm;
const near = (x, y, tolerance = 1e-10) => assert.ok(Math.abs(x - y) < tolerance, x+' vs '+y);
const sum = a => a.reduce((x,y) => x+y, 0);
const first = {best:[1, 2, 6], worst:[6, 3, 1]};
const second = {best:[1, 4, 8], worst:[8, 2, 1]};
const third = {best:[2, 1, 6], worst:[3, 6, 1]};

function verify(r) {
  near(sum(r.weights), 1);
  assert.ok(r.diagnostics.converged);
  r.weights.forEach((v, i) => {
    const [lo, hi] = r.intervals[i];
    assert.ok(0 <= lo && lo <= v && v <= hi && hi <= 1);
    const d = r.densities[i];
    assert.equal(d.length, 201);
    assert.ok(d.every(x => Number.isFinite(x) && x >= 0));
    near((sum(d) - (d[0] + d[200])/2) / 200, 1);
    r.weights.forEach((_, j) => {
      near(r.overlap[i][j], r.overlap[j][i]);
      assert.ok(r.overlap[i][j] >= 0 && r.overlap[i][j] <= 1);
      near(r.probability[i][j] + r.probability[j][i], 1);
      assert.ok(r.probability[i][j] >= 0 && r.probability[i][j] <= 1);
    });
  });
}

// Independent numerical integration of the one-respondent model.
const single = solve([first]);
verify(single);
[0.55634,0.32041,0.12325].forEach((v,j) => near(single.weights[j], v, 0.008));
near(single.probability[0][1], 0.8584, 0.02);

// Reference estimates from importance sampling with 8 million prior draws.
const group = solve([first,second,third]);
verify(group);
[0.5137,0.3469,0.1394].forEach((v,j) => near(group.weights[j], v, 0.01));
near(group.probability[0][1], 0.838, 0.025);
near(group.overlap[0][1], 0.346, 0.04);
assert.deepEqual(group, solve([third,first,second]));

// For two criteria q reverses w. The marginal of the first criterion
// under this respondent is exactly Beta(2*9+1, 2*1+1).
const pair = solve([{best:[1,9], worst:[9,1]}]);
verify(pair);
near(pair.weights[0], 19 / 22, 0.008);
const fixed = solve([{best:[1], worst:[1]}]);
verify(fixed);
assert.deepEqual(fixed.weights,[1]);

// An exact symmetry of the panel should not create a spurious difference.
const tied = solve([first,third]);
verify(tied);
near(tied.weights[0],tied.weights[1]);
near(tied.overlap[0][1],1);
near(tied.probability[0][1],0.5);
const equal = solve([{best:Array(15).fill(1),worst:Array(15).fill(1)}]);
verify(equal);
for (const w of equal.weights) near(w,1/15);
const many = Array.from({length:5}, (_,i) => ({
  best:Array.from({length:22}, (_,j) => 1+(j+i)%9),
  worst:Array.from({length:22}, (_,j) => 9-(j+i)%9)
}));
verify(solve(many));

// Missing or unfinished answers must not become zero-valued comparisons.
for (const rows of [[],[{}],[null],[{best:[1,null],worst:[1,1]}],
  [first, {best:[1,9],worst:[9,1]}],[{best:[1,10],worst:[9,1]}],
  [{best:[1,1.5],worst:[1,1]}],[{best:[1,2],worst:[2,2]}]])
  assert.throws(() => solve(rows), /BWM_INVALID_JUDGMENTS/);

const messages = [];
const scope = vm.createContext({postMessage:m => messages.push(m)});
vm.runInContext('globalThis.WorkerGlobalScope = Object;', scope);
vm.runInContext(fs.readFileSync(script, 'utf8'), scope);
scope.onmessage({data:{id:5,judgments:[first],options:{draws:300}}});
scope.onmessage({data:{id:6,judgments:[]}});
assert.equal(messages[0].id,5);
near(messages[0].result.weights[0],0.556,0.03);
assert.equal(messages[1].id,6);
assert.equal(messages[1].error,'BWM_INVALID_JUDGMENTS');
scope.onmessage({data:{id:7,judgments:[first],main:[first],parentIndex:1}});
const combined = messages[2].result;
near(combined.parentWeight,single.weights[1]);
near(sum(combined.globalWeights),single.weights[1]);
near(combined.globalWeights[0],single.weights[1]*single.weights[0]);
scope.onmessage({data:{id:8,judgments:[first],main:[first,second],parentIndex:1}});
assert.equal(messages[3].error,'BWM_PANEL_MISMATCH');
console.log('Bayesian BWM posterior, overlap, symmetry and worker tests passed');
