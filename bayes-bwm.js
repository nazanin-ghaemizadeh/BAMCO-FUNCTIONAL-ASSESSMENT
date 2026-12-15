/* Bayesian best–worst method. Runs as a classic Web Worker or a plain script.
 * Mohammadi & Rezaei, Omega 96 (2020) 102075, equations 20–25.
 * Inputs retain criterion order: best = best-to-others, worst = others-to-worst.
 * A single respondent has a flat Dirichlet prior directly on their weights.
 * The group model uses Dir(1) on group weights g, Gamma(2, rate=0.1) on
 * concentration c and Dir(c*g) on each respondent's weights.
 */
(() => {
  'use strict';
  const SHAPE = 2, RATE = 0.1, GRID = 200, CHAINS = 2;
  const sum = a => a.reduce((x, y) => x + y, 0);

  // Deterministic independent random streams. Uniform draws exclude both endpoints.
  function randomStream(seed) {
    let extra;
    function uniform() {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296;
    }
    function normal() {
      if (extra !== undefined) { const z = extra; extra = undefined; return z; }
      const r = Math.sqrt(-2 * Math.log(uniform())), angle = 2 * Math.PI * uniform();
      extra = r * Math.sin(angle);
      return r * Math.cos(angle);
    }
    return { uniform, normal };
  }

  // Shift to x >= 8 then use the Stirling expansion and its derivative.
  function logGamma(x) {
    let adjust = 0;
    while (x < 8) { adjust -= Math.log(x); x++; }
    const a = 1 / x, b = a * a;
    return adjust + (x - 0.5) * Math.log(x) - x + 0.9189385332046727 +
      a * (1/12 + b * (-1/360 + b * (1/1260 + b * (-1/1680 + b/1188))));
  }
  function psi(x) {
    let adjust = 0;
    while (x < 8) { adjust -= 1 / x; x++; }
    const b = 1 / (x * x);
    return adjust + Math.log(x) - 0.5 / x -
      b * (1/12 + b * (-1/120 + b * (1/252 + b * (-1/240 + b/132))));
  }

  function sample(panel, n, draws, warmup, seed) {
    const { uniform, normal } = randomStream(seed);
    const k = panel.length, group = k > 1, start = n * k;
    const h = start + n, dim = group ? h + 1 : start;
    const totals = panel.map(({best, worst}) => [sum(best), sum(worst)]);
    const q = new Float64Array(dim), p = new Float64Array(dim), scale = new Float64Array(dim);
    const trial = new Float64Array(dim), grad = new Float64Array(dim);
    const plus = new Float64Array(n), minus = new Float64Array(n);
    const alpha = new Float64Array(n).fill(1), logWeights = new Float64Array(n);
    const output = Array.from({length: n}, () => new Float64Array(draws));

    // Softmax logits are constrained to the zero-sum subspace. This removes
    // the translation symmetry. Its Jacobian is proportional to prod(weights).
    // For z, log likelihood = worst.log softmax(z) + best.log softmax(-z).
    // Bad trial trajectories are rejected rather than clipped into the support.
    function evaluate(z) {
      let value = 0;
      const c = group ? Math.exp(z[h]) : n;
      if (group) {
        if (!(c > 0 && Number.isFinite(c))) return -Infinity;
        let s = 0;
        for (let j = 0; j < n; j++) s += alpha[j] = Math.exp(z[start + j]);
        const l = Math.log(s);
        value = SHAPE * z[h] - RATE * c + k * logGamma(c);
        for (let j = 0; j < n; j++) {
          const a = alpha[j] = c * alpha[j] / s;
          if (!(a > 0)) return -Infinity;
          value += z[start + j] - l - k * logGamma(a);
          logWeights[j] = -k * psi(a);
        }
      }
      for (let i = 0, offset = 0; i < k; i++, offset += n) {
        const {best, worst} = panel[i], nb = totals[i][0], nw = totals[i][1] + c;
        let sp = 0, sm = 0;
        for (let j = 0; j < n; j++) {
          const exp = Math.exp(z[offset + j]);
          sp += plus[j] = exp;
          sm += minus[j] = 1 / exp;
        }
        const lp = Math.log(sp);
        value -= nw * lp + nb * Math.log(sm);
        for (let j = 0; j < n; j++) {
          const d = worst[j] + alpha[j] - best[j];
          value += d * z[offset + j];
          grad[offset + j] = d - nw * plus[j] / sp + nb * minus[j] / sm;
          if (group) logWeights[j] += z[offset + j] - lp;
        }
      }
      if (group) {
        let v = 0;
        for (let j = 0; j < n; j++) v += alpha[j] * logWeights[j];
        grad[h] = SHAPE - RATE * c + k * c * psi(c) + v;
        for (let j = 0; j < n; j++)
          grad[start + j] = 1 + alpha[j] * (logWeights[j] - (n + v) / c);
      }
      return value;
    }

    // Center logits and momenta after preconditioning. A common scale within
    // each simplex preserves the zero-sum subspace throughout each trajectory.
    function center(v) {
      for (let i = 0; i < dim - 1; i += n) {
        let average = 0;
        for (let j = 0; j < n; j++) average += v[i+j];
        for (let j = 0; j < n; j++) v[i+j] -= average / n;
      }
    }
    function metric(c) {
      for (let i = 0; i < k; i++)
        scale.fill(Math.sqrt(n / (totals[i][0] + totals[i][1] + c)), n * i, n * (i+1));
      if (group) {
        scale.fill(1 / Math.sqrt(1 + k * (0.7 + c / n)), start, h);
        scale[h] = 1 / Math.sqrt(SHAPE + k * (n - 1) * 0.7 + RATE * c);
      }
    }
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < n; j++) {
        const base = 0.5 * Math.log(panel[i].worst[j] / panel[i].best[j]);
        q[n*i+j] = base + 0.14 * normal();
        if (group) q[start+j] += base / k;
      }
    }
    if (group) q[h] = Math.log(SHAPE / RATE) + 0.27 * normal();
    center(q);
    metric(group ? Math.exp(q[h]) : n);
    let current = evaluate(q), step = 0.45, averageStep = 0, accepted = 0;
    // Random-length Hamiltonian Monte Carlo. Adapt only during warm-up.
    for (let t = -warmup; t < draws; t++) {
      if (group && (t === -Math.floor(0.75 * warmup) || t === -Math.floor(0.5 * warmup)))
        metric(Math.exp(q[h]));
      const eps = step * (0.9 + 0.2 * uniform());
      const jumps = Math.min(120, Math.max(2, Math.round((1.1 + 2.4 * uniform()) / eps)));
      for (let j = 0; j < dim; j++) p[j] = normal();
      center(p);
      let energy = 0;
      for (let j = 0; j < dim; j++) {
        energy += p[j] * p[j];
        p[j] += 0.5 * eps * scale[j] * grad[j];
      }
      trial.set(q);
      let proposed;
      for (let leap = 0; leap < jumps; leap++) {
        for (let j = 0; j < dim; j++) trial[j] += eps * scale[j] * p[j];
        proposed = evaluate(trial);
        if (!Number.isFinite(proposed)) break;
        const dt = leap === jumps - 1 ? eps * 0.5 : eps;
        for (let j = 0; j < dim; j++) p[j] += dt * scale[j] * grad[j];
      }
      for (let j = 0; j < dim; j++) energy -= p[j] * p[j];
      const ratio = proposed - current + 0.5 * energy;
      const accept = Number.isFinite(ratio) ? Math.min(1, Math.exp(ratio)) : 0;
      if (uniform() < accept) {
        q.set(trial);
        current = proposed;
        if (t >= 0) accepted++;
      } else {
        evaluate(q); // Restore the gradient at the retained state.
      }
      if (t < 0) {
        step = Math.min(1.15, Math.max(0.025, step * Math.exp(0.14 * (accept - 0.84))));
        if (t >= -Math.floor(warmup / 3)) averageStep += step;
        if (t === -1) step = averageStep / Math.floor(warmup / 3);
      } else {
        let total = 0;
        for (let j = 0; j < n; j++) total += output[j][t] = Math.exp(q[(group ? start : 0)+j]);
        for (let j = 0; j < n; j++) output[j][t] /= total;
      }
    }
    return { output, accepted };
  }

  // Split-chain R-hat and a batch-means estimate of effective sample size.
  function diagnostics(chains, weights) {
    const n = weights.length, m = chains[0].output[0].length / 2;
    const draws = 2 * m * CHAINS, batch = Math.floor(Math.sqrt(2 * m));
    const acceptance = sum(chains.map(c => c.accepted)) / draws;
    let rHat = 1, minEss = draws;
    for (let j = 0; j < n; j++) {
      let within = 0, between = 0, batchSum = 0, count = 0;
      for (const {output} of chains) {
        const values = output[j];
        for (let l = 0; l < 2; l++) {
          const half = values.subarray(l*m, l*m + m), mean = sum(half) / m;
          between += (mean - weights[j]) ** 2;
          for (const x of half) within += (x - mean) ** 2;
        }
        for (let i = 0; i + batch <= values.length; i += batch) {
          const mean = sum(values.subarray(i, i + batch)) / batch;
          batchSum += (mean - weights[j]) ** 2;
          count++;
        }
      }
      within /= 2 * CHAINS * (m - 1);
      between /= 2 * CHAINS - 1;
      if (!(within > 0 && batchSum > 0)) throw new Error('BWM_NO_VARIATION');
      rHat = Math.max(rHat, Math.sqrt(1 - 1/m + between / within));
      minEss = Math.min(minEss, draws * within * (count - 1) / (batch * batchSum));
    }
    return { method: 'HMC', draws, chains: CHAINS, rHat, minEss: Math.floor(minEss),
      acceptance, converged: rHat < 1.05 && minEss >= 100 && acceptance > 0.4 };
  }

  // Boundary-reflected Gaussian KDE on [0,1] with a binned convolution.
  function density(sorted, mean, effective) {
    const bins = 5 * GRID, counts = new Float64Array(bins + 1);
    let variance = 0;
    for (const x of sorted) {
      const t = x * bins, i = Math.floor(t);
      counts[i] += 1 - (t - i);
      if (i < bins) counts[i+1] += t - i;
      variance += (x - mean) ** 2;
    }
    const sd = Math.sqrt(variance / sorted.length);
    const sigma = Math.max(1.25, 0.9 * sd * bins * effective ** (-0.2));
    const radius = Math.min(bins, Math.ceil(4 * sigma));
    const kernel = Array.from({length: radius + 1}, (_,i) => Math.exp(-0.5 * (i / sigma) ** 2));
    const curve = new Float64Array(bins + 1);
    for (let i = 0; i <= bins; i++) if (counts[i] > 0) {
      const m = counts[i];
      curve[i] += kernel[0] * m;
      for (let j = 1; j <= radius; j++) {
        curve[Math.abs(i-j)] += kernel[j] * m;
        curve[i+j > bins ? 2*bins-i-j : i+j] += kernel[j] * m;
      }
    }
    curve[0] *= 2; curve[bins] *= 2;
    const normalize = a => {
      const s = (a.length - 1) / (sum(a) - (a[0] + a[a.length - 1]) / 2);
      return Array.from(a, x => x * s);
    };
    return { fine: normalize(curve), display: normalize(curve.filter((_,i) => i % 5 === 0)) };
  }

  // Pool exchangeable marginals. If swapping two columns only permutes
  // respondents, their posteriors are identical. Avoid a spurious ranking
  // due solely to Monte Carlo noise, especially on all-equal forms.
  function classes(panel, n) {
    const rows = panel.map(({best, worst}) => best.map((x, i) => 10*x + worst[i]));
    const key = row => row.join('');
    const original = rows.map(key).sort();
    const signatures = Array.from({length:n}, (_,j) => rows.map(row => row[j]).sort().join(''));
    function same(i, j) {
      if (signatures[i] !== signatures[j]) return false;
      if (rows.every(row => row[i] === row[j])) return true;
      const swapped = rows.map(row => {
        const copy = row.slice();
        copy[i] = row[j]; copy[j] = row[i];
        return key(copy);
      }).sort();
      return original.every((v, k) => v === swapped[k]);
    }
    const groups = [];
    for (let i = 0; i < n; i++) {
      const found = groups.find(g => same(i, g[0]));
      if (found) found.push(i);
      else groups.push([i]);
    }
    return groups;
  }

  function solve(judgments, options = {}) {
    const n = judgments?.[0]?.best?.length;
    if (!Array.isArray(judgments) || !n || n > 128 ||
      !Array.from(judgments).every(j => [j?.best, j?.worst].every(a => Array.isArray(a) && a.length === n &&
        a.includes(1) && Array.from(a).every(x => Number.isInteger(x) && x >= 1 && x <= 9))))
      throw new Error('BWM_INVALID_JUDGMENTS');
    // A one-item simplex is a point mass. The endpoint spike is only for rendering.
    if (n === 1) return {
      weights: [1], intervals: [[1, 1]], densities: [[...Array(GRID).fill(0), GRID * 2]],
      overlap: [[1]], probability: [[0.5]],
      diagnostics: {method:'fixed', draws:0, chains:0, rHat:1, minEss:0, acceptance:1, converged:true}
    };
    const { seed = 854717, draws = n * judgments.length > 220 ? 2000 : 4000, warmup = 300 } = options;
    if (!Number.isInteger(seed) || !Number.isInteger(draws) || draws % 2 || draws < 200 ||
        draws > 100000 || !Number.isInteger(warmup) || warmup < 60 || warmup > 10000)
      throw new Error('BWM_INVALID_OPTIONS');
    // Canonical respondent order gives the same answer when a selection is reordered.
    const panel = judgments.slice().sort((a,b) => {
      for (const key of ['best','worst']) for (let j = 0; j < n; j++) {
        if (a[key][j] !== b[key][j]) return a[key][j] - b[key][j];
      }
      return 0;
    });
    const chains = Array.from({length:CHAINS}, (_,i) => sample(panel,n,draws,warmup,seed + i * 0x9E3779B9));
    const size = draws * CHAINS;
    const samples = Array.from({length:n}, (_,j) => {
      const a = new Float64Array(size);
      chains.forEach((c,i) => a.set(c.output[j], i*draws));
      return a;
    });
    const weights = samples.map(a => sum(a) / size);
    const diag = diagnostics(chains, weights);
    const probability = weights.map(() => Array(n).fill(0.5));
    const overlap = weights.map(() => Array(n).fill(1));
    for (let j = 0; j < n; j++) for (let i = 0; i < j; i++) {
      const a = samples[i], b = samples[j];
      let wins = 0;
      for (let s = 0; s < size; s++) wins += a[s] > b[s] ? 1 : a[s] === b[s] ? 0.5 : 0;
      probability[i][j] = wins / size;
      probability[j][i] = 1 - probability[i][j];
    }
    const intervals = [], densities = [], curves = [], groups = classes(panel, n);
    for (const group of groups) {
      const pooled = new Float64Array(size * group.length);
      group.forEach((j, i) => pooled.set(samples[j], size*i));
      const sorted = pooled.sort(), cut = Math.floor(sorted.length * 0.025);
      const mean = sum(group.map(i => weights[i])) / group.length;
      const {fine, display} = density(sorted, mean, Math.max(1, diag.minEss));
      for (const i of group) {
        weights[i] = mean;
        intervals[i] = [sorted[cut], sorted[sorted.length - 1 - cut]];
        densities[i] = display;
        for (const j of group) probability[i][j] = 0.5;
      }
      for (let g = 0; g < curves.length; g++) {
        const other = curves[g], end = fine.length - 1;
        let area = 0.5 * (Math.min(fine[0], other[0]) + Math.min(fine[end], other[end]));
        for (let a = 1; a < end; a++) area += Math.min(fine[a], other[a]);
        const wins = sum(group.map(i => sum(groups[g].map(j => probability[i][j]))));
        const prob = wins / (group.length * groups[g].length);
        for (const i of group) for (const j of groups[g]) {
          overlap[j][i] = overlap[i][j] = Math.min(1, area / end);
          probability[i][j] = prob;
          probability[j][i] = 1 - prob;
        }
      }
      curves.push(fine);
    }
    return {weights, intervals, densities, overlap, probability, diagnostics:diag};
  }

  globalThis.BayesBwm = { solve };
  if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
    globalThis.onmessage = ({ data: { id, judgments, options, main, parentIndex } }) => {
      try {
        const result = solve(judgments, options);
        // Fit both levels for exactly the same respondents. Under independent
        // level priors, the posterior mean of the product factors into two means.
        if (main) {
          if (main.length !== judgments.length) throw new Error('BWM_PANEL_MISMATCH');
          const parent = solve(main, options);
          if (!Number.isInteger(parentIndex) || parent.weights[parentIndex] == null) throw new Error('BWM_INVALID_PARENT');
          result.parentWeight = parent.weights[parentIndex];
          result.globalWeights = result.weights.map(w => w * result.parentWeight);
          result.parentConverged = parent.diagnostics.converged;
        }
        globalThis.postMessage({id, result});
      } catch (error) { globalThis.postMessage({id, error:error.message}); }
    };
  }
})();
