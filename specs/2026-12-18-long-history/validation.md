# Validation — Long history and more series

## Automated
- [x] `./run-tests.sh` passes; stitching, no-history, disagreement and short-overlap scenarios have tests
- [x] Lint/typecheck: none

## Manual
- [x] `Rscript get_data.R` succeeds; gold from 1915, oil from 1946, copper from 1959, Dow from 1914, CSI 300 tracker from 2007
- [x] Six new series load in the site (data files fetched from the rendered site; Natural Gas checked in its dropdown)
- [x] Max range draws gold's whole history from 1915 with no jump at the join; join steps checked in the data for all five (gold 0.0%, copper +0.5%, Dow +0.1%, CSI 300 +0.2%, oil −2.8%, a real move in Jan 1986)

## Done when
All boxes ticked, roadmap line ticked, CHANGELOG updated.
