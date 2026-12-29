export type CsvValue = string | number | boolean | null | undefined;

/**
 * Escapes one CSV cell (RFC 4180) and neutralises spreadsheet formula injection: a cell that
 * starts with = + - @ tab or carriage return is prefixed with a single quote so Excel or Sheets
 * treat it as text. Plain negative numbers are left alone.
 */
export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  let s = typeof value === 'number' ? (Number.isFinite(value) ? String(value) : '') : String(value);
  const isNumber = typeof value === 'number';
  if (!isNumber && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => CsvValue;
}

export function toCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[]): string {
  const lines = [columns.map((c) => csvCell(c.header)).join(',')];
  for (const row of rows) lines.push(columns.map((c) => csvCell(c.value(row))).join(','));
  return `${lines.join('\r\n')}\r\n`;
}
