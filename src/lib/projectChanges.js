// Compara el backlog actual con una foto anterior.
// `current` es la lista de proyectos; `baseline` relaciona id de proyecto -> los
// campos resumidos que guarda la foto (ver server/history.js).

import { dayDiff } from './format.js';

const HEALTH_RANK = { Green: 0, Yellow: 1, Red: 2 };

// `since` (YYYY-MM-DD, fecha de carga de la foto) deja fuera de "went live" los go-live
// que ocurrieron antes de la foto cuando a la foto le faltaba la fecha.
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
      out.goLiveMoved.push({ p, from: before.targetGoLiveDate, to: p.targetGoLiveDate, days: dayDiff(before.targetGoLiveDate, p.targetGoLiveDate) });
    }
    if (!before.finalGoLiveDate && p.finalGoLiveDate && (!since || p.finalGoLiveDate >= since)) {
      out.wentLive.push({ p, date: p.finalGoLiveDate });
    }
    if (!before.isEscalated && p.isEscalated) out.newlyEscalated.push({ p });

    // Las horas restantes solo bajan cuando se registran horas; un aumento de presupuesto puede subirlas.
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
