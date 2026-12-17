# Validation — Rate-of-change panel

## Automated
- [x] `./run-tests.sh` passes; `rocPanelLabel`, `rocNote` and `displayMode` without `roc` have tests
- [x] Lint/typecheck: none

## Manual
- [x] Actual values + Rate of change: panel under the chart, date ticks only at the bottom
- [x] Indexed with S&P 500, NASDAQ, Unemployment Rate: panel with the two indices, note names Unemployment Rate
- [x] Period greyed out while unticked
- [x] PNG has the panel; CSV has `roc_12M` rows for the indices only

## Done when
All boxes ticked, roadmap line ticked, CHANGELOG updated.
