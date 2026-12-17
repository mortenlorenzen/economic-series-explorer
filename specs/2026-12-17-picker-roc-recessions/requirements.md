# Requirements — Picker, rate of change, recessions

## Scope
- In: the owner's list of 2026-12-17:
  1. Name the two kinds of series and organise the picker and panels by them.
  2. A compact picker: one dropdown per topic.
  3. Rate of change as a third display.
  4. Start with S&P 500 only, as actual values, linear.
  5. Two FX series from FRED.
  6. Daily copper.
  7. Optional US recession shading.
- Out: shareable URLs, moving averages, other transforms, resampling, recessions outside the US.

## Decisions
All answered by the owner on 2026-12-17 unless marked *(spec)*.
- **Names**: `level` series are shown as **Prices & indices**, `rate` series as **Rates**. The registry keeps `level`/`rate`.
- **Picker** (replaces the always-visible checkboxes from the tweaks):
  - Two rows, one per kind: "Prices & indices" and "Rates". Each row has one dropdown button per topic (`category`), in order of first appearance in the registry within that kind. A topic that has series of both kinds (Prices) shows in both rows, each with only its own kind.
  - A button reads `<topic>` or `<topic> (<n selected>)` and opens a checkbox list. Only one list is open at a time; a click outside or Escape closes it.
  - The selected series show as chips with their line colour and a × that removes them, followed by Deselect All.
  - Max 8 selected and registry order for the drawing stay as they are.
- **Topic rename** *(spec)*: the topic "Rates" becomes "Interest rates", so the Rates row doesn't read "Rates: Rates".
- **Defaults**: S&P 500 only, Display = Actual values, Y-axis = Linear, Date range = 10Y.
- **Display**: Indexed / Actual values / Rate of change. Actual values needs exactly one series and is the only option that greys out; with more than one series selected, Actual values falls back to Indexed (as before). Indexed and Rate of change take 1–8 series.
- **Rate of change** (replaced the same day by `specs/2026-12-17-roc-panel/`: a panel under the chart, Prices & indices only):
  - Prices & indices: percent change against the value one period earlier, `100 × (x_t / x_lag − 1)` (discrete, like `TTR::ROC(type = "discrete")`).
  - Rates: change in percentage points over the period, `x_t − x_lag`, in their own panel below, as in Indexed.
  - The lag is by date, not by a count of observations, so 250 or 365 points a year, monthly and quarterly data all work: `x_lag` is the last observation on or before the date one period back *(spec)*. When that observation is more than 7 days before the lag date, the point is skipped *(spec)*, so a monthly series has no 1-week change.
  - Period: 12M (default), 1M, 1W, as a radio group "Period" that is greyed out outside Rate of change *(spec: the three buttons)*. 12M and 1M move by calendar months (31 March − 1 month = 28/29 February).
  - The chart runs from the window's From date; no anchor, no effective start. A series with no rate-of-change point in the window is left out with a note.
  - Y-axis always linear (log greys out with the reason "Rate of change is always linear"); 0 reference line in both panels.
  - End labels: `S&P 500 (+12.3%)`, rates `Unemployment Rate (+0.4 pp)`; tooltip "Change" in the same format, plus the stored value.
  - Over ten years, daily series are drawn as weekly averages of the computed changes; CSV export has every point at full resolution, with `mode` = `roc_12M` / `roc_1M` / `roc_1W`.
- **FX series** (owner's table): topic **Currency**, Prices & indices, FRED, daily, `max_stale_days` 14:
  - `usd_eur` — "$ / €" — `DEXUSEU` — "U.S. dollars to one euro".
  - `cny_usd` — "Chinese Yuan / $" — `DEXCHUS` — "Chinese yuan to one U.S. dollar".
  - The US Dollar Index moves from Markets to Currency.
- **Copper**: replaced by COMEX copper futures, Yahoo `HG=F`, daily from 2000-08-30, "USD per pound", `max_stale_days` 7. The monthly IMF series (`PCOPPUSDM`, 1990–2000 history) goes. The id stays `copper`.
- **Registry order and colours** *(spec)*: Currency follows Markets. Colours are by registry order, so some series get a new colour once.
- **Recession shading**:
  - US recessions from FRED `USREC` (NBER-based, monthly from 1854), as light grey bands behind every panel in every display.
  - A checkbox "US recessions" in the control bar, off by default.
  - A band runs from the first day of the first recession month to the first day of the month after the last one *(spec)*. An ongoing recession runs to the end of the data.
  - When on, the PNG caption adds "Shaded: US recessions (NBER, via FRED)."
  - Pipeline: `get_data.R` writes `data/recessions.json` (`{source, symbol, last_date, periods: [{start, end}]}`). `USREC` is not a series in `series.csv` (it is not pickable), so `get_data.R` names this one symbol itself *(spec; recorded in tech-stack)*. Same retry, staleness (100 days) and fail-loudly rules; a failure writes nothing.

## Context
- Owner's request after the R code style follow-up. Mission listed recession shading under "for later"; it moves into scope.
- Specs touched: tweaks (checkbox picker, defaults), Phase 5–7 (display modes), more-series (copper, categories).

## Scenarios

### Requirement: Picker grouped by kind and topic
#### Scenario: two rows
- WHEN the page opens
- THEN the picker shows "Prices & indices" with Markets, Currency, Commodities, Crypto, Output, Prices, and "Rates" with Prices, Labour, Interest rates, Fiscal
#### Scenario: count on the button
- WHEN S&P 500 and NASDAQ are selected
- THEN the Markets button reads "Markets (2)" and two chips show, in their line colours
#### Scenario: chip removes
- WHEN the × on the NASDAQ chip is clicked
- THEN NASDAQ is no longer selected and its box in the Markets list is unticked
#### Scenario: max 8
- WHEN eight series are selected
- THEN every unticked box in every list is disabled

### Requirement: Defaults
#### Scenario: first load
- WHEN the page opens
- THEN only S&P 500 is selected, Display is Actual values, Y-axis is Linear, Date range is 10Y

### Requirement: Rate of change
#### Scenario: daily series, 12 months
- WHEN S&P 500 is shown as Rate of change, 12M
- THEN the point on a date is 100 × (value / value on the last trading day on or before the same date a year earlier − 1)
#### Scenario: monthly series
- WHEN Unemployment Rate is shown as Rate of change, 12M
- THEN each point is the change in percentage points from the same month a year earlier
#### Scenario: no weekly change for monthly data
- WHEN Unemployment Rate and S&P 500 are shown as Rate of change, 1W
- THEN S&P 500 is drawn and Unemployment Rate is named in the left-out note
#### Scenario: log greyed out
- WHEN Display is Rate of change
- THEN the Y-axis scale is Linear and greyed out
#### Scenario: period greyed out
- WHEN Display is Indexed or Actual values
- THEN the Period radio group is greyed out

### Requirement: New and changed series
#### Scenario: FX
- WHEN the pipeline runs
- THEN `data/usd_eur.json` and `data/cny_usd.json` exist with daily FRED data, in topic Currency with the US Dollar Index
#### Scenario: copper
- WHEN the pipeline runs
- THEN `data/copper.json` holds daily HG=F closes from 2000, unit "USD per pound"

### Requirement: Recession shading
#### Scenario: off by default
- WHEN the page opens
- THEN no bands are drawn and the checkbox is unticked
#### Scenario: on
- WHEN the checkbox is ticked with the window 2000–2026
- THEN bands cover 2001-04-01 to 2001-12-01, 2008-01-01 to 2009-07-01 and 2020-03-01 to 2020-05-01, in every panel
#### Scenario: periods from USREC
- WHEN USREC is 0, 1, 1, 0, 1 for five months
- THEN the periods are month 2 to month 4, and month 5 to the month after it
#### Scenario: PNG
- WHEN the PNG is exported with shading on
- THEN the bands are in the image and the caption names the source
