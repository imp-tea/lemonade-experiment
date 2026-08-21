import { useRef } from 'react';
import {
  FL_OZ_TO_ML,
  generateFactors,
  getRequiredVolumeMl,
  getTargetBatchMass,
} from '../lib/calculations';
import { downloadText, toCsv } from '../lib/csv';
import type { Formulation, PlannerConfig } from '../types';

interface PlannerProps {
  config: PlannerConfig;
  setConfig: (config: PlannerConfig) => void;
  formulations: Formulation[];
  errors: string[];
  codes: Record<string, string>;
  setCodes: (codes: Record<string, string>) => void;
  onReset: () => void;
  onAnalyze: () => void;
}

const percent = (value: number) => `${(value * 100).toFixed(2)}%`;
const grams = (value: number) => value.toFixed(1);

function randomThreeDigitCode(used: Set<string>): string {
  const values = new Uint32Array(1);
  let code = '';
  do {
    crypto.getRandomValues(values);
    code = String(100 + (values[0] % 900));
  } while (used.has(code));
  used.add(code);
  return code;
}

export function Planner({
  config,
  setConfig,
  formulations,
  errors,
  codes,
  setCodes,
  onReset,
  onAnalyze,
}: PlannerProps) {
  const importRef = useRef<HTMLInputElement>(null);
  const factors = errors.length ? [] : generateFactors(config.variationPercent, config.levels);
  const requiredVolume = errors.length ? 0 : getRequiredVolumeMl(config);
  const targetMass = errors.length ? 0 : getTargetBatchMass(config);
  const recipeTotal = config.waterPercent + config.lemonPercent + config.sugarPercent;

  const update = <K extends keyof PlannerConfig>(key: K, value: PlannerConfig[K]) => {
    setConfig({ ...config, [key]: value });
  };

  const exportPreparation = () => {
    const headers = [
      'sample_code', 'mixture_id', 'lemon_factor', 'sugar_factor',
      'water_percent', 'lemon_percent', 'sugar_percent',
      'water_mass_g', 'lemon_mass_g', 'sugar_mass_g', 'total_mass_g',
      'testers', 'required_volume_ml',
    ];
    const rows = formulations.map((item) => [
      item.sampleCode, item.mixtureId, item.lemonFactor, item.sugarFactor,
      (item.waterFraction * 100).toFixed(4), (item.lemonFraction * 100).toFixed(4),
      (item.sugarFraction * 100).toFixed(4), item.waterMass.toFixed(3),
      item.lemonMass.toFixed(3), item.sugarMass.toFixed(3), item.totalMass.toFixed(3),
      item.testers, item.requiredVolumeMl.toFixed(3),
    ]);
    downloadText('lemon-lab-preparation.csv', toCsv(headers, rows));
  };

  const exportCodeKey = () => {
    const rows = formulations.map((item) => [
      item.sampleCode, item.mixtureId, item.lemonFactor, item.sugarFactor,
    ]);
    downloadText(
      'lemon-lab-confidential-code-key.csv',
      toCsv(['sample_code', 'mixture_id', 'lemon_factor', 'sugar_factor'], rows),
    );
  };

  const generateCodes = () => {
    const used = new Set<string>();
    const next = Object.fromEntries(
      formulations.map((formulation) => [formulation.mixtureId, randomThreeDigitCode(used)]),
    );
    setCodes(next);
  };

  const exportConfig = () => {
    downloadText(
      'lemon-lab-configuration.json',
      JSON.stringify({ version: 1, config, codes }, null, 2),
      'application/json',
    );
  };

  const importConfig = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as { config?: PlannerConfig; codes?: Record<string, string> };
      if (!parsed.config) throw new Error('No experiment configuration found.');
      setConfig({ ...config, ...parsed.config });
      setCodes(parsed.codes ?? {});
    } catch {
      window.alert('That file is not a valid Lemon Lab configuration.');
    }
  };

  return (
    <>
      <section className="hero-grid">
        <div>
          <p className="kicker">Before the tasting</p>
          <h2>Plan every pour.<br />Change the <em>recipe</em>, carefully.</h2>
          <p className="intro">
            Turn a classic lemonade recipe into a controlled factorial experiment.
            Set serving needs, generate every formulation, and prepare a classroom-ready mixing sheet.
          </p>
        </div>
        <aside className="experiment-card" aria-label="Experiment summary">
          <p className="card-label">Experiment at a glance</p>
          <div className="big-stat">{config.levels ** 2}</div>
          <p className="stat-caption">unique formulations</p>
          <div className="stat-row">
            <span><b>{config.levels} × {config.levels}</b>lemon &amp; sugar levels</span>
            <span><b>{config.testersPerFormulation * config.levels ** 2}</b>total tastings</span>
          </div>
        </aside>
      </section>

      {errors.length > 0 && (
        <div className="alert error" role="alert">
          <strong>Check the experiment setup</strong>
          <ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul>
        </div>
      )}

      <section className="panel" aria-labelledby="serving-heading">
        <div className="section-heading">
          <div><span>1</span><h3 id="serving-heading">Serving plan</h3></div>
          <p>Start with how much each formulation needs to serve.</p>
        </div>
        <div className="form-grid four">
          <label>
            Tasters per formulation
            <input type="number" min="1" step="1" value={config.testersPerFormulation}
              onChange={(event) => update('testersPerFormulation', Number(event.target.value))} />
          </label>
          <label>
            Sample per tester
            <div className="input-unit">
              <input type="number" min="0.1" step="0.1" value={config.sampleVolume}
                onChange={(event) => update('sampleVolume', Number(event.target.value))} />
              <select aria-label="Sample volume unit" value={config.volumeUnit}
                onChange={(event) => update('volumeUnit', event.target.value as PlannerConfig['volumeUnit'])}>
                <option value="fl-oz">US fl oz</option>
                <option value="ml">mL</option>
              </select>
            </div>
            <small>{config.volumeUnit === 'fl-oz' ? `${(config.sampleVolume * FL_OZ_TO_ML).toFixed(1)} mL per taste` : 'Entered directly in milliliters'}</small>
          </label>
          <label>
            Preparation overage
            <div className="suffix-input"><input type="number" min="0" step="1" value={config.overagePercent}
              onChange={(event) => update('overagePercent', Number(event.target.value))} /><span>%</span></div>
            <small>Optional allowance for spills and pouring.</small>
          </label>
          <div className="result-tile">
            <span>Required per formulation</span>
            <strong>{requiredVolume.toFixed(1)} <small>mL</small></strong>
            <p>{config.testersPerFormulation} tasters × {config.sampleVolume} {config.volumeUnit === 'fl-oz' ? 'US fl oz' : 'mL'}{config.overagePercent ? ` + ${config.overagePercent}%` : ''}</p>
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="recipe-heading">
        <div className="section-heading">
          <div><span>2</span><h3 id="recipe-heading">Recipe &amp; experiment design</h3></div>
          <p>Traditional amounts stay at the center of the grid.</p>
        </div>
        <div className="recipe-layout">
          <div>
            <h4>Traditional recipe mass fractions</h4>
            <div className="form-grid three compact">
              <label>Water <div className="suffix-input"><input type="number" step="0.1" value={config.waterPercent} onChange={(e) => update('waterPercent', Number(e.target.value))} /><span>%</span></div></label>
              <label>Lemon juice <div className="suffix-input"><input type="number" step="0.1" value={config.lemonPercent} onChange={(e) => update('lemonPercent', Number(e.target.value))} /><span>%</span></div></label>
              <label>Sugar <div className="suffix-input"><input type="number" step="0.1" value={config.sugarPercent} onChange={(e) => update('sugarPercent', Number(e.target.value))} /><span>%</span></div></label>
            </div>
            <div className={`total-check ${Math.abs(recipeTotal - 100) <= 0.05 ? 'valid' : 'invalid'}`}>
              Recipe total <strong>{recipeTotal.toFixed(1)}%</strong>
            </div>
          </div>
          <div>
            <h4>Experimental variation</h4>
            <div className="form-grid two compact">
              <label>Range around traditional <div className="suffix-input"><input type="number" min="0" max="200" step="5" value={config.variationPercent} onChange={(e) => update('variationPercent', Number(e.target.value))} /><span>±%</span></div></label>
              <label>Number of levels<select value={config.levels} onChange={(e) => update('levels', Number(e.target.value))}><option value="3">3 levels</option><option value="5">5 levels</option><option value="7">7 levels</option><option value="9">9 levels</option></select></label>
            </div>
            <div className="factor-chips" aria-label="Generated experimental levels">
              {factors.map((factor) => <span key={factor} className={factor === 1 ? 'center' : ''}>{Math.round(factor * 100)}%</span>)}
            </div>
          </div>
        </div>

        <details className="advanced-settings">
          <summary>Advanced density settings</summary>
          <div className="advanced-grid">
            <label>Water density <div className="suffix-input"><input type="number" min="0.1" step="0.001" value={config.waterDensity} onChange={(e) => update('waterDensity', Number(e.target.value))} /><span>g/mL</span></div></label>
            <label>Lemon juice density <div className="suffix-input"><input type="number" min="0.1" step="0.001" value={config.lemonDensity} onChange={(e) => update('lemonDensity', Number(e.target.value))} /><span>g/mL</span></div></label>
            <label>Dry sugar bulk density <div className="suffix-input read-only"><input readOnly value={config.sugarBulkDensity} /><span>g/mL</span></div></label>
          </div>
          <p className="note">Dry sugar bulk density includes air between crystals. It is shown for reference only and is not used to estimate finished lemonade volume after the sugar dissolves.</p>
        </details>
      </section>

      <section className="panel" aria-labelledby="mass-heading">
        <div className="section-heading">
          <div><span>3</span><h3 id="mass-heading">Batch mass estimate</h3></div>
          <p>One target mass is used for every formulation.</p>
        </div>
        <fieldset className="mode-selector">
          <legend>Calculation method</legend>
          <label className={config.densityMode === 'conservative' ? 'selected' : ''}>
            <input type="radio" name="density-mode" value="conservative" checked={config.densityMode === 'conservative'} onChange={() => update('densityMode', 'conservative')} />
            <span><b>Conservative planning estimate</b><small>Uses water and lemon volume; ignores dissolved sugar volume.</small></span>
          </label>
          <label className={config.densityMode === 'measured' ? 'selected' : ''}>
            <input type="radio" name="density-mode" value="measured" checked={config.densityMode === 'measured'} onChange={() => update('densityMode', 'measured')} />
            <span><b>Use measured finished-lemonade density</b><small>Best after measuring a small pilot batch.</small></span>
          </label>
        </fieldset>
        {config.densityMode === 'measured' && (
          <label className="measured-field">Measured finished density <div className="suffix-input"><input type="number" min="0.1" step="0.001" value={config.measuredDensity} onChange={(e) => update('measuredDensity', Number(e.target.value))} /><span>g/mL</span></div></label>
        )}
        <div className="mass-result">
          <div><p>Target batch mass</p><strong>{targetMass.toFixed(1)} <span>g</span></strong></div>
          <p>{config.densityMode === 'conservative'
            ? 'This calculation ignores the volume contributed by dissolved sugar, so it intentionally tends to prepare somewhat more lemonade than the nominal serving volume requires.'
            : `Calculated as ${requiredVolume.toFixed(1)} mL × ${config.measuredDensity.toFixed(3)} g/mL.`}</p>
        </div>
      </section>

      <section className="results-section" aria-labelledby="formulations-heading">
        <div className="results-header">
          <div><p className="kicker">Preparation plan</p><h3 id="formulations-heading">{formulations.length} formulations, ready to mix</h3></div>
          <div className="button-row">
            <button className="button secondary" onClick={generateCodes} disabled={!!errors.length}>Generate blind codes</button>
            <button className="button primary" onClick={exportPreparation} disabled={!!errors.length}>Download preparation CSV</button>
          </div>
        </div>

        <div className="matrix-wrap">
          <div className="matrix-y-label">Sugar (% of traditional)</div>
          <div className="matrix-grid" style={{ gridTemplateColumns: `repeat(${config.levels}, minmax(70px, 1fr))` }}>
            {[...factors].reverse().flatMap((sugarFactor) =>
              factors.map((lemonFactor) => {
                const item = formulations.find((formulation) => formulation.lemonFactor === lemonFactor && formulation.sugarFactor === sugarFactor);
                const center = lemonFactor === 1 && sugarFactor === 1;
                return <div key={`${lemonFactor}-${sugarFactor}`} className={`matrix-cell ${center ? 'traditional' : ''}`}>
                  <span>{Math.round(sugarFactor * 100)}%</span><b>{item?.mixtureId}</b>{item?.sampleCode && <small>Code {item.sampleCode}</small>}
                </div>;
              }),
            )}
          </div>
          <div className="matrix-x-label">Lemon juice (% of traditional)</div>
        </div>

        <div className="table-wrap">
          <table>
            <caption className="sr-only">Preparation masses for every lemonade formulation</caption>
            <thead><tr><th>Mixture</th><th>Code</th><th>Lemon level</th><th>Sugar level</th><th>Water %</th><th>Lemon %</th><th>Sugar %</th><th>Water g</th><th>Lemon g</th><th>Sugar g</th><th>Total g</th><th>Tasters</th><th>Volume mL</th></tr></thead>
            <tbody>{formulations.map((item) => <tr key={item.mixtureId} className={item.lemonFactor === 1 && item.sugarFactor === 1 ? 'traditional-row' : ''}>
              <th scope="row">{item.mixtureId}{item.lemonFactor === 1 && item.sugarFactor === 1 && <small> Traditional</small>}</th>
              <td>{item.sampleCode ?? '—'}</td><td>{Math.round(item.lemonFactor * 100)}%</td><td>{Math.round(item.sugarFactor * 100)}%</td>
              <td>{percent(item.waterFraction)}</td><td>{percent(item.lemonFraction)}</td><td>{percent(item.sugarFraction)}</td>
              <td>{grams(item.waterMass)}</td><td>{grams(item.lemonMass)}</td><td>{grams(item.sugarMass)}</td><td>{grams(item.totalMass)}</td><td>{item.testers}</td><td>{item.requiredVolumeMl.toFixed(1)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="table-actions">
          {Object.keys(codes).length > 0 && <button className="text-button" onClick={exportCodeKey}>Download confidential code key</button>}
          <button className="text-button" onClick={() => window.print()}>Print preparation sheet</button>
          <button className="text-button" onClick={exportConfig}>Export setup as JSON</button>
          <button className="text-button" onClick={() => importRef.current?.click()}>Import setup</button>
          <input ref={importRef} className="sr-only" type="file" accept="application/json,.json" onChange={(e) => e.target.files?.[0] && void importConfig(e.target.files[0])} />
          <button className="text-button danger" onClick={onReset}>Reset to defaults</button>
        </div>
      </section>

      <section className="next-step">
        <div><p className="kicker">After the tasting</p><h3>Collected the rating sheets?</h3><p>Bring your CSV into the analyzer to see liking patterns and requested recipe changes.</p></div>
        <button className="button light" onClick={onAnalyze}>Analyze results <span aria-hidden="true">→</span></button>
      </section>
    </>
  );
}
