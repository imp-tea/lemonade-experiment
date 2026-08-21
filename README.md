# Lemon Lab

Lemon Lab is a static, local-first React application for planning and analyzing a classroom lemonade taste experiment. It generates a factorial formulation grid, preparation masses, blinded sample codes, CSV exports, data-validation reports, a fixed-scale liking heatmap, and sensory preference vectors.

All calculations and CSV processing happen in the browser. There is no backend, account system, analytics, or cloud data storage.

## Requirements

- Node.js 22.13 or newer
- npm

## Install and run locally

    npm install
    npm run dev

Open the local address printed by Vite, normally http://localhost:3000.

## Test and build

    npm test
    npm run lint
    npm run build

The production site is written to dist/. To preview it locally:

    npm run preview

## GitHub Pages deployment

The workflow at .github/workflows/deploy-pages.yml tests, builds, and deploys the site whenever main is updated. In the GitHub repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.

The workflow passes the repository name as Vite's base path, so assets work when the site is hosted at https://USERNAME.github.io/REPOSITORY/. For a custom domain or root user site, change BASE_PATH in the workflow to /.

## Data formats

Tasting data may identify formulations directly:

    mixture_id,liking,sweetness,sourness
    L70-S70,4,3,2

Or it may use blind codes:

    sample_code,liking,sweetness,sourness
    472,4,3,2

When blind codes are used after a reload or on another device, upload either the preparation CSV or confidential code-key CSV exported by the planner. The included public/sample-tasting-data.csv demonstrates the direct-ID format.

## Generate realistic test data

The dependency-free Python generator creates random but plausible analyzer data. By default it writes eight responses for each of the 25 standard formulations:

    python scripts/generate_sample_data.py

Use a seed when you want exactly repeatable output, or change the response rate to simulate unequal sample counts:

    python scripts/generate_sample_data.py --seed 42 --testers 12 --response-rate 0.85 --output my-test-data.csv

To generate blinded data from a preparation CSV exported by the planner:

    python scripts/generate_sample_data.py --mapping lemon-lab-preparation.csv --identifier sample_code --output blind-test-data.csv

Pass `--include-invalid-examples` to append two deliberately bad rows for checking the analyzer's validation report. Existing output files are protected unless `--force` is supplied. Run the script with `--help` for all settings.

The generator's standard-library tests can be run with:

    python -m unittest scripts/test_generate_sample_data.py

## Calculation assumptions

- Recipe percentages are mass fractions and must total approximately 100% (within 0.05 percentage point).
- Lemon and sugar fractions vary linearly about their traditional amounts. Water is the remainder, and every formulation uses the same target total batch mass.
- The default mass estimate ignores volume contributed by dissolved sugar. This is intentionally conservative and is not a physical density model.
- The optional measured-density method multiplies required serving volume by a measured finished-lemonade density.
- Heatmap colors always use the full 1–5 liking scale. Missing observations remain missing.
- Preference vectors use dx = 3 − mean sourness and dy = 3 − mean sweetness. Positive x requests more lemon; positive y requests more sugar.
- Ratings of 1 and 5 are valid scale endpoints and are not automatically removed.

Planner settings and blind codes are stored in localStorage for convenience. Exported CSV and JSON files are the portable record of an experiment.

## Project structure

- src/lib/calculations.ts — formulation, mass, aggregation, and vector calculations
- src/lib/csv.ts — local CSV parsing, validation, and export
- src/components/Planner.tsx — experiment planning workflow
- src/components/Analyzer.tsx — upload, validation, and summary workflow
- src/components/Heatmap.tsx — heatmap, vectors, and cell details
- src/test/ — calculation and CSV tests
- scripts/generate_sample_data.py — plausible random tasting-data generator
