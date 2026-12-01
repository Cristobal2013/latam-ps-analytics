// Funciones de fechas y números que usan todas las vistas.

const pad = (n) => String(n).padStart(2, '0');

// Fecha local como YYYY-MM-DD. No UTC: en Chile, a las 22:00 sigue siendo hoy.
export const todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Días completos entre dos fechas YYYY-MM-DD; negativo si `to` es anterior.
export const dayDiff = (from, to) => Math.round((new Date(to) - new Date(from)) / 864e5);

export const fmtHours = (n) => (n || n === 0 ? Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 }) : '—');

export const fmtUsd = (n) => `$${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

export const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
