import { describe, expect, it } from 'vitest';
import {
  calculateFractions,
  generateFactors,
  preferenceVector,
} from '../lib/calculations';

describe('formulation calculations', () => {
  it('keeps the traditional center formulation unchanged', () => {
    const result = calculateFractions(0.133, 0.107, 1, 1);
    expect(result.waterFraction).toBeCloseTo(0.76);
    expect(result.lemonFraction).toBeCloseTo(0.133);
    expect(result.sugarFraction).toBeCloseTo(0.107);
  });

  it('calculates the high-high formulation', () => {
    const result = calculateFractions(0.133, 0.107, 1.3, 1.3);
    expect(result.waterFraction).toBeCloseTo(0.688);
    expect(result.lemonFraction).toBeCloseTo(0.1729);
    expect(result.sugarFraction).toBeCloseTo(0.1391);
  });

  it('calculates the low-low formulation', () => {
    const result = calculateFractions(0.133, 0.107, 0.7, 0.7);
    expect(result.waterFraction).toBeCloseTo(0.832);
    expect(result.lemonFraction).toBeCloseTo(0.0931);
    expect(result.sugarFraction).toBeCloseTo(0.0749);
  });

  it('generates five evenly spaced factors centered at one', () => {
    expect(generateFactors(30, 5)).toEqual([0.7, 0.85, 1, 1.15, 1.3]);
  });
});

describe('preference vectors', () => {
  it.each([
    [3, 3, 0, 0],
    [5, 5, -2, -2],
    [1, 1, 2, 2],
  ])('maps sweetness %s and sourness %s', (sweetness, sourness, dx, dy) => {
    expect(preferenceVector(sweetness, sourness)).toEqual({ dx, dy });
  });
});
