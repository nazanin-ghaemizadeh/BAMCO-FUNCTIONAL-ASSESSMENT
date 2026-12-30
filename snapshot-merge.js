(() => {
  'use strict';
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  function equal(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => equal(v, b[i]));
    if (!object(a) || !object(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
  }
  // A review is an immutable result, including the observations cited at that
  // time. Never merge its fields or replace it with an absent or partial save.
  function retainAnalyses(snapshots, caseId) {
    const key = 'results:general';
    const settings = snapshots.map(doc => doc?.missions?.[key]);
    if (!settings.some(row => row?.technicalReview || row?.alignmentReviews || row?.history)) return snapshots;
    const aligned = row => Object.values(row?.alignmentReviews || {});
    // The calling workspace knows the case ID. Older callers pass snapshots
    // only, so prefer the existing server identity when one is available.
    caseId ||= [settings[2],settings[0],settings[1]].flatMap(row => [row?.technicalReview, ...aligned(row)]).find(entry => entry?.caseId)?.caseId;
    const patch = {}, reviews = Object.create(null), history = new Map();
    const foreign = entry => entry?.caseId && entry.caseId !== caseId;
    let discard = false;
    function latest(previous, entry, alignment) {
      if (foreign(entry)) { discard = true; return previous; }
      if (!object(entry)) return previous;
      const time = Date.parse(entry.at);
      if (!Number.isFinite(time)) return previous;
      const report = entry.report;
      const complete = alignment
        ? Array.isArray(report?.claims) && report.claims.length > 0 && Array.isArray(report.omissions) && Array.isArray(entry.tests)
          && report.claims.every(claim => claim?.quote && claim.verdict && Array.isArray(claim.supports) && Array.isArray(claim.opposes))
        : Array.isArray(report?.suggestions) && report.suggestions.length > 0
          && report.suggestions.every(s => s?.improvementOpportunity && Array.isArray(s.probableCauses));
      if (!complete) return previous;
      return !previous || time >= Date.parse(previous.at) ? entry : previous;
    }
    // Prefer the already committed result when timestamps tie.
    for (const row of settings) {
      if (!row) continue;
      const technical = latest(patch.technicalReview, row.technicalReview, false);
      if (technical) patch.technicalReview = technical;
      for (const [id, entry] of Object.entries(row.alignmentReviews || {})) {
        const winner = latest(reviews[id], entry, true);
        if (winner) reviews[id] = winner;
      }
      if (Array.isArray(row.history)) for (const event of row.history) {
        if (object(event)) history.set(JSON.stringify(event, Object.keys(event).sort()), event);
      }
    }
    if (Object.keys(reviews).length) patch.alignmentReviews = reviews;
    if (history.size) patch.history = [...history.values()].sort((a,b) => Date.parse(a.at)-Date.parse(b.at)).slice(-300);
    if (!discard && !Object.keys(patch).length) return snapshots;
    // Apply the same protected values up front, before an unchanged ancestor
    // can short-circuit the three-way merge. Photos and all other edits keep
    // their normal conflict rules.
    return snapshots.map((doc, i) => {
      const row = {...settings[i], ...patch};
      // Older formats may coexist with a newer review under a different key.
      if (patch.alignmentReviews) row.alignmentReviews = {...settings[i]?.alignmentReviews, ...reviews};
      if (discard) {
        if (foreign(row.technicalReview)) delete row.technicalReview;
        if (row.alignmentReviews) {
          row.alignmentReviews = Object.fromEntries(Object.entries(row.alignmentReviews).filter(([,entry]) => !foreign(entry)));
        }
      }
      return {...doc, missions:{...doc?.missions, [key]:row}};
    });
  }
  function reconcile(base, local, server, preferServer = false, caseId) {
    [base,local,server] = retainAnalyses([base,local,server],caseId);
    const conflicts = [];
    function merge(before, mine, theirs, path) {
      if (equal(mine, before)) return theirs;
      if (equal(theirs, before) || equal(mine, theirs)) return mine;
      const field = path.at(-1);
      if (field === 'updatedAt' && typeof mine === 'string' && typeof theirs === 'string') return mine > theirs ? mine : theirs;
      if (object(mine) && object(theirs) && (before === undefined || object(before))) {
        const result = Object.create(null);
        for (const key of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
          if (key === 'band' && ('score' in mine || 'score' in theirs) && window.BAMCO_REVIEW_CONTRACT) continue;
          const value = merge(before?.[key], mine[key], theirs[key], [...path, key]);
          if (value !== undefined) result[key] = value;
        }
        if (('band' in mine || 'band' in theirs) && ('score' in mine || 'score' in theirs) && window.BAMCO_REVIEW_CONTRACT) result.band = window.BAMCO_REVIEW_CONTRACT.band(result.score);
        return result;
      }
      if (Array.isArray(mine) && Array.isArray(theirs) && (before === undefined || Array.isArray(before))) {
        if (field === 'customTests' && [...(before || []), ...mine, ...theirs].every(t => typeof t?.id === 'string')) {
          const index = items => new Map(items.map(t => [t.id, t]));
          const original = index(before || []), a = index(mine), b = index(theirs);
          return [...new Set([...b.keys(), ...a.keys()])].map(id => merge(original.get(id), a.get(id), b.get(id), [...path,id])).filter(Boolean);
        }
        if (path.join('/') === 'missions/audit:general/entries') {
          // The audit log is append-only and capped. Union events independent of JSONB key order.
          const key = event => JSON.stringify(event, Object.keys(event).sort());
          return [...new Map([...theirs, ...mine].map(event => [key(event), event])).values()].sort((a,b) => String(a.at).localeCompare(String(b.at))).slice(-2000);
        }
      }
      conflicts.push({path, mine, theirs});
      return preferServer ? theirs : mine;
    }
    const snapshot = merge(base, local, server, []);
    return {snapshot, conflicts};
  }
  // Day numbers and answer IDs refer to one particular itinerary. A generic
  // field merge cannot tell that a new drive:6 score and a replacement for
  // day 6 in config.driveDays are edits to the same part of the assessment.
  function drivePlan({config:c={}}) {
    return [c.drivePlanVersion, !!c.driveApproved, c.driveTarget, c.startCity, c.endCity,
      c.driveType || (c.twoDiff==='yes'?'4WD':'FWD'), c.driveSettings,
      c.vclass||'M1', c.body||'Sedan', c.power||'ICE', c.gear||'Automatic',
      [...(c.driveRequiredCities||[])].sort(), [...(c.driveForbiddenCities||[])].sort(),
      c.driveQuestionLock, (c.driveDays||[]).map(d=>[d.day,
        (d.legs?.length?d.legs:[d]).map(l=>[l.roadId,l.routeId,l.origin,l.destination,l.km,l.offset||0,l.routeMap?.mapStops||[]])])];
  }
  function driveEvidence({mileage,records,missions,config={}}) {
    const dated=source=>Object.fromEntries(Object.entries(source||{}).filter(([key])=>/^drive:\d+(:|$)/.test(key)));
    return [mileage?.drive||{}, dated(records), dated(missions), dated(missions?.['excluded:general']),
      (missions?.['alignment:general']?.assignments||[]).filter(a=>a.section==='drive'),
      missions?.['equipment:general']||{}, config.vclass||'M1', config.body||'Sedan',
      config.power||'ICE', config.gear||'Automatic'];
  }
  reconcile.drivePlanChanged = (base,next) => base?.config?.drivePlanVersion===2 && !equal(drivePlan(base),drivePlan(next));
  reconcile.driveConflict = (base,local,server) => {
    if (base?.config?.drivePlanVersion!==2) return false;
    const old=drivePlan(base), mine=drivePlan(local), theirs=drivePlan(server);
    if (equal(mine,theirs)) return false;
    const changedHere=!equal(old,mine), changedThere=!equal(old,theirs);
    if (changedHere && changedThere) return true;
    return !equal(driveEvidence(base),driveEvidence(changedHere?server:local));
  };
  window.BAMCO_RECONCILE = reconcile;
})();
