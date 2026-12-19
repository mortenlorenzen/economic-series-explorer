# Validation — FRED API

## Automated
- [x] `./run-tests.sh` passes; each scenario except the failed request (needs the network) has a test
- [x] Lint/typecheck: none

## Manual
- [x] API with the owner's key returns `DGS10` (16,948 observations) and FRED's message for an unknown id
- [x] `Rscript get_data.R` with the key: all 28 series and 35 recession periods; FRED files with no new data come out unchanged
- [ ] Next `update-data.yml` run on `main` succeeds with the `FRED_API_KEY` secret (after the merge)

## Done when
All boxes ticked, roadmap line ticked, CHANGELOG updated.
