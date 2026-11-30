// Compares the current backlog with an earlier snapshot of it.
// `current` is the list of project docs; `baseline` maps project id -> the
// compact fields stored in the snapshot (see server/history.js).

const HEALTH_RANK = { Green: 0, Yellow: 1, Red: 2 };

export const daysBetween = (from, to) => Math.round((new Date(to) - new Date(from)) / 864e5);

// `since` (YYYY-MM-DD, the baseline's upload date) keeps go-lives that happened
// before the baseline out of "went live" when the baseline lacked the date.
export const compareProjects = (current, baseline, since) => {
  const out = {
    added: [], removed: [], healthWorse: [], healthBetter: [], stateChanged: [],
    phaseChanged: [], goLiveMoved: [], wentLive: [], newlyEscalated: [], hoursBurned: [],
    totalHoursBurned: 0,
  };
  const currentIds = new Set();

  for (const p of current) {
    currentIds.add(p.id);
    const before = baseline[p.id];
    if (!before) { out.added.push({ p }); continue; }

    const rankBefore = HEALTH_RANK[before.health];
    const rankNow = HEALTH_RANK[p.health];
    if (rankBefore !== undefined && rankNow !== undefined && rankBefore !== rankNow) {
      (rankNow > rankBefore ? out.healthWorse : out.healthBetter).push({ p, from: before.health, to: p.health });
    }
    if (before.projectState && p.projectState && before.projectState !== p.projectState) {
      out.stateChanged.push({ p, from: before.projectState, to: p.projectState });
    }
    if (before.currentPhase && p.currentPhase && before.currentPhase !== p.currentPhase) {
      out.phaseChanged.push({ p, from: before.currentPhase, to: p.currentPhase });
    }
    if (before.targetGoLiveDate && p.targetGoLiveDate && before.targetGoLiveDate !== p.targetGoLiveDate) {
      out.goLiveMoved.push({ p, from: before.targetGoLiveDate, to: p.targetGoLiveDate, days: daysBetween(before.targetGoLiveDate, p.targetGoLiveDate) });
    }
    if (!before.finalGoLiveDate && p.finalGoLiveDate && (!since || p.finalGoLiveDate >= since)) {
      out.wentLive.push({ p, date: p.finalGoLiveDate });
    }
    if (!before.isEscalated && p.isEscalated) out.newlyEscalated.push({ p });

    // Remaining hours only drop when hours are logged; a budget increase can raise them.
    const burned = (Number(before.contractedHoursRem) || 0) - (Number(p.contractedHoursRem) || 0);
    if (burned > 0 && Number(before.budgetedHours) === Number(p.budgetedHours)) {
      out.hoursBurned.push({ p, hours: burned });
      out.totalHoursBurned += burned;
    }
  }

  for (const [id, before] of Object.entries(baseline)) {
    if (!currentIds.has(id)) out.removed.push({ p: { ...before, id, projectId: id } });
  }

  out.goLiveMoved.sort((a, b) => b.days - a.days);
  out.hoursBurned.sort((a, b) => b.hours - a.hours);
  return out;
};
