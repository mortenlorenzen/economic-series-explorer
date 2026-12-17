# Requirements — Rate-of-change panel

## Scope
- In: rate of change as an optional panel under the chart instead of a Display option; rate series left out of it.
- Out: everything else from `specs/2026-12-17-picker-roc-recessions/`, which stays as built.

## Decisions
Answered by the owner on 2026-12-17, after seeing the first version.
- **Panel, not a display** (replaces the third Display option): Display is Indexed / Actual values again. A checkbox "Rate of change" adds a panel under the chart in both; Period (12M / 1M / 1W) is enabled only while it is ticked and keeps its choice while greyed out. Off by default, so the page still opens on S&P 500 alone.
- **Prices & indices only**: a percent change of a rate means nothing, so rate series are left out of the panel and named in the note under the chart ("Rate of change leaves out rate series: …"). The percentage-point change of the first version goes.
- **Same x-domain as the chart above** *(spec)*: Indexed from the effective start, Actual values from From, to To. The lag still looks back before the window. The date axis moves to the bottom panel.
- **Panel** *(spec)*: 200 px high, label "Rate of change: % over 12 months", 0 line, always linear, end labels "S&P 500 (+12.3%)", tooltip "Change".
- **Notes** *(spec)*: one note under the chart; left-out sentences joined.
- **Export** *(spec)*: the PNG has the panel; the CSV adds its rows with `mode` = `roc_<period>`; the file name keeps the main mode.

## Context
- The owner wanted to read the rate of change together with the series; the first version replaced the chart with it.

## Scenarios

### Requirement: Panel under the chart
#### Scenario: actual values
- WHEN S&P 500 is shown as actual values and Rate of change is ticked
- THEN a panel "Rate of change: % over 12 months" shows under the chart, and only it has date ticks
#### Scenario: indexed with a rate series
- WHEN S&P 500, NASDAQ and Unemployment Rate are shown indexed with Rate of change ticked
- THEN the panel shows S&P 500 and NASDAQ, and the note reads "Rate of change leaves out rate series: Unemployment Rate."
#### Scenario: off
- WHEN Rate of change is unticked
- THEN no panel is drawn and Period is greyed out
#### Scenario: CSV
- WHEN the CSV is exported with the panel on at 12M
- THEN it holds the chart's rows and `roc_12M` rows for the Prices & indices series
