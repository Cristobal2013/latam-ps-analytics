import * as XLSX from 'xlsx';
import { todayStr } from './format.js';

// Builds a sheet from objects. `columns` is [[header, value(row)], ...].
export const toSheetRows = (rows, columns) => rows.map(r => Object.fromEntries(columns.map(([h, get]) => [h, get(r) ?? ''])));

// Downloads the rows as an .xlsx file named `<name>-<today>.xlsx`.
export const downloadXlsx = (name, rows, columns) => {
  const ws = XLSX.utils.json_to_sheet(toSheetRows(rows, columns));
  ws['!cols'] = columns.map(([h]) => ({ wch: Math.max(10, h.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  XLSX.writeFile(wb, `${name}-${todayStr()}.xlsx`);
};
