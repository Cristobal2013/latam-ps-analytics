// Helpers shared by the Excel readers.

// Header/sheet name in a comparable form: "Project ID" -> "projectid".
export const normalize = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Numbers as Excel or a person writes them: 1234.5, "1,234.5", "1.234,5", "12,5", "$ 1,200".
export const parseNumber = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  let s = String(v ?? '').replace(/[^0-9.,-]/g, '');
  if (!s) return 0;
  const comma = s.lastIndexOf(','), dot = s.lastIndexOf('.');
  if (comma > -1 && dot > -1) {
    // Both present: the one that comes last is the decimal separator.
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (comma > -1) {
    // Only commas: "1,234" / "1,234,567" are thousands, "12,5" is a decimal.
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  }
  return parseFloat(s) || 0;
};

// Finds columns by any of their accepted names. `missing` lists the labels of
// the columns that were looked up and not found, for the upload warnings.
export const columnFinder = (headerRow) => {
  const headers = headerRow.map(normalize);
  const missing = [];
  const find = (label, ...names) => {
    for (const n of names) { const i = headers.indexOf(normalize(n)); if (i !== -1) return i; }
    missing.push(label);
    return -1;
  };
  return { find, missing };
};
