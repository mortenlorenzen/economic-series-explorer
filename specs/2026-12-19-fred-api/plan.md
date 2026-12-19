# Plan — FRED API

Roadmap: after the roadmap · Branch: `roc-panel` (owner: no small PRs; one branch for the batch)

## Approach
FRED's public CSV download (`fredgraph.csv`) started answering every automated request with `403 Access Denied` on 2026-12-19, so the daily run failed and wrote nothing. `fetch_fred()` moves to the official API (`api.stlouisfed.org/fred/series/observations`, JSON) with the owner's key from the environment variable `FRED_API_KEY`: a repository secret in CI, `~/.Renviron` locally. `parse_fred_json()` replaces `parse_fred_csv()`; the rest of the pipeline is unchanged.

## Task groups
1. Pipeline: `fred_api_key()`, `fetch_fred()` on the API, `parse_fred_json()`, FRED's own error message on a failed request.
2. Workflow: `update-data.yml` passes the secret to `Rscript get_data.R`.
3. Tests: FRED fixtures as API JSON; parser, truncation and missing-key scenarios.
4. Docs: tech-stack, BRIEF-AS-BUILT, roadmap, CHANGELOG, retro.
5. Check: `./run-tests.sh`; `Rscript get_data.R` with the key.

## Open questions
- None. (The owner chose the API key over the CSV download on 2026-12-19, reversing the 2026-11-02 choice.)
