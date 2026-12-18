# Requirements — Long history and more series

## Scope
- In: static history files stitched in front of the fetched data for gold, oil, copper, Dow Jones and the CSI 300 tracker; six new series (natural gas, 2-year Treasury yield, Ethereum, Russell 2000, DAX, Nikkei 225).
- Out: new live sources (the pipeline still fetches only Yahoo and FRED); rescaling history to the live level; history for series not listed here.

## Decisions
Asked by the owner on 2026-12-18; *(spec)* marks choices made in the spec.
- **History, not more sources**: a series may have a static file `history/<id>.csv` (`date,value`, ISO dates). The pipeline keeps the history dates before the first fetched date and puts them in front; fetched data wins wherever both exist. The daily fetch is unchanged, so no new source is called each day.
- **Agreement check** *(spec)*: before stitching, each history date on or after the first fetched date is matched to the latest fetched value at most 7 days earlier; at least 10 matches are needed and their median ratio must be within 2% of 1, or the series fails and nothing is written. Catches a wrong unit or a wrong file. History values are never rescaled.
- **Gold**: month-end prices 1915–1967 (Macrotrends) + daily LBMA gold price 1968–2023 (owner's `data_LBMA_GOLD.rds`) in front of COMEX futures `GC=F` (from 2000). LBMA is daily and agrees with `GC=F` to 0.02% (median), so it covers 1968–2000 rather than the monthly file.
- **Oil**: month-end prices 1946–1985 (Macrotrends) in front of FRED `DCOILWTICO` (from 1986).
- **Copper**: daily prices from 1959 (Macrotrends), USD per pound, in front of `HG=F` (from 2000).
- **Dow Jones**: month-end closes from 1914 (Macrotrends) in front of `^DJI` (from 1992).
- **Macrotrends dates** *(spec)*: the monthly gold and oil files label each month with its 1st, but the value is the month-end price (checked against LBMA and WTI: median ratio 1.0000 at month end, wider spreads at month start or average). History files date them at the month's last day.
- **CSI 300**: the owner preferred the index `000300.SS` over the `2827.HK` tracker for comparison with the Hang Seng. Yahoo serves no history for `000300.SS` (its chart API returns only the latest quote; firstTradeDate 2021-03-11, quantmod fails), so the series stays `2827.HK` and gets the tracker's daily NAV from BOCI-Prudential (2007-07-17 on) as history. NAV and `2827.HK` agree within 0.5% over 623 shared days. The owner keeps the tracker over adding a source for the index (2026-12-18).
- **New series** (owner's list; sources corrected, since `NG=F` is a Yahoo symbol and `DGS2` a FRED id):
  - Natural Gas, Commodities, Yahoo `NG=F`, USD per MMBtu, from 2000.
  - 2-Year Treasury Yield, Interest rates, FRED `DGS2`, rate, from 1976.
  - Ethereum, Crypto, FRED `CBETHUSD` *(spec)*: owner named Yahoo `ETH-USD` (from 2017-11); Coinbase via FRED starts 2016-05 and is Bitcoin's source, so the two crypto series share a source and the longer history.
  - Russell 2000, Markets, Yahoo `^RUT`, from 1987.
  - DAX, Markets, Yahoo `^GDAXI`, from 1987; a total-return index (dividends reinvested).
  - Nikkei 225, Markets, Yahoo `^N225`, from 1965.
- **Registry order** *(spec)*: new rows go at the end of `series.csv`, so existing series keep their colours.
- **Descriptions** *(spec)*: each stitched series says where its history comes from and from when.

## Context
- Mission: full available history for every series; adding a series stays one row (a history file is optional and separate).
- Owner: "I want longer historical data where there is data", while avoiding too many data sources.

## Scenarios

### Requirement: History stitched in front
The pipeline SHALL put a series' history dates before its first fetched date in front of the fetched data.

#### Scenario: history before the fetch
- WHEN history runs 1990–2001 and the fetch starts 2000
- THEN the series has the history to 1999 and the fetch from 2000

#### Scenario: no history file
- WHEN a series has no `history/<id>.csv`
- THEN it is built from the fetch alone, as before

#### Scenario: history disagrees
- WHEN history values on shared dates are twice the fetched ones
- THEN the series fails with its id and the median ratio, and nothing is written

#### Scenario: too little overlap
- WHEN history and fetch share fewer than 10 matched dates
- THEN the series fails, naming the overlap

### Requirement: New series
The registry SHALL hold twenty-eight series, the six new ones at the end.

#### Scenario: picker
- WHEN the page opens
- THEN Natural Gas, 2-Year Treasury Yield, Ethereum, Russell 2000, DAX and Nikkei 225 are in their topics' dropdowns
