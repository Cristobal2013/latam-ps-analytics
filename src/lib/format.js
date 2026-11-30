// Date and number helpers shared by every view.

const pad = (n) => String(n).padStart(2, '0');

// Local calendar date as YYYY-MM-DD. Not UTC: in Chile, 22:00 is still today.
export const todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Whole days from one YYYY-MM-DD date to another; negative when `to` is earlier.
export const dayDiff = (from, to) => Math.round((new Date(to) - new Date(from)) / 864e5);

export const fmtHours = (n) => (n || n === 0 ? Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 }) : '—');

export const fmtUsd = (n) => `$${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

export const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
