# Plan — Picker, rate of change, recessions

Roadmap: after the roadmap · Branch: `picker-roc-recessions`

## Approach
One branch for the owner's seven items (owner's choice: one PR). The pipeline gains two FRED FX rows, daily copper from Yahoo, and a `data/recessions.json` written from FRED `USREC`. The pure logic — picker groups, rate of change, recession periods in a window, captions — goes into `js/series.js` with tests; `index.qmd` gets the dropdown picker with chips, a third Display option, a Period control, the recessions checkbox and the new defaults.

## Task groups
1. Data — `series.csv`: Currency topic (DXY, `usd_eur`, `cny_usd`), copper on `HG=F`, topic "Interest rates". `get_data.R`: `recession_periods()`, `build_recessions()`, written by `run_pipeline()` with the series. testthat for both. Run the pipeline.
2. JS logic — `KIND_LABELS`, `pickerGroups()`, `topicLabel()`, `shiftMonths()`, `lagDate()`, `rateOfChange()`, `formatRoc()`, `rocPanels`, `displayMode()` with `roc`, `logScale()` for `roc`, `recessionsIn()`, `sourceCaption()` with shading; node tests.
3. Page — dropdown picker and chips, defaults, Display with three options (only Actual greys out), Period radio, ROC chart through `drawPanel`, recession bands in `drawPanel`, PNG caption, CSV mode.
4. Docs — BRIEF-AS-BUILT, mission, tech-stack decisions, about page, roadmap, CHANGELOG, retro.
5. Check — `./run-tests.sh`, `quarto preview` in the browser at desktop and phone width, PNG and CSV once each.

## Open questions
- None; the owner answered all on 2026-12-17.
