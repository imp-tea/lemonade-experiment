import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_CONFIG, generateFormulations } from '../lib/calculations';
import { parseMappingCsv, parseTastingCsv } from '../lib/csv';

const formulations = generateFormulations(DEFAULT_CONFIG);

describe('CSV parsing', () => {
  it('accepts valid direct mixture IDs and keeps extreme ratings', () => {
    const result = parseTastingCsv(
      'mixture_id,liking,sweetness,sourness\nL70-S70,1,5,1\nL100-S100,5,3,3',
      formulations,
      [],
    );
    expect(result.issues).toHaveLength(0);
    expect(result.records).toHaveLength(2);
    expect(result.records[0].liking).toBe(1);
    expect(result.records[1].liking).toBe(5);
  });

  it('reports invalid, missing, and unknown values by row', () => {
    const result = parseTastingCsv(
      'mixture_id,liking,sweetness,sourness\nL999-S999,6,,hello',
      formulations,
      [],
    );
    expect(result.records).toHaveLength(0);
    expect(result.issues[0].rowNumber).toBe(2);
    expect(result.issues[0].message).toContain('Unrecognized mixture ID');
    expect(result.issues[0].message).toContain('whole number from 1 to 5');
    expect(result.issues[0].message).toContain('Missing sweetness');
  });

  it('resolves blind codes from an exported mapping', () => {
    const mapping = parseMappingCsv(
      'sample_code,mixture_id,lemon_factor,sugar_factor\n472,L70-S70,0.7,0.7',
    );
    const result = parseTastingCsv(
      'sample_code,liking,sweetness,sourness\n472,4,3,2',
      formulations,
      mapping.mappings,
    );
    expect(result.issues).toHaveLength(0);
    expect(result.records[0].mixtureId).toBe('L70-S70');
  });

  it('parses every row in the included example dataset', () => {
    const sample = readFileSync(
      new URL('../../public/sample-tasting-data.csv', import.meta.url),
      'utf8',
    );
    const result = parseTastingCsv(sample, formulations, []);
    expect(result.issues).toHaveLength(0);
    expect(result.records).toHaveLength(75);
    expect(new Set(result.records.map((row) => row.mixtureId)).size).toBe(25);
  });
});
