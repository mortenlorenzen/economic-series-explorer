# Plan — Long history and more series

Roadmap: after the roadmap · Branch: `roc-panel` (owner: no small PRs; one branch for the batch)

## Approach
`get_data.R` gains `read_history()` and `stitch_history()`, called in `build_series()` between cleaning and the transform; `run_pipeline()` takes a `history` function so tests can pass fixtures. Prepared files live in `history/`, made once by `history/prepare_history.R` from the downloaded originals, with a README on provenance. `series.csv` gets six rows and new descriptions; then `Rscript get_data.R` refreshes `data/`.

## Task groups
1. Pipeline: `read_history()`, `stitch_history()`, wiring; testthat on fixtures.
2. History files: prepare script, five CSVs, README.
3. Registry: six new rows, descriptions for stitched series; refresh data.
4. Docs: BRIEF-AS-BUILT, mission, tech-stack, about, README, roadmap, CHANGELOG, retro, questions.
5. Check: `./run-tests.sh`; site render with Max range on gold, oil, Dow.

## Open questions
- None. (CSI 300: the owner keeps the `2827.HK` tracker; see `specs/questions.md`.)
