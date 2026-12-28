// Project one dashboard model onto the evidence needed to compare opinions.
// Never serialize the snapshot, source IDs, users or attached images.
(function (root) {
  'use strict';
  const roads = new Map([
    ['urban', 'شهری'], ['rural', 'برون‌شهری'], ['hot', 'گرمسیری'],
    ['mountain', 'کوهستانی'], ['offroad', 'خارج‌جاده / خاکی'], ['mixed', 'ترکیبی']
  ]);
  const text = value => typeof value === 'string' ? value : '';
  const score = value => Number.isFinite(value) && value >= 1 && value <= 10 ? value : null;
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const compare = (a,b) => (a.phase || a.day || 0) - (b.phase || b.day || 0)
    || (a.checkpoint || 0) - (b.checkpoint || 0);

  function observation(entry, missions) {
    const result = {score:score(entry.score)};
    if (text(entry.note).trim()) result.note = entry.note;
    if (result.score === null && !result.note) return null;
    if (positive(entry.phase)) result.phase = entry.phase;
    else if (positive(entry.day)) result.day = entry.day;

    // routeId generally comes from the plan. Only a legacy checkpoint records
    // it in the answer key. A final daily form can independently specify it.
    let road;
    if (entry.tab === 'durability' && !result.phase && positive(entry.quarter) && entry.quarter <= 4) {
      result.checkpoint = entry.quarter * 25;
      road = entry.routeId;
    } else if (result.day) {
      const day = entry.tab === 'comprehensive' ? 'day-' + result.day : result.day;
      const form = missions[entry.tab + ':' + day];
      if (form?.dailyInfoSavedAt && !form.dailyFormDraft) road = form.roadType || form.dailyInfo?.roadType;
    }
    if (roads.has(road)) result.road = roads.get(road);
    return result;
  }

  function build(model) {
    const mode = model.filter?.mode || 'all';
    const missions = model.snapshot?.missions || {};
    const excluded = missions['excluded:general'] || {};
    const groups = new Map();
    function group(tab, test) {
      const key = tab + ':' + test.id;
      if (!groups.has(key)) groups.set(key, {section:tab, test, records:new Map()});
      return groups.get(key);
    }
    function add(entry, tab = entry.tab, test = entry.test) {
      if (!test || !tab || (mode !== 'all' && tab !== mode)) return;
      if (entry.excluded || entry.superseded || excluded[entry.recordKey || entry.key]) return;
      const data = observation(entry, missions);
      if (!data) return;
      const {records} = group(tab, test);
      // Checkpoint keys can recur on different days. recordKey identifies
      // a recorded answer rather than a slot in the assessment schedule.
      const id = entry.recordKey || JSON.stringify([entry.key,entry.day,entry.phase,entry.quarter,entry.routeId]);
      const previous = records.get(id);
      if (!previous) records.set(id, {data, legacy:entry.legacy});
      else {
        if (previous.data.score === null) previous.data.score = data.score;
        if (!previous.data.note && data.note) previous.data.note = data.note;
      }
    }
    // Keep catalog order, including tests whose only evidence is a note.
    for (const unit of model.units || []) {
      group(unit.tab, unit.test);
      for (const entry of unit.entries || []) add(entry, unit.tab, unit.test);
    }
    for (const entry of model.observations || []) add(entry);

    const tests = [];
    for (const {section, test, records} of groups.values()) {
      if (!records.size) continue;
      const all = [...records.values()];
      // Mirror report-model.questionValues. An unscored phase note alone
      // does not supersede a prior daily rating.
      const current = all.some(r => !r.legacy && r.data.score !== null);
      const observations = all.filter(r => !current || !r.legacy).map(r => r.data).sort(compare);
      const scores = observations.map(o => o.score).filter(Number.isFinite);
      tests.push({
        id:'T' + (tests.length + 1), criterion:text(test.cat), subcriterion:text(test.sub),
        title:text(test.name), profile:text(test.profile), method:text(test.measure), section,
        mean:scores.length ? scores.reduce((sum,n) => sum + n, 0) / scores.length : null,
        observations
      });
    }
    const criteria = (model.rows || []).map(row => ({
      name:text(row.name), mean:score(row.avg), weight:Number.isFinite(row.weight) ? row.weight : null
    }));
    return {mode, final:Number.isFinite(model.final) ? model.final : null,
      provisional:Boolean(model.provisional), criteria, tests};
  }
  // The screen and Excel use the same presentation rules. Resolve IDs only
  // from the original cited rows, never from a later version of the catalog.
  function displayText(language, tests, translate = x => x) {
    const fa = language === 'fa';
    const code = /(?<![a-z0-9])(?:T[0-9۰-۹٠-٩]+(?:[.٫][0-9۰-۹٠-٩]+)*|CR[-‑–][0-9۰-۹٠-٩]+)(?![a-z0-9])/gi;
    const names = new Map();
    for (const test of tests) {
      const title = translate(test.title).replace(code,'').replace(/^[\s·|—–-]+|[\s·|—–-]+$/gu,'');
      for (const [ref] of test.citations) {
        names.set(ref, title);
        names.set(ref.split('.')[0], title);
      }
    }
    const fallback = fa ? 'آزمون مربوط' : language === 'zh' ? '相关测试' : 'the relevant test';
    return value => {
      const cached=fa?null:window.BAMCO_COMMENTS?.reviewed?.(value,language);
      const result = String(cached ?? value ?? '').replace(code, (id, offset, source) => {
        const key = id.toUpperCase().replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15)).replace(/٫/g,'.');
        const name = names.get(key);
        if (!name) return fa && /(?:آزمون|تست|سؤال|سوال)\s*$/u.test(source.slice(0,offset)) ? 'مربوط' : fallback;
        return fa && source[offset-1] !== '«' ? '«' + name + '»' : name;
      });
      if (!fa) return result;
      return result.replace(/[0-9٠-٩]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d.charCodeAt(0)&15])
        .replace(/([۰-۹])\.(?=[۰-۹])/g,'$1٫')
        .replace(/([۰-۹]),(?=[۰-۹]{3}(?![۰-۹]))/g,'$1٬').replace(/%/g,'٪');
    };
  }
  if (typeof module === 'object' && module.exports) module.exports = {build, displayText};
  else root.BAMCO_ALIGNMENT_EVIDENCE = {build, displayText};
})(typeof window === 'undefined' ? globalThis : window);
