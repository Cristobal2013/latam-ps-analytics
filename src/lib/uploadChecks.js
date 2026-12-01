// Revisiones que se muestran antes de confirmar una carga: comparan el archivo con
// lo que ya está cargado, para detectar un mes equivocado o un reporte con otras personas.

const fmt = (n) => n.toLocaleString('en-US');

const peopleByRegion = (rows) => {
  const map = new Map();
  for (const d of rows) {
    if (d.isNonBillableTeam) continue;
    const r = d.region || 'N/A';
    if (!map.has(r)) map.set(r, new Set());
    map.get(r).add(d.employee);
  }
  return new Map([...map].map(([r, s]) => [r, s.size]));
};

// Vale la pena revisar una región cuya dotación cambia en al menos 10 personas y 50%.
const bigChange = (before, after) => Math.abs(after - before) >= 10 && (after > before * 1.5 || after < before / 1.5);

export const utilizationUploadChecks = (entries, month, existing) => {
  const people = new Set(entries.map(e => e.employee)).size;
  const nonBillTeam = entries.filter(e => e.isNonBillableTeam).length;
  const over100 = entries.filter(e => !e.isNonBillableTeam && e.availableHours > 0 && e.billableHours > e.availableHours).length;
  const summary = [
    ['Month', month],
    ['People', fmt(people)],
    ['Non Billable Team', fmt(nonBillTeam)],
    ...[...peopleByRegion(entries)].sort((a, b) => b[1] - a[1]).map(([r, n]) => [`  ${r}`, fmt(n)]),
  ];
  const warnings = [];

  const sameMonth = existing.filter(d => d.month === month).length;
  if (sameMonth) warnings.push(`${month} already has ${fmt(sameMonth)} records. They will be replaced by this file.`);

  // Compara con el mes anterior más cercano que esté cargado.
  const earlier = [...new Set(existing.map(d => d.month))].filter(m => m && m < month).sort().pop();
  if (earlier) {
    const before = peopleByRegion(existing.filter(d => d.month === earlier));
    const after = peopleByRegion(entries);
    for (const [region, n] of after) {
      const prev = before.get(region) || 0;
      if (bigChange(prev, n)) warnings.push(`${region}: ${n} people vs ${prev} in ${earlier}. Check that the report has the right team.`);
    }
    for (const [region, prev] of before) {
      if (!after.has(region) && prev >= 10) warnings.push(`${region}: ${prev} people in ${earlier} and none in this file.`);
    }
  }
  if (over100) warnings.push(`${over100} people billed more hours than they had available (over 100% utilization).`);
  return { summary, warnings };
};

export const projectUploadChecks = (docs, existing) => {
  const count = (f) => docs.filter(f).length;
  const summary = [
    ['Projects', fmt(docs.length)],
    ['Active', fmt(count(p => p.projectState === 'Active'))],
    ['On Hold', fmt(count(p => p.projectState === 'On Hold'))],
    ['With target go-live', fmt(count(p => p.targetGoLiveDate))],
    ['Currently loaded', fmt(existing.length)],
  ];
  const warnings = [];
  if (existing.length >= 20 && docs.length < existing.length * 0.7) {
    warnings.push(`This file has ${fmt(docs.length)} projects and ${fmt(existing.length)} are loaded now. Is it the full backlog export?`);
  }
  if (docs.length && !count(p => p.targetGoLiveDate)) {
    warnings.push('No project has a target go-live date: dates may be in a format that could not be read.');
  }
  return { summary, warnings };
};
