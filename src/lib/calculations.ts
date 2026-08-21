import type { AggregateResult, Formulation, PlannerConfig, TastingRecord } from '../types';

export const FL_OZ_TO_ML = 29.5735;

export const DEFAULT_CONFIG: PlannerConfig = {
  testersPerFormulation: 8,
  sampleVolume: 2,
  volumeUnit: 'fl-oz',
  overagePercent: 0,
  waterPercent: 76,
  lemonPercent: 13.3,
  sugarPercent: 10.7,
  waterDensity: 1,
  lemonDensity: 1.05,
  sugarBulkDensity: 0.845,
  variationPercent: 30,
  levels: 5,
  densityMode: 'conservative',
  measuredDensity: 1.05,
};

export function generateFactors(rangePercent: number, levels: number): number[] {
  if (!Number.isInteger(levels) || levels < 3 || levels % 2 === 0) {
    throw new Error('The number of levels must be an odd integer of at least 3.');
  }
  const range = rangePercent / 100;
  const step = (range * 2) / (levels - 1);
  return Array.from({ length: levels }, (_, index) =>
    Number((1 - range + step * index).toFixed(10)),
  );
}

export function calculateFractions(
  traditionalLemonFraction: number,
  traditionalSugarFraction: number,
  lemonFactor: number,
  sugarFactor: number,
) {
  const lemonFraction = traditionalLemonFraction * lemonFactor;
  const sugarFraction = traditionalSugarFraction * sugarFactor;
  return {
    waterFraction: 1 - lemonFraction - sugarFraction,
    lemonFraction,
    sugarFraction,
  };
}

export function getRequiredVolumeMl(config: PlannerConfig): number {
  const sampleMl =
    config.volumeUnit === 'fl-oz'
      ? config.sampleVolume * FL_OZ_TO_ML
      : config.sampleVolume;
  return (
    config.testersPerFormulation *
    sampleMl *
    (1 + config.overagePercent / 100)
  );
}

export function getTargetBatchMass(config: PlannerConfig): number {
  const volume = getRequiredVolumeMl(config);
  if (config.densityMode === 'measured') {
    return volume * config.measuredDensity;
  }
  const waterFraction = config.waterPercent / 100;
  const lemonFraction = config.lemonPercent / 100;
  return (
    volume /
    (waterFraction / config.waterDensity +
      lemonFraction / config.lemonDensity)
  );
}

export function formatFactor(factor: number): string {
  return String(Math.round(factor * 100));
}

export function generateFormulations(
  config: PlannerConfig,
  codes: Record<string, string> = {},
): Formulation[] {
  const factors = generateFactors(config.variationPercent, config.levels);
  const totalMass = getTargetBatchMass(config);
  const requiredVolumeMl = getRequiredVolumeMl(config);
  return factors.flatMap((lemonFactor) =>
    factors.map((sugarFactor) => {
      const fractions = calculateFractions(
        config.lemonPercent / 100,
        config.sugarPercent / 100,
        lemonFactor,
        sugarFactor,
      );
      const mixtureId = `L${formatFactor(lemonFactor)}-S${formatFactor(sugarFactor)}`;
      return {
        mixtureId,
        sampleCode: codes[mixtureId],
        lemonFactor,
        sugarFactor,
        ...fractions,
        waterMass: totalMass * fractions.waterFraction,
        lemonMass: totalMass * fractions.lemonFraction,
        sugarMass: totalMass * fractions.sugarFraction,
        totalMass,
        testers: config.testersPerFormulation,
        requiredVolumeMl,
      };
    }),
  );
}

export function preferenceVector(meanSweetness: number, meanSourness: number) {
  return { dx: 3 - meanSourness, dy: 3 - meanSweetness };
}

function mean(values: number[]): number {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function median(values: number[]): number {
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2
    ? ordered[middle]
    : (ordered[middle - 1] + ordered[middle]) / 2;
}

function sampleStandardDeviation(values: number[], average: number): number {
  if (values.length < 2) return 0;
  const variance =
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) /
    (values.length - 1);
  return Math.sqrt(variance);
}

export function aggregateResults(
  formulations: Formulation[],
  records: TastingRecord[],
): AggregateResult[] {
  return formulations.map((formulation) => {
    const rows = records.filter((row) => row.mixtureId === formulation.mixtureId);
    if (!rows.length) {
      return {
        formulation,
        count: 0,
        meanLiking: null,
        meanSweetness: null,
        meanSourness: null,
        medianLiking: null,
        standardDeviation: null,
        standardError: null,
        dx: 0,
        dy: 0,
      };
    }
    const liking = rows.map((row) => row.liking);
    const meanLiking = mean(liking);
    const meanSweetness = mean(rows.map((row) => row.sweetness));
    const meanSourness = mean(rows.map((row) => row.sourness));
    const standardDeviation = sampleStandardDeviation(liking, meanLiking);
    const { dx, dy } = preferenceVector(meanSweetness, meanSourness);
    return {
      formulation,
      count: rows.length,
      meanLiking,
      meanSweetness,
      meanSourness,
      medianLiking: median(liking),
      standardDeviation,
      standardError: standardDeviation / Math.sqrt(rows.length),
      dx,
      dy,
    };
  });
}

export function validateConfig(config: PlannerConfig): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(config.testersPerFormulation) || config.testersPerFormulation < 1) {
    errors.push('Tasters per formulation must be a positive whole number.');
  }
  if (!(config.sampleVolume > 0)) errors.push('Sample volume must be greater than zero.');
  if (config.overagePercent < 0) errors.push('Preparation overage cannot be negative.');
  const recipeTotal = config.waterPercent + config.lemonPercent + config.sugarPercent;
  if (Math.abs(recipeTotal - 100) > 0.05) {
    errors.push(`Traditional recipe fractions total ${recipeTotal.toFixed(2)}%; they must total 100%.`);
  }
  if (!(config.waterDensity > 0) || !(config.lemonDensity > 0)) {
    errors.push('Ingredient densities must be greater than zero.');
  }
  if (config.densityMode === 'measured' && !(config.measuredDensity > 0)) {
    errors.push('Measured density must be greater than zero.');
  }
  try {
    const factors = generateFactors(config.variationPercent, config.levels);
    for (const lemon of factors) {
      for (const sugar of factors) {
        if (
          calculateFractions(
            config.lemonPercent / 100,
            config.sugarPercent / 100,
            lemon,
            sugar,
          ).waterFraction < 0
        ) {
          errors.push('This variation creates at least one formulation with negative water.');
          return errors;
        }
      }
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : 'Variation settings are invalid.');
  }
  return errors;
}
