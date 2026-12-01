import * as XLSX from 'xlsx';
import { todayStr } from './format.js';

// Arma una hoja a partir de objetos. `columns` es [[encabezado, valor(fila)], ...].
export const toSheetRows = (rows, columns) => rows.map(r => Object.fromEntries(columns.map(([h, get]) => [h, get(r) ?? ''])));

// Descarga las filas como un archivo .xlsx llamado `<name>-<hoy>.xlsx`.
export const downloadXlsx = (name, rows, columns) => {
  const ws = XLSX.utils.json_to_sheet(toSheetRows(rows, columns));
  ws['!cols'] = columns.map(([h]) => ({ wch: Math.max(10, h.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  XLSX.writeFile(wb, `${name}-${todayStr()}.xlsx`);
};
