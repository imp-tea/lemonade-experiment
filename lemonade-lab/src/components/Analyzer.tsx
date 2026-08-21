import { useMemo, useState } from 'react';
import { aggregateResults, calculateFractions } from '../lib/calculations';
import { downloadText, parseMappingCsv, parseTastingCsv, toCsv } from '../lib/csv';
import type { Formulation, MappingRecord } from '../types';
import { Heatmap } from './Heatmap';

interface AnalyzerProps {
  formulations: Formulation[];
}

function formulationFromMapping(mapping: MappingRecord, fallback?: Formulation): Formulation {
  if (fallback) return { ...fallback, sampleCode: mapping.sampleCode ?? fallback.sampleCode };
  const fractions = mapping.waterFraction !== undefined && mapping.lemonFraction !== undefined && mapping.sugarFraction !== undefined
    ? { waterFraction: mapping.waterFraction, lemonFraction: mapping.lemonFraction, sugarFraction: mapping.sugarFraction }
    : calculateFractions(0.133, 0.107, mapping.lemonFactor, mapping.sugarFactor);
  return {
    mixtureId: mapping.mixtureId,
    sampleCode: mapping.sampleCode,
    lemonFactor: mapping.lemonFactor,
    sugarFactor: mapping.sugarFactor,
    ...fractions,
    waterMass: 0,
    lemonMass: 0,
    sugarMass: 0,
    totalMass: 0,
    testers: 0,
    requiredVolumeMl: 0,
  };
}

const value = (number: number | null) => number === null ? '' : number.toFixed(4);

export function Analyzer({ formulations }: AnalyzerProps) {
  const [dataText, setDataText] = useState('');
  const [dataName, setDataName] = useState('');
  const [mappings, setMappings] = useState<MappingRecord[]>([]);
  const [mappingIssues, setMappingIssues] = useState<Array<{ rowNumber: number; message: string }>>([]);
  const [mappingName, setMappingName] = useState('');

  const activeFormulations = useMemo(() => {
    if (!mappings.length) return formulations;
    return mappings.map((mapping) => formulationFromMapping(
      mapping,
      formulations.find((item) => item.mixtureId === mapping.mixtureId),
    )).sort((a, b) => a.lemonFactor - b.lemonFactor || a.sugarFactor - b.sugarFactor);
  }, [formulations, mappings]);

  const parsed = useMemo(
    () => dataText ? parseTastingCsv(dataText, activeFormulations, mappings) : { records: [], issues: [] },
    [activeFormulations, dataText, mappings],
  );
  const results = useMemo(
    () => aggregateResults(activeFormulations, parsed.records),
    [activeFormulations, parsed.records],
  );
  const levels = new Set(activeFormulations.map((item) => item.lemonFactor)).size || 5;
  const totalIssues = [...mappingIssues, ...parsed.issues];

  const readDataFile = async (file: File) => {
    setDataName(file.name);
    setDataText(await file.text());
  };

  const readMappingFile = async (file: File) => {
    const result = parseMappingCsv(await file.text());
    setMappings(result.mappings);
    setMappingIssues(result.issues);
    setMappingName(file.name);
  };

  const loadExample = async () => {
    const response = await fetch(`${import.meta.env.BASE_URL}sample-tasting-data.csv`);
    setDataText(await response.text());
    setDataName('sample-tasting-data.csv');
  };

  const exportAggregates = () => {
    const rows = results.map((result) => [
      result.formulation.sampleCode,
      result.formulation.mixtureId,
      result.formulation.lemonFactor,
      result.formulation.sugarFactor,
      result.count,
      value(result.meanLiking),
      value(result.meanSweetness),
      value(result.meanSourness),
      value(result.medianLiking),
      value(result.standardDeviation),
      value(result.standardError),
      result.dx.toFixed(4),
      result.dy.toFixed(4),
    ]);
    downloadText('lemon-lab-aggregate-results.csv', toCsv([
      'sample_code', 'mixture_id', 'lemon_factor', 'sugar_factor', 'n',
      'mean_liking', 'mean_sweetness', 'mean_sourness', 'median_liking',
      'liking_standard_deviation', 'liking_standard_error', 'vector_dx', 'vector_dy',
    ], rows));
  };

  return (
    <>
      <section className="hero-grid analyzer-hero">
        <div>
          <p className="kicker">After the tasting</p>
          <h2>Turn ratings into a <em>recipe direction.</em></h2>
          <p className="intro">Upload classroom responses to compare liking across the formulation grid. Every row is processed here in your browser—nothing is uploaded.</p>
        </div>
        <aside className="experiment-card analyze-card">
          <p className="card-label">Data privacy</p>
          <div className="privacy-icon" aria-hidden="true">✓</div>
          <p className="privacy-title">Your CSV never leaves this device.</p>
          <p className="privacy-copy">Parsing, validation, statistics, and visualization all run locally.</p>
        </aside>
      </section>

      <section className="panel upload-panel" aria-labelledby="upload-heading">
        <div className="section-heading">
          <div><span>1</span><h3 id="upload-heading">Add tasting data</h3></div>
          <p>Use direct mixture IDs or blinded sample codes.</p>
        </div>
        <div className="upload-grid">
          <label className="file-drop">
            <input type="file" accept="text/csv,.csv" onChange={(event) => event.target.files?.[0] && void readDataFile(event.target.files[0])} />
            <span className="file-icon">CSV</span>
            <strong>{dataName || 'Choose tasting responses'}</strong>
            <small>Required columns: liking, sweetness, sourness, plus mixture_id or sample_code</small>
            <span className="button secondary fake-button">Choose CSV</span>
          </label>
          <div className="mapping-upload">
            <p className="kicker">Optional mapping</p>
            <h4>Using blind codes?</h4>
            <p>Upload the preparation CSV or confidential code key from the planner. Current-session codes already work automatically.</p>
            <label className="inline-file"><input type="file" accept="text/csv,.csv" onChange={(event) => event.target.files?.[0] && void readMappingFile(event.target.files[0])} /><span>{mappingName || 'Choose mapping CSV'}</span></label>
          </div>
        </div>
        <div className="example-row"><span>No classroom data yet?</span><button className="text-button" onClick={() => void loadExample()}>Load the example dataset</button><a href={`${import.meta.env.BASE_URL}sample-tasting-data.csv`} download>Download example CSV</a></div>
      </section>

      {dataText && (
        <section className="validation-summary" aria-live="polite">
          <div className={totalIssues.length ? 'validation-badge warning' : 'validation-badge success'}>{totalIssues.length ? '!' : '✓'}</div>
          <div>
            <h3>{totalIssues.length ? 'Some rows need attention' : 'Data looks ready'}</h3>
            <p>{parsed.records.length} valid observations across {new Set(parsed.records.map((item) => item.mixtureId)).size} formulations. Ratings of 1 and 5 are retained as valid responses.</p>
          </div>
          <div className="validation-count"><strong>{totalIssues.length}</strong><span>issues</span></div>
        </section>
      )}

      {totalIssues.length > 0 && (
        <section className="issue-report" aria-labelledby="issues-heading">
          <h3 id="issues-heading">Rows to review</h3>
          <div className="table-wrap"><table><thead><tr><th>CSV row</th><th>Issue</th></tr></thead><tbody>{totalIssues.map((issue, index) => <tr key={`${issue.rowNumber}-${index}`}><td>{issue.rowNumber}</td><td>{issue.message}</td></tr>)}</tbody></table></div>
        </section>
      )}

      <section className="visualization-section" aria-labelledby="heatmap-heading">
        <div className="visualization-header">
          <div><p className="kicker">Preference map</p><h3 id="heatmap-heading">Mean overall liking</h3><p>Color shows liking on one fixed 1–5 scale. Click or tap a cell for its full statistics.</p></div>
          <div className="legend"><span>1 · Low</span><div className="legend-bar" /><span>5 · High</span></div>
        </div>
        <Heatmap results={results} levels={levels} />
        <div className="vector-key">
          <div className="vector-compass" aria-hidden="true"><span className="up">More sugar</span><span className="right">More lemon</span><span className="down">Less sugar</span><span className="left">Less lemon</span><i>↗</i></div>
          <div><h4>How to read the arrows</h4><p>Arrows point toward the average change tasters requested: right/left means more/less lemon; up/down means more/less sugar. A longer arrow means a stronger request. A dot means the average response was “just right” for both.</p></div>
        </div>
      </section>

      <section className="results-section analysis-table" aria-labelledby="summary-heading">
        <div className="results-header"><div><p className="kicker">Measured results</p><h3 id="summary-heading">Formulation summary</h3></div><button className="button primary" onClick={exportAggregates}>Download aggregate CSV</button></div>
        <div className="table-wrap"><table>
          <thead><tr><th>Mixture</th><th>n</th><th>Mean liking</th><th>Mean sweetness</th><th>Mean sourness</th><th>Median liking</th><th>SD</th><th>SE</th><th>Arrow dx</th><th>Arrow dy</th></tr></thead>
          <tbody>{results.map((result) => <tr key={result.formulation.mixtureId}><th scope="row">{result.formulation.mixtureId}</th><td>{result.count}</td><td>{value(result.meanLiking) || '—'}</td><td>{value(result.meanSweetness) || '—'}</td><td>{value(result.meanSourness) || '—'}</td><td>{value(result.medianLiking) || '—'}</td><td>{value(result.standardDeviation) || '—'}</td><td>{value(result.standardError) || '—'}</td><td>{result.count ? result.dx.toFixed(3) : '—'}</td><td>{result.count ? result.dy.toFixed(3) : '—'}</td></tr>)}</tbody>
        </table></div>
      </section>
    </>
  );
}
