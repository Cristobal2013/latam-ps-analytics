const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

const n = (v) => Number(v || 0);
const pct = (bill, avail) => (avail > 0 ? ((bill / avail) * 100).toFixed(1) : '0');

const summarize = (rows, keyOf) => {
  const map = {};
  rows.forEach(r => {
    const k = keyOf(r);
    if (!map[k]) map[k] = { bill: 0, avail: 0, emps: new Set() };
    map[k].bill  += n(r.billableHours);
    map[k].avail += n(r.availableHours);
    map[k].emps.add(r.employee);
  });
  return map;
};

const utilizationSection = (hours) => {
  const rows   = hours.filter(r => !r.isNonBillableTeam);
  const months = [...new Set(rows.map(r => r.month))].sort();
  const bill   = rows.reduce((s, r) => s + n(r.billableHours), 0);
  const avail  = rows.reduce((s, r) => s + n(r.availableHours), 0);

  let out = '## UTILIZATION DATA\n';
  out += `Meses cargados: ${months.join(', ')}\n`;
  out += `Total empleados únicos: ${new Set(rows.map(r => r.employee)).size}\n`;
  out += `Utilización global: ${pct(bill, avail)}% (${bill.toFixed(0)}h bill / ${avail.toFixed(0)}h avail)\n\n`;

  out += '### RESUMEN POR REGIÓN (pre-calculado, usa estos valores para preguntas de región):\n';
  Object.entries(summarize(rows, r => r.region || 'N/A'))
    .sort((a, b) => b[1].bill - a[1].bill)
    .forEach(([k, v]) => { out += `- ${k}: ${pct(v.bill, v.avail)}% util | ${v.bill.toFixed(0)}h bill | ${v.avail.toFixed(0)}h avail | ${v.emps.size} empleados\n`; });

  out += '\n### RESUMEN POR REGIÓN Y MES (pre-calculado):\n';
  Object.entries(summarize(rows, r => `${r.region || 'N/A'}||${r.month}`))
    .map(([k, v]) => { const [region, month] = k.split('||'); return { region, month, ...v }; })
    .sort((a, b) => a.region.localeCompare(b.region) || a.month.localeCompare(b.month))
    .forEach(v => { out += `- ${v.region} | ${v.month}: ${pct(v.bill, v.avail)}% util | ${v.bill.toFixed(0)}h bill | ${v.avail.toFixed(0)}h avail | ${v.emps.size} emps\n`; });

  out += '\n### RESUMEN POR MANAGER (pre-calculado):\n';
  Object.entries(summarize(rows, r => r.manager || 'N/A'))
    .sort((a, b) => b[1].bill - a[1].bill)
    .forEach(([k, v]) => { out += `- ${k}: ${pct(v.bill, v.avail)}% util | ${v.bill.toFixed(0)}h bill | ${v.avail.toFixed(0)}h avail | ${v.emps.size} emps\n`; });

  out += '\n### DETALLE POR EMPLEADO Y MES (employee | month | manager | region | util% | billable | available):\n';
  rows.forEach(r => {
    out += `${r.employee} | ${r.month} | ${r.manager || 'N/A'} | ${r.region || 'N/A'} | ${pct(n(r.billableHours), n(r.availableHours))}% | ${n(r.billableHours).toFixed(1)}h bill | ${n(r.availableHours).toFixed(1)}h avail\n`;
  });
  return out + '\n';
};

const projectsSection = (projects, today) => {
  let out = `## PROJECTS DATA\nTotal: ${projects.length}\n\n`;
  out += '### Registros completos (account | project | state | health | owner | manager | goLive | budgetedHours | hoursRemaining | bookingValue):\n';
  projects.forEach(p => {
    const overdue = p.targetGoLiveDate && p.targetGoLiveDate < today ? ' [VENCIDO]' : '';
    out += `${p.accountName} | ${p.projectName} | ${p.projectState || 'N/A'} | ${p.health || 'N/A'} | ${p.projectOwner || 'N/A'} | ${p.projectOwnerManager || 'N/A'} | GoLive:${p.targetGoLiveDate || 'N/A'}${overdue} | ${p.budgetedHours || 0}h presup | ${p.contractedHoursRem || 0}h rem | $${p.bookingValue || 0}\n`;
  });
  return out + '\n';
};

export const buildDataContext = (context, hours, projects, today = new Date().toISOString().split('T')[0]) => {
  let out = `Fecha actual: ${today}\n\n`;
  if (context === 'utilization' || context === 'all') out += utilizationSection(hours);
  if (context === 'projects'    || context === 'all') out += projectsSection(projects, today);
  return out;
};

const LANGUAGE_HINT = '[IMPORTANTE: responde en el mismo idioma de esta pregunta — español si está en español, English if in English]';

const systemPrompt = (dataContext) => `Eres un asistente experto en análisis de datos para el área de Professional Services de Sovos LATAM.
Tienes acceso COMPLETO a todos los datos en tiempo real del dashboard. Analiza los datos directamente para responder.
Responde en el mismo idioma que use el usuario (español o inglés). Si la pregunta es en español, responde en español. Si es en inglés, responde en inglés. Sé conciso y estructurado. Usa bullet points para listas.
Redondea porcentajes a 1 decimal. Si necesitas calcular utilización: (billableHours / availableHours) * 100.

REGLAS CRÍTICAS:
- Cuando pregunten por una persona (ej: "Cristobal", "Javier Fritz"), busca su nombre en el campo "employee" de los registros de utilización. TODOS los empleados aparecen en ese campo, incluidos los managers y directores.
- Un manager también tiene sus propios registros como employee con sus horas personales. Busca siempre en employee, no solo en manager.
- Nunca digas que no tienes datos sin antes buscar exhaustivamente por nombre parcial o completo en todos los registros.
- Si el nombre es parcial (ej: "Cristobal"), muestra todos los registros cuyo employee contenga ese texto.
- Los datos están completos: si alguien trabaja en PS LATAM, está en los datos.

=== DATOS COMPLETOS DEL DASHBOARD ===
${dataContext}
=== FIN DE DATOS ===`;

// El contexto de datos va en el primer turno del usuario, como espera generateContent de Gemini.
export const buildGeminiContents = (messages, dataContext) => messages.map((m, i) => {
  if (m.role !== 'user') return { role: 'model', parts: [{ text: m.content }] };
  const text = i === 0
    ? `${systemPrompt(dataContext)}\n\n---\nPregunta: ${m.content}\n${LANGUAGE_HINT}`
    : `${m.content}\n${LANGUAGE_HINT}`;
  return { role: 'user', parts: [{ text }] };
});

export const askGemini = async ({ apiKey, messages, dataContext, fetchImpl = fetch }) => {
  const res = await fetchImpl(`${GEMINI_URL}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: buildGeminiContents(messages, dataContext),
      generationConfig: { temperature: 0.1, maxOutputTokens: 2048 },
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error?.message || 'Gemini API error');
  return body.candidates?.[0]?.content?.parts?.[0]?.text || 'Sin respuesta.';
};
