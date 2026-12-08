import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import type { ImportPreviewRow } from '../types';

export function parseCsvFile(file: File): Promise<ImportPreviewRow[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<ImportPreviewRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: ({ data }) => resolve(data),
      error: (error) => reject(error),
    });
  });
}

export function parseXlsxFile(file: File): Promise<ImportPreviewRow[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = event.target?.result;
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<ImportPreviewRow>(sheet, { defval: null });
        resolve(rows);
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo Excel.'));
    reader.readAsArrayBuffer(file);
  });
}

export function exportCsv(rows: Record<string, unknown>[]): string {
  return Papa.unparse(rows);
}

export function exportXlsx(rows: Record<string, unknown>[]): Blob {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Datos');
  const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function detectDuplicateEmails(rows: ImportPreviewRow[], emailKey = 'email'): ImportPreviewRow[] {
  const memo = new Set<string>();
  return rows.filter((row) => {
    const email = String(row[emailKey] ?? '').trim().toLowerCase();
    if (!email) return false;
    if (memo.has(email)) return true;
    memo.add(email);
    return false;
  });
}
