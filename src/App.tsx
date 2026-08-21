import { useEffect, useMemo, useState } from 'react';
import { Analyzer } from './components/Analyzer';
import { Planner } from './components/Planner';
import { DEFAULT_CONFIG, generateFormulations, validateConfig } from './lib/calculations';
import type { PlannerConfig } from './types';

type Tool = 'planner' | 'analyzer';
const STORAGE_KEY = 'lemon-lab-experiment-v1';

function loadState(): { config: PlannerConfig; codes: Record<string, string> } {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return { config: DEFAULT_CONFIG, codes: {} };
    const parsed = JSON.parse(saved) as { config?: Partial<PlannerConfig>; codes?: Record<string, string> };
    return { config: { ...DEFAULT_CONFIG, ...parsed.config }, codes: parsed.codes ?? {} };
  } catch {
    return { config: DEFAULT_CONFIG, codes: {} };
  }
}

export default function App() {
  const [initial] = useState(loadState);
  const [tool, setTool] = useState<Tool>('planner');
  const [config, setConfig] = useState(initial.config);
  const [codes, setCodes] = useState(initial.codes);
  const errors = useMemo(() => validateConfig(config), [config]);
  const formulations = useMemo(
    () => errors.length ? [] : generateFormulations(config, codes),
    [codes, config, errors.length],
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ config, codes }));
  }, [codes, config]);

  const chooseTool = (next: Tool) => {
    setTool(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const reset = () => {
    if (!window.confirm('Reset the planner and blind codes to their defaults?')) return;
    setConfig(DEFAULT_CONFIG);
    setCodes({});
  };

  return (
    <main className="app-shell">
      <header className="site-header">
        <button className="brand-button" onClick={() => chooseTool('planner')} aria-label="Lemon Lab home">
          <span className="brand-mark" aria-hidden="true">L</span>
          <span><small>Classroom experiment toolkit</small><strong>Lemon Lab</strong></span>
        </button>
        <div className="privacy-pill"><span /> Data stays on this device</div>
      </header>

      <nav className="tool-tabs" aria-label="Experiment tools">
        <button className={tool === 'planner' ? 'active' : ''} onClick={() => chooseTool('planner')} aria-current={tool === 'planner' ? 'page' : undefined}>01&nbsp;&nbsp;Plan the experiment</button>
        <button className={tool === 'analyzer' ? 'active' : ''} onClick={() => chooseTool('analyzer')} aria-current={tool === 'analyzer' ? 'page' : undefined}>02&nbsp;&nbsp;Analyze results</button>
        <button onClick={() => document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' })}>How it works</button>
      </nav>

      {tool === 'planner' ? (
        <Planner config={config} setConfig={setConfig} formulations={formulations} errors={errors} codes={codes} setCodes={setCodes} onReset={reset} onAnalyze={() => chooseTool('analyzer')} />
      ) : <Analyzer formulations={formulations} />}

      <section className="about-section" id="about">
        <div><p className="kicker">About this experiment</p><h2>Two ingredients move.<br />Three responses tell the story.</h2></div>
        <div className="about-grid">
          <article><span>01</span><h3>What changes</h3><p>Lemon-juice amount and sugar amount are the two independent variables. The traditional recipe sits in the center; every other batch varies these mass fractions while keeping total batch mass the same.</p></article>
          <article><span>02</span><h3>What the color means</h3><p>Overall liking is the main preference response. The heatmap uses one fixed 1–5 scale, so every formulation can be compared directly. Missing cells stay missing; they are never estimated.</p></article>
          <article><span>03</span><h3>What the arrows mean</h3><p>Sweetness and sourness ratings describe where tasters want the recipe to move. Arrows combine those average requests into a consistent direction and strength.</p></article>
          <article><span>04</span><h3>What counts as data</h3><p>Ratings of 1 and 5 are legitimate responses—not automatic outliers. Every valid observation is included, and the actual sample count is always shown.</p></article>
        </div>
        <p className="about-note">The volume calculation is a planning approximation. Its conservative default ignores dissolved sugar volume so the class is more likely to prepare enough lemonade.</p>
      </section>

      <footer><div className="brand-mark" aria-hidden="true">L</div><p><strong>Lemon Lab</strong><br />A local-first classroom experiment tool.</p><p>Built for preparation, tasting, and curious questions.</p></footer>
    </main>
  );
}
