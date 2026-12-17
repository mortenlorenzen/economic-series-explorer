# Validation — Picker, rate of change, recessions

## Automated
- [x] `./run-tests.sh` passes; each scenario with pure logic has a test (picker groups, topic label, rate of change daily/monthly/1W skip, month shifting, log greyed out, recession periods and window clipping, caption)
- [x] Lint/typecheck: none

## Manual
- [x] `Rscript get_data.R` writes 22 series files plus `data/recessions.json`, and nothing fails
- [x] First load: S&P 500 only, Actual values, Linear, 10Y
- [x] Picker: two rows, topic counts, chips in line colours, × removes, max 8, one list open at a time, Escape and outside click close it
- [x] Rate of change with S&P 500 + Unemployment Rate at 12M, 1M and 1W; left-out note at 1W; Period greyed out in the other displays
- [x] Recession bands on and off, in Indexed, Actual and Rate of change, and in the PNG
- [x] CSV in Rate of change mode has `mode` = `roc_12M`
- [x] Looks right at phone width (375 px)

## Done when
All boxes ticked, roadmap line ticked, CHANGELOG updated.
