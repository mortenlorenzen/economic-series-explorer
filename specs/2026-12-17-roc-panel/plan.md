# Plan — Rate-of-change panel

Roadmap: after the roadmap · Branch: `roc-panel`

## Approach
`js/series.js` drops the `roc` display mode and its panel titles and gains `rocPanelLabel()`, `rocNote()` and `ROC_PANEL_HEIGHT`; `rateOfChange()` stays. `index.qmd` gets a "Rate of change" checkbox with the Period radio, computes the panel for the level series the main chart draws, and appends it under both charts; exports pick it up.

## Task groups
1. JS logic and node tests.
2. Page: checkbox, period state, panel under Indexed and Actual values, one combined note, CSV rows.
3. Docs: BRIEF-AS-BUILT, mission, tech-stack, about, README, roadmap, CHANGELOG, retro.
4. Check: `./run-tests.sh`; browser at desktop with PNG and CSV.

## Open questions
- None.
