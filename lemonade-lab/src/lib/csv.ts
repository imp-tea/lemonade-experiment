import type {
  Formulation,
  MappingRecord,
  TastingRecord,
  ValidationIssue,
} from '../types';

interface CsvRow {
  rowNumber: number;
  values: string[];
}

interface ParsedCsv {
  headers: string[];
  rows: CsvRow[];
  issues: ValidationIssue[];
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function parseCsv(text: string): ParsedCsv {
  const rows: CsvRow[] = [];
  const issues: ValidationIssue[] = [];
  let current: string[] = [];
  let field = '';
  let quoted = false;
  let rowNumber = 1;
  let rowStart = 1;

  const finishField = () => {
    current.push(field.trim());
    field = '';
  };
  const finishRow = () => {
    finishField();
    if (current.some((value) => value !== '')) {
      rows.push({ rowNumber: rowStart, values: current });
    }
    current = [];
    rowStart = rowNumber + 1;
  };

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
        if (character === '\n') rowNumber += 1;
      }
    } else if (character === '"' && field === '') {
      quoted = true;
    } else if (character === ',') {
      finishField();
    } else if (character === '\n') {
      finishRow();
      rowNumber += 1;
    } else if (character !== '\r') {
      field += character;
    }
  }
  if (quoted) issues.push({ rowNumber: rowStart, message: 'Unclosed quoted field.' });
  if (field || current.length) finishRow();
  if (!rows.length) return { headers: [], rows: [], issues };

  const headers = rows[0].values.map(normalizeHeader);
  const expectedColumns = headers.length;
  const dataRows = rows.slice(1);
  for (const row of dataRows) {
    if (row.values.length !== expectedColumns) {
      issues.push({
        rowNumber: row.rowNumber,
        message: `Malformed row: expected ${expectedColumns} columns but found ${row.values.length}.`,
      });
    }
  }
  return { headers, rows: dataRows, issues };
}

function objectFromRow(headers: string[], values: string[]): Record<string, string> {
  return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? '']));
}

function readNumber(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function parseMappingCsv(text: string): {
  mappings: MappingRecord[];
  issues: ValidationIssue[];
} {
  const parsed = parseCsv(text);
  const issues = [...parsed.issues];
  const required = ['mixture_id', 'lemon_factor', 'sugar_factor'];
  for (const column of required) {
    if (!parsed.headers.includes(column)) {
      issues.push({ rowNumber: 1, message: `Missing required mapping column “${column}”.` });
    }
  }
  if (issues.some((issue) => issue.rowNumber === 1)) return { mappings: [], issues };
  const mappings: MappingRecord[] = [];
  const seenCodes = new Set<string>();
  for (const row of parsed.rows) {
    const item = objectFromRow(parsed.headers, row.values);
    const lemonFactor = readNumber(item.lemon_factor);
    const sugarFactor = readNumber(item.sugar_factor);
    if (!item.mixture_id || lemonFactor === undefined || sugarFactor === undefined) {
      issues.push({ rowNumber: row.rowNumber, message: 'Mapping row has missing or nonnumeric formulation values.' });
      continue;
    }
    if (item.sample_code) {
      if (seenCodes.has(item.sample_code)) {
        issues.push({ rowNumber: row.rowNumber, message: `Duplicate sample code “${item.sample_code}”.` });
        continue;
      }
      seenCodes.add(item.sample_code);
    }
    mappings.push({
      sampleCode: item.sample_code || undefined,
      mixtureId: item.mixture_id,
      lemonFactor,
      sugarFactor,
      waterFraction: readNumber(item.water_fraction) ??
        (readNumber(item.water_percent) !== undefined ? Number(item.water_percent) / 100 : undefined),
      lemonFraction: readNumber(item.lemon_fraction) ??
        (readNumber(item.lemon_percent) !== undefined ? Number(item.lemon_percent) / 100 : undefined),
      sugarFraction: readNumber(item.sugar_fraction) ??
        (readNumber(item.sugar_percent) !== undefined ? Number(item.sugar_percent) / 100 : undefined),
    });
  }
  return { mappings, issues };
}

export function parseTastingCsv(
  text: string,
  formulations: Formulation[],
  mappings: MappingRecord[],
): { records: TastingRecord[]; issues: ValidationIssue[] } {
  const parsed = parseCsv(text);
  const issues = [...parsed.issues];
  const requiredRatings = ['liking', 'sweetness', 'sourness'];
  for (const column of requiredRatings) {
    if (!parsed.headers.includes(column)) {
      issues.push({ rowNumber: 1, message: `Missing required data column “${column}”.` });
    }
  }
  if (!parsed.headers.includes('mixture_id') && !parsed.headers.includes('sample_code')) {
    issues.push({ rowNumber: 1, message: 'Include either a “mixture_id” or “sample_code” column.' });
  }
  if (issues.some((issue) => issue.rowNumber === 1)) return { records: [], issues };

  const validMixtures = new Set(formulations.map((formulation) => formulation.mixtureId));
  const codeMap = new Map<string, string>();
  for (const formulation of formulations) {
    if (formulation.sampleCode) codeMap.set(formulation.sampleCode, formulation.mixtureId);
  }
  for (const mapping of mappings) {
    if (mapping.sampleCode) codeMap.set(mapping.sampleCode, mapping.mixtureId);
  }
  const records: TastingRecord[] = [];

  for (const row of parsed.rows) {
    if (row.values.length !== parsed.headers.length) continue;
    const item = objectFromRow(parsed.headers, row.values);
    const rowIssues: string[] = [];
    let mixtureId = item.mixture_id?.trim();
    const sampleCode = item.sample_code?.trim();
    if (!mixtureId && sampleCode) {
      mixtureId = codeMap.get(sampleCode) ?? '';
      if (!mixtureId) rowIssues.push(`Unknown blind sample code “${sampleCode}”.`);
    }
    if (!mixtureId) rowIssues.push('Missing mixture ID or sample code.');
    else if (!validMixtures.has(mixtureId)) rowIssues.push(`Unrecognized mixture ID “${mixtureId}”.`);

    const ratings = requiredRatings.map((column) => ({ column, value: item[column] }));
    const parsedRatings: Record<string, number> = {};
    for (const rating of ratings) {
      if (rating.value === undefined || rating.value.trim() === '') {
        rowIssues.push(`Missing ${rating.column} rating.`);
        continue;
      }
      const value = Number(rating.value);
      if (!Number.isFinite(value)) rowIssues.push(`${rating.column} rating is not numeric.`);
      else if (!Number.isInteger(value) || value < 1 || value > 5) {
        rowIssues.push(`${rating.column} rating must be a whole number from 1 to 5.`);
      } else parsedRatings[rating.column] = value;
    }
    if (rowIssues.length) {
      issues.push({ rowNumber: row.rowNumber, message: rowIssues.join(' ') });
      continue;
    }
    records.push({
      rowNumber: row.rowNumber,
      mixtureId,
      sampleCode: sampleCode || undefined,
      liking: parsedRatings.liking,
      sweetness: parsedRatings.sweetness,
      sourness: parsedRatings.sourness,
    });
  }
  return { records, issues };
}

function escapeCsv(value: string | number | undefined): string {
  const text = value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: string[], rows: Array<Array<string | number | undefined>>): string {
  return [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');
}

export function downloadText(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
