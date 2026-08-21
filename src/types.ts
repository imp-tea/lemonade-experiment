export type VolumeUnit = 'fl-oz' | 'ml';
export type DensityMode = 'conservative' | 'measured';

export interface PlannerConfig {
  testersPerFormulation: number;
  sampleVolume: number;
  volumeUnit: VolumeUnit;
  overagePercent: number;
  waterPercent: number;
  lemonPercent: number;
  sugarPercent: number;
  waterDensity: number;
  lemonDensity: number;
  sugarBulkDensity: number;
  variationPercent: number;
  levels: number;
  densityMode: DensityMode;
  measuredDensity: number;
}

export interface Formulation {
  mixtureId: string;
  sampleCode?: string;
  lemonFactor: number;
  sugarFactor: number;
  waterFraction: number;
  lemonFraction: number;
  sugarFraction: number;
  waterMass: number;
  lemonMass: number;
  sugarMass: number;
  totalMass: number;
  testers: number;
  requiredVolumeMl: number;
}

export interface MappingRecord {
  sampleCode?: string;
  mixtureId: string;
  lemonFactor: number;
  sugarFactor: number;
  waterFraction?: number;
  lemonFraction?: number;
  sugarFraction?: number;
}

export interface TastingRecord {
  rowNumber: number;
  mixtureId: string;
  sampleCode?: string;
  liking: number;
  sweetness: number;
  sourness: number;
}

export interface ValidationIssue {
  rowNumber: number;
  message: string;
}

export interface AggregateResult {
  formulation: Formulation;
  count: number;
  meanLiking: number | null;
  meanSweetness: number | null;
  meanSourness: number | null;
  medianLiking: number | null;
  standardDeviation: number | null;
  standardError: number | null;
  dx: number;
  dy: number;
}
