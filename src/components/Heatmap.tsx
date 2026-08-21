import { useMemo, useState } from 'react';
import type { AggregateResult } from '../types';

interface HeatmapProps {
  results: AggregateResult[];
  levels: number;
}

function mix(start: [number, number, number], end: [number, number, number], amount: number) {
  return start.map((value, index) => Math.round(value + (end[index] - value) * amount));
}

function likingColor(value: number | null): string {
  if (value === null) return '#e6e5df';
  const low: [number, number, number] = [242, 234, 213];
  const middle: [number, number, number] = [211, 222, 77];
  const high: [number, number, number] = [20, 84, 71];
  const rgb = value <= 3
    ? mix(low, middle, (value - 1) / 2)
    : mix(middle, high, (value - 3) / 2);
  return `rgb(${rgb.join(',')})`;
}

function Arrow({ dx, dy, dark }: { dx: number; dy: number; dark: boolean }) {
  const color = dark ? '#17342e' : '#ffffff';
  if (Math.abs(dx) < 0.06 && Math.abs(dy) < 0.06) {
    return <svg className="vector" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="5" fill={color} /></svg>;
  }
  const scale = 14;
  const endX = 50 + dx * scale;
  const endY = 50 - dy * scale;
  const vectorX = endX - 50;
  const vectorY = endY - 50;
  const vectorLength = Math.hypot(vectorX, vectorY);
  const unitX = vectorX / vectorLength;
  const unitY = vectorY / vectorLength;

  // The shaft stops beneath the head instead of sharing its tip. This keeps
  // the rounded line cap from visibly protruding beyond the arrowhead.
  const headLength = Math.min(10, Math.max(4, vectorLength * 0.35), vectorLength * 0.75);
  const headHalfWidth = Math.max(2.5, headLength * 0.58);
  const baseX = endX - unitX * headLength;
  const baseY = endY - unitY * headLength;
  const leftX = baseX - unitY * headHalfWidth;
  const leftY = baseY + unitX * headHalfWidth;
  const rightX = baseX + unitY * headHalfWidth;
  const rightY = baseY - unitX * headHalfWidth;
  const shaftTuck = Math.min(1.5, headLength * 0.3);
  const shaftEndX = baseX + unitX * shaftTuck;
  const shaftEndY = baseY + unitY * shaftTuck;
  return (
    <svg className="vector" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="2.4" fill={color} />
      <line x1="50" y1="50" x2={shaftEndX} y2={shaftEndY} stroke={color} strokeWidth="4" strokeLinecap="round" />
      <polygon points={`${endX},${endY} ${leftX},${leftY} ${rightX},${rightY}`} fill={color} />
    </svg>
  );
}

const score = (value: number | null, digits = 2) => value === null ? '—' : value.toFixed(digits);

export function Heatmap({ results, levels }: HeatmapProps) {
  const lemonFactors = useMemo(() => [...new Set(results.map((item) => item.formulation.lemonFactor))].sort((a, b) => a - b), [results]);
  const sugarFactors = useMemo(() => [...new Set(results.map((item) => item.formulation.sugarFactor))].sort((a, b) => b - a), [results]);
  const initial = results.find((item) => item.formulation.lemonFactor === 1 && item.formulation.sugarFactor === 1) ?? results[0];
  const [selectedId, setSelectedId] = useState(initial?.formulation.mixtureId ?? '');

  const effectiveSelectedId = results.some((item) => item.formulation.mixtureId === selectedId)
    ? selectedId
    : (initial?.formulation.mixtureId ?? '');
  const selected = results.find((item) => item.formulation.mixtureId === effectiveSelectedId) ?? initial;

  return (
    <div className="heatmap-layout">
      <div className="heatmap-main">
        <div className="heatmap-axis-y">Sugar (% of traditional)</div>
        <div className="heatmap-stage">
          <div className="heatmap-grid" style={{ gridTemplateColumns: `repeat(${levels}, minmax(82px, 1fr))` }}>
            {sugarFactors.flatMap((sugar) => lemonFactors.map((lemon) => {
              const item = results.find((result) => result.formulation.lemonFactor === lemon && result.formulation.sugarFactor === sugar);
              if (!item) return null;
              const background = likingColor(item.meanLiking);
              const dark = item.meanLiking === null || item.meanLiking < 3.65;
              return (
                <button
                  type="button"
                  key={item.formulation.mixtureId}
                  className={`heatmap-cell ${effectiveSelectedId === item.formulation.mixtureId ? 'selected' : ''} ${item.count === 0 ? 'missing' : ''}`}
                  style={{ background, color: dark ? '#17342e' : '#fff' }}
                  onClick={() => setSelectedId(item.formulation.mixtureId)}
                  aria-label={`${item.formulation.mixtureId}: ${item.count ? `mean liking ${score(item.meanLiking)}, ${item.count} ratings` : 'no ratings'}`}
                >
                  <span className="cell-id">{item.formulation.mixtureId}</span>
                  {item.count > 0 ? <>
                    <span className="cell-mean">{score(item.meanLiking, 1)}</span>
                    <span className="cell-count">n = {item.count}</span>
                    <Arrow dx={item.dx} dy={item.dy} dark={dark} />
                  </> : <span className="no-data">No data</span>}
                </button>
              );
            }))}
          </div>
          <div className="heatmap-x-ticks" style={{ gridTemplateColumns: `repeat(${levels}, 1fr)` }}>
            {lemonFactors.map((factor) => <span key={factor}>{Math.round(factor * 100)}%</span>)}
          </div>
          <div className="heatmap-axis-x">Lemon juice (% of traditional)</div>
        </div>
      </div>

      <aside className="cell-detail" aria-live="polite">
        {selected && <>
          <div className="detail-title"><div><p>Selected formulation</p><h4>{selected.formulation.mixtureId}</h4></div>{selected.formulation.sampleCode && <span>Code {selected.formulation.sampleCode}</span>}</div>
          <dl className="detail-grid">
            <div><dt>Mean liking</dt><dd>{score(selected.meanLiking)}</dd></div>
            <div><dt>Ratings</dt><dd>{selected.count}</dd></div>
            <div><dt>Lemon factor</dt><dd>{Math.round(selected.formulation.lemonFactor * 100)}%</dd></div>
            <div><dt>Sugar factor</dt><dd>{Math.round(selected.formulation.sugarFactor * 100)}%</dd></div>
            <div><dt>Water</dt><dd>{(selected.formulation.waterFraction * 100).toFixed(2)}%</dd></div>
            <div><dt>Lemon</dt><dd>{(selected.formulation.lemonFraction * 100).toFixed(2)}%</dd></div>
            <div><dt>Sugar</dt><dd>{(selected.formulation.sugarFraction * 100).toFixed(2)}%</dd></div>
          </dl>
          <div className="sensory-detail">
            <h5>Average adjustment</h5>
            <div><span>Sweetness</span><b>{score(selected.meanSweetness)}</b></div>
            <div><span>Sourness</span><b>{score(selected.meanSourness)}</b></div>
            {selected.count > 0 && <p>Vector: {selected.dx.toFixed(2)} lemon, {selected.dy.toFixed(2)} sugar</p>}
          </div>
          {selected.count > 0 && <dl className="secondary-stats">
            <div><dt>Median liking</dt><dd>{score(selected.medianLiking)}</dd></div>
            <div><dt>Std. deviation</dt><dd>{score(selected.standardDeviation)}</dd></div>
            <div><dt>Std. error</dt><dd>{score(selected.standardError)}</dd></div>
          </dl>}
        </>}
      </aside>
    </div>
  );
}
