// Funciones comunes a los lectores de Excel.

// Nombre de columna u hoja en forma comparable: "Project ID" -> "projectid".
export const normalize = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Números como los escribe Excel o una persona: 1234.5, "1,234.5", "1.234,5", "12,5", "$ 1,200".
export const parseNumber = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  let s = String(v ?? '').replace(/[^0-9.,-]/g, '');
  if (!s) return 0;
  const comma = s.lastIndexOf(','), dot = s.lastIndexOf('.');
  if (comma > -1 && dot > -1) {
    // Están los dos: el que viene al final es el separador decimal.
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (comma > -1) {
    // Solo comas: "1,234" / "1,234,567" son miles, "12,5" es decimal.
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  }
  return parseFloat(s) || 0;
};

// Busca columnas por cualquiera de sus nombres aceptados. `missing` lista las etiquetas de
// las columnas buscadas que no se encontraron, para los avisos de la carga.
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
