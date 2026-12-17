import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  plottedValue, toRows, shiftYears, presetRange, effectiveStart,
  anchorAndIndex, colorFor, assignColors, OBSERVABLE10, formatEndLabel, yDomain, declutter, declutterValues,
  canSelect, formatChange, panelHeights, PANELS, shownKinds, chartSubtitle,
  displayMode, logScale, actualPoints, formatActual, actualSubtitle, actualAxis,
  createLoader, isDaily, isoWeekKey, windowOverTenYears, downsampleWeekly,
  exportRows, toCsv, exportFileName, todayLocal,
  sourceCaption, exportLayout, EXPORT_TEXT, wrapText, parseFontFaces, pickFontFaces,
  checkSeries, fetchSeries, loadAll, failureMessage,
  descriptionNote, sliderBounds, dateToStep, stepToDate, pngFooter, descriptionLines,
  KIND_LABELS, pickerGroups, topicLabel, formatPercentChange, shiftMonths, lagDate, ROC_PERIODS,
  rateOfChange, rocPanels, rocTitle, rocSubtitle, recessionsIn, ROC_LOG_REASON, RECESSION_CAPTION,
} from "../../js/series.js";

test("level is indexed to 100 at the anchor", () => {
  assert.equal(plottedValue("level", 150, 100), 150);
  assert.equal(plottedValue("level", 42, 42), 100);
});

test("rate is the change from the anchor in percentage points", () => {
  assert.equal(plottedValue("rate", 5.5, 4), 1.5);
  assert.equal(plottedValue("rate", 3.2, 3.2), 0);
});

test("unknown kind throws", () => {
  assert.throws(() => plottedValue("ratio", 1, 1), /unknown kind/);
});

test("toRows zips dates and values into rows", () => {
  const rows = toRows({ id: "x", dates: ["2020-01-02", "2020-01-03"], values: [1, 2] });
  assert.deepEqual(rows, [
    { date: new Date(Date.UTC(2020, 0, 2)), value: 1 },
    { date: new Date(Date.UTC(2020, 0, 3)), value: 2 },
  ]);
});

test("toRows throws on a length mismatch", () => {
  assert.throws(() => toRows({ id: "x", dates: ["2020-01-02"], values: [1, 2] }), /x: 1 dates but 2 values/);
});

const registry = [
  { id: "sp500", name: "S&P 500", first_date: "1927-12-30", last_date: "2026-10-30" },
  { id: "djia", name: "Dow Jones", first_date: "1992-01-02", last_date: "2026-10-30" },
  { id: "gdp", name: "Real GDP", first_date: "1947-01-01", last_date: "2026-07-01" },
];

test("shiftYears moves whole years and maps 29 Feb to 28 Feb", () => {
  assert.equal(shiftYears("2026-10-30", -10), "2016-10-30");
  assert.equal(shiftYears("2024-02-29", -1), "2023-02-28");
  assert.equal(shiftYears("2024-02-29", -4), "2020-02-29");
  assert.equal(shiftYears("2000-02-29", -100), "1900-02-28");
});

test("presetRange: To is the registry's data end, From N years earlier", () => {
  assert.deepEqual(presetRange("10Y", registry), { from: "2016-10-30", to: "2026-10-30" });
  assert.deepEqual(presetRange("1Y", registry), { from: "2025-10-30", to: "2026-10-30" });
});

test("presetRange: 1Y from a leap day", () => {
  const leap = [{ first_date: "2000-01-01", last_date: "2024-02-29" }];
  assert.deepEqual(presetRange("1Y", leap), { from: "2023-02-28", to: "2024-02-29" });
});

test("presetRange: Max starts at the earliest first_date", () => {
  assert.deepEqual(presetRange("Max", registry), { from: "1927-12-30", to: "2026-10-30" });
  assert.throws(() => presetRange("3Y", registry), /unknown preset/);
});

test("effectiveStart keeps From when every series starts earlier", () => {
  assert.deepEqual(effectiveStart("2016-10-30", registry), { start: "2016-10-30", mover: null });
});

test("effectiveStart moves to the latest first_date and names that series", () => {
  const { start, mover } = effectiveStart("1980-01-01", registry);
  assert.equal(start, "1992-01-02");
  assert.equal(mover.name, "Dow Jones");
});

test("effectiveStart names the first series in registry order on a tie", () => {
  const tie = [
    { name: "A", first_date: "2000-01-01" },
    { name: "B", first_date: "2000-01-01" },
  ];
  assert.equal(effectiveStart("1990-01-01", tie).mover.name, "A");
});

const daily = {
  kind: "level",
  dates: ["2020-01-02", "2020-01-03", "2020-01-06", "2020-01-07", "2020-01-08"],
  values: [50, 55, 60, 45, 70],
};

test("anchorAndIndex starts levels at 100 on the start date and stops at To", () => {
  const r = anchorAndIndex(daily, "2020-01-02", "2020-01-07");
  assert.equal(r.anchorDate, "2020-01-02");
  assert.equal(r.anchor, 50);
  assert.deepEqual(r.points.map((p) => p.plotted), [100, 110, 120, 90]);
  assert.deepEqual(r.points.map((p) => p.value), [50, 55, 60, 45]);
  assert.equal(r.points.at(-1).date, "2020-01-07");
});

test("anchorAndIndex anchors on the next observation after a weekend", () => {
  const r = anchorAndIndex(daily, "2020-01-04", "2020-01-08");
  assert.equal(r.anchorDate, "2020-01-06");
  assert.equal(r.points[0].plotted, 100);
  assert.equal(r.points[1].plotted, 75);
});

test("anchorAndIndex leaves a series out beyond 180 days or with no data up to To", () => {
  const quarterly = { kind: "level", dates: ["2020-01-01", "2020-06-30", "2020-07-01"], values: [1, 2, 3] };
  assert.equal(anchorAndIndex(quarterly, "2020-01-02", "2021-01-01").anchorDate, "2020-06-30"); // 180 days
  assert.equal(anchorAndIndex(quarterly, "2020-01-01", "2021-01-01").anchorDate, "2020-01-01");
  const gap = { kind: "level", dates: ["2020-01-01", "2020-07-01"], values: [1, 2] };
  assert.equal(anchorAndIndex(gap, "2020-01-02", "2021-01-01"), null); // 181 days
  assert.equal(anchorAndIndex(daily, "2020-01-09", "2020-12-31"), null);
  assert.equal(anchorAndIndex(daily, "2020-01-04", "2020-01-05"), null);
});

test("colorFor uses registry order and wraps after ten", () => {
  assert.equal(colorFor(2), "#ff725c");
  assert.equal(colorFor(0), "#4269d0");
  assert.equal(colorFor(10), "#4269d0");
});

test("formatEndLabel shows the name and one decimal", () => {
  assert.equal(formatEndLabel("S&P 500", 184.26), "S&P 500 (184.3)");
  assert.equal(formatEndLabel("NASDAQ", 100), "NASDAQ (100.0)");
});

test("yDomain covers values and the reference, padded 5%", () => {
  assert.deepEqual(yDomain([120, 150], 100), [97.5, 152.5]);
  assert.deepEqual(yDomain([100], 100), [99, 101]);
});

test("declutter pushes labels at least gap apart, keeping order and bounds", () => {
  const out = declutter([100, 104, 300], { top: 0, bottom: 400, gap: 14 });
  assert.deepEqual(out, [100, 114, 300]);
  const crowded = declutter([395, 398, 10], { top: 0, bottom: 400, gap: 14 });
  assert.deepEqual(crowded, [386, 400, 10]);
  const reversed = declutter([104, 100], { top: 0, bottom: 400, gap: 14 });
  assert.deepEqual(reversed, [114, 100]);
});

test("declutterValues works in data units on a linear scale", () => {
  const [a, b] = declutterValues([150, 149], [100, 200], { top: 0, bottom: 400, gap: 14 });
  assert.equal(a, 150);
  assert.ok(Math.abs((a - b) * 4 - 14) < 1e-9); // 4 px per unit
  assert.ok(b < a);
});

test("canSelect disables unticked boxes once eight are ticked", () => {
  const eight = ["a", "b", "c", "d", "e", "f", "g", "h"];
  assert.equal(canSelect(eight, "i"), false);
  assert.equal(canSelect(eight, "a"), true);
  assert.equal(canSelect(eight.slice(0, 7), "i"), true);
});

test("rate series start at 0 and change in percentage points", () => {
  const rate = { kind: "rate", dates: ["2020-01-01", "2020-02-01"], values: [4.0, 5.5] };
  assert.deepEqual(anchorAndIndex(rate, "2020-01-01", "2020-12-31").points.map((p) => p.plotted), [0, 1.5]);
});

test("rate end labels carry a sign and pp, without -0.0", () => {
  assert.equal(formatEndLabel("Unemployment Rate", 1.24, "rate"), "Unemployment Rate (+1.2 pp)");
  assert.equal(formatEndLabel("Inflation Rate", -0.43, "rate"), "Inflation Rate (-0.4 pp)");
  assert.equal(formatChange(-0.04), "+0.0 pp");
  assert.equal(formatEndLabel("Inflation Rate", -0.04, "rate"), "Inflation Rate (+0.0 pp)");
  assert.equal(formatEndLabel("S&P 500", 184.26, "level"), "S&P 500 (184.3)");
});

test("panelHeights gives levels 60% when both panels show", () => {
  assert.deepEqual(panelHeights(["level", "rate"]), { level: 288, rate: 192 });
  assert.deepEqual(panelHeights(["rate", "level", "level"]), { level: 288, rate: 192 });
  assert.deepEqual(panelHeights(["level"]), { level: 480 });
  assert.deepEqual(panelHeights(["rate"]), { rate: 480 });
});

test("PANELS puts levels on top with their labels and reference lines", () => {
  assert.deepEqual(PANELS.map((p) => [p.kind, p.label, p.reference]), [
    ["level", "Prices & indices: index, start = 100", 100],
    ["rate", "Rates: change, percentage points", 0],
  ]);
});

test("shownKinds keeps panel order and ignores kinds with no shown series", () => {
  assert.deepEqual(shownKinds([{ kind: "rate" }, { kind: "level" }]), ["level", "rate"]);
  assert.deepEqual(shownKinds([{ kind: "rate" }]), ["rate"]);
  assert.deepEqual(shownKinds([]), []);
});

test("chartSubtitle joins the parts that apply", () => {
  assert.equal(chartSubtitle(["level", "rate"], "2016-10-30", null),
    "100 = value on 2016-10-30; rates as change in percentage points");
  assert.equal(chartSubtitle(["level"], "2016-10-30", null), "100 = value on 2016-10-30");
  assert.equal(chartSubtitle(["rate"], "2016-10-30", null), "Rates as change in percentage points");
  assert.equal(chartSubtitle(["level"], "1992-01-02", { name: "Dow Jones" }),
    "100 = value on 1992-01-02. Window starts 1992-01-02, when Dow Jones data begins");
  assert.equal(chartSubtitle([], "1992-01-02", { name: "Dow Jones" }),
    "Window starts 1992-01-02, when Dow Jones data begins");
});

test("displayMode is actual only with Actual chosen and one series", () => {
  assert.equal(displayMode("actual", 1), "actual");
  assert.equal(displayMode("actual", 2), "indexed");
  assert.equal(displayMode("actual", 0), "indexed");
  assert.equal(displayMode("indexed", 1), "indexed");
});

test("displayMode keeps rate of change for any number of series", () => {
  assert.equal(displayMode("roc", 1), "roc");
  assert.equal(displayMode("roc", 5), "roc");
});

test("logScale is never allowed for rate of change", () => {
  assert.deepEqual(logScale("roc", [1, 2]), { allowed: false, reason: ROC_LOG_REASON });
});

test("logScale in indexed mode needs a levels panel with values above zero", () => {
  assert.deepEqual(logScale("indexed", [100, 250]), { allowed: true, reason: null });
  const ratesOnly = logScale("indexed", [], { levelsShown: false });
  assert.equal(ratesOnly.allowed, false);
  assert.match(ratesOnly.reason, /rates are always linear/);
  assert.match(logScale("indexed", [100, 0]).reason, /indexed level above zero/);
});

test("logScale in actual mode needs every window value above zero", () => {
  assert.equal(logScale("actual", [4.2, 0.1]).allowed, true);
  const r = logScale("actual", [2.1, -0.4]);
  assert.equal(r.allowed, false);
  assert.match(r.reason, /every value in the window above zero/);
  assert.equal(logScale("actual", [0]).allowed, false);
});

test("actualPoints clips to From/To inclusive, without anchoring", () => {
  const pts = actualPoints(daily, "2020-01-03", "2020-01-07");
  assert.deepEqual(pts.map((p) => [p.date, p.plotted]), [
    ["2020-01-03", 55], ["2020-01-06", 60], ["2020-01-07", 45],
  ]);
  assert.deepEqual(actualPoints(daily, "2021-01-01", "2021-12-31"), []);
});

test("yDomain on log pads 5% of the log10 span and stays above zero", () => {
  const [lo, hi] = yDomain([10, 1000], null, { type: "log" });
  assert.ok(Math.abs(Math.log10(lo) - 0.9) < 1e-12);
  assert.ok(Math.abs(Math.log10(hi) - 3.1) < 1e-12);
  assert.ok(lo > 0);
});

test("an all-positive rate on linear in actual mode starts the y-axis at zero", () => {
  const axis = actualAxis("rate", "linear");
  assert.deepEqual(axis, { reference: 0, zeroFloor: true });
  const [lo, hi] = yDomain([3.5, 5.0], axis.reference, { zeroFloor: axis.zeroFloor });
  assert.equal(lo, 0);
  assert.equal(hi, 5.25);
  assert.ok(yDomain([-0.4, 5.0], axis.reference, { zeroFloor: true })[0] < -0.4); // negatives keep padding
  assert.deepEqual(actualAxis("level", "linear"), { reference: null, zeroFloor: false });
  assert.deepEqual(actualAxis("rate", "log"), { reference: null, zeroFloor: false });
  const [lo2, hi2] = yDomain([20, 30], null);
  assert.deepEqual([lo2, hi2], [19.5, 30.5]);
});

test("declutterValues on log works in log10 pixel positions", () => {
  const domain = [10, 1000]; // 2 decades over 400 px: 200 px per decade
  const [a, b] = declutterValues([100, 101], domain, { top: 0, bottom: 400, gap: 14, type: "log" });
  const px = (v) => ((3 - Math.log10(v)) / 2) * 400;
  assert.ok(Math.abs(Math.abs(px(a) - px(b)) - 14) < 1e-9);
  assert.ok(Math.abs(b - 101) < 1e-9); // the upper label keeps its place
  assert.ok(a < 100); // the lower one moves down
});

test("formatActual and actualSubtitle", () => {
  assert.equal(formatActual(7580.07), "7580.07");
  assert.equal(formatEndLabel("S&P 500", 7580.07, "actual"), "S&P 500 (7580.07)");
  assert.equal(formatEndLabel("Inflation Rate", 3.717251, "actual"), "Inflation Rate (3.72)");
  assert.equal(formatEndLabel("10-Year Treasury", 4, "actual"), "10-Year Treasury (4.00)");
  assert.equal(actualSubtitle("Index points", "log"), "Index points, log scale");
});

test("createLoader fetches each id once", async () => {
  const calls = [];
  const load = createLoader(async (id) => {
    calls.push(id);
    return { id };
  });
  const [a, b] = await Promise.all([load("sp500"), load("nasdaq")]);
  assert.deepEqual([a.id, b.id], ["sp500", "nasdaq"]);
  assert.equal(await load("sp500"), a);
  assert.deepEqual(calls, ["sp500", "nasdaq"]);
});

test("createLoader retries an id whose fetch failed", async () => {
  let fail = true;
  let calls = 0;
  const load = createLoader(async (id) => {
    calls++;
    if (fail) throw new Error("404");
    return { id };
  });
  await assert.rejects(load("gdp"), /404/);
  fail = false;
  assert.deepEqual(await load("gdp"), { id: "gdp" });
  assert.equal(calls, 2);
});

test("isDaily: trading days yes, month and quarter starts no", () => {
  assert.equal(isDaily(["2020-01-02", "2020-01-03", "2020-01-06", "2020-01-07", "2020-01-08"]), true);
  assert.equal(isDaily(["2020-01-01", "2020-02-01", "2020-03-01", "2020-04-01"]), false);
  assert.equal(isDaily(["2020-01-01", "2020-04-01", "2020-07-01"]), false);
  assert.equal(isDaily(["2020-01-01"]), false);
});

test("isoWeekKey follows ISO 8601 across the year boundary", () => {
  assert.equal(isoWeekKey("2020-12-31"), "2020-W53");
  assert.equal(isoWeekKey("2021-01-03"), "2020-W53");
  assert.equal(isoWeekKey("2021-01-04"), "2021-W01");
  assert.equal(isoWeekKey("2019-12-30"), "2020-W01");
  assert.equal(isoWeekKey("2026-10-30"), "2026-W44");
});

test("windowOverTenYears is strict", () => {
  assert.equal(windowOverTenYears("2016-10-30", "2026-10-30"), false);
  assert.equal(windowOverTenYears("2016-10-29", "2026-10-30"), true);
});

const pt = (date, plotted, value = plotted) => ({ date, value, plotted });

test("downsampleWeekly averages each week at its last date and keeps the ends exact", () => {
  const points = [
    pt("2020-01-06", 100, 50), pt("2020-01-07", 102, 51), pt("2020-01-08", 104, 52),
    pt("2020-01-13", 110, 55), pt("2020-01-14", 112, 56), pt("2020-01-15", 120, 60),
  ];
  assert.deepEqual(downsampleWeekly(points), [
    pt("2020-01-06", 100, 50),
    { date: "2020-01-08", value: 51.5, plotted: 103, weekly: true },
    { date: "2020-01-14", value: 55.5, plotted: 111, weekly: true },
    pt("2020-01-15", 120, 60),
  ]);
});

test("downsampleWeekly keeps a Wednesday anchor as its own point", () => {
  const points = [
    pt("2020-01-08", 100), pt("2020-01-09", 104), pt("2020-01-10", 106),
    pt("2020-01-13", 90), pt("2020-01-14", 95),
  ];
  const out = downsampleWeekly(points);
  assert.deepEqual(out[0], pt("2020-01-08", 100));
  assert.deepEqual(out[1], { date: "2020-01-10", value: 105, plotted: 105, weekly: true });
  assert.deepEqual(out.at(-1), pt("2020-01-14", 95));
  assert.equal(out.length, 4);
});

test("downsampleWeekly leaves two points or fewer alone", () => {
  assert.deepEqual(downsampleWeekly([pt("2020-01-06", 1), pt("2020-01-07", 2)]), [pt("2020-01-06", 1), pt("2020-01-07", 2)]);
});

test("downsampleWeekly rounds averages to 7 significant digits", () => {
  const out = downsampleWeekly([pt("2020-01-06", 1), pt("2020-01-07", 4523.12), pt("2020-01-08", 4523.13),
    pt("2020-01-09", 4523.12), pt("2020-01-15", 2)]);
  assert.equal(out[1].value, 4523.123);
  assert.equal(out[1].plotted, 4523.123);
});

test("exportRows keeps every point, in order, with mode and rounded plotted", () => {
  const sp = { id: "sp500", kind: "level", dates: ["2020-01-02", "2020-01-03", "2020-01-06"], values: [3257.85, 3234.85, 3246.28] };
  const un = { id: "unemployment", kind: "rate", dates: ["2020-01-01", "2020-02-01"], values: [3.6, 3.5] };
  const list = [sp, un].map((s) => ({ series: s, points: anchorAndIndex(s, "2020-01-01", "2020-12-31").points }));
  const rows = exportRows("indexed", list);
  assert.deepEqual(rows.map((r) => `${r.series} ${r.date}`), [
    "sp500 2020-01-02", "sp500 2020-01-03", "sp500 2020-01-06",
    "unemployment 2020-01-01", "unemployment 2020-02-01",
  ]);
  assert.equal(rows[0].plotted, 100);
  assert.equal(rows[0].value, 3257.85);
  assert.equal(rows[3].plotted, 0);
  assert.equal(rows[4].plotted, -0.1); // 3.5 - 3.6 is -0.10000000000000009
  assert.ok(rows.every((r) => r.mode === "indexed"));
});

test("exportRows writes 99.99999999999999 as 100", () => {
  const rows = exportRows("indexed", [{ series: { id: "x" }, points: [{ date: "2020-01-01", value: 1, plotted: 99.99999999999999 }] }]);
  assert.equal(rows[0].plotted, 100);
  assert.equal(toCsv(rows), "series,date,value,plotted,mode\nx,2020-01-01,1,100,indexed\n");
});

test("exportRows in actual mode has plotted equal to value", () => {
  const s = { id: "treasury10yr", dates: ["2020-01-02", "2020-01-03"], values: [1.88, 1.8] };
  const rows = exportRows("actual", [{ series: s, points: actualPoints(s, "2020-01-01", "2020-12-31") }]);
  assert.ok(rows.every((r) => r.mode === "actual" && r.plotted === r.value));
  assert.equal(rows.length, 2);
});

test("exportRows uses full resolution, not weekly averages", () => {
  const dates = [];
  for (let t = Date.UTC(2000, 0, 3); t <= Date.UTC(2020, 11, 31); t += 86400000) {
    const d = new Date(t);
    if (d.getUTCDay() % 6 !== 0) dates.push(d.toISOString().slice(0, 10));
  }
  const s = { id: "sp500", kind: "level", dates, values: dates.map((_, i) => 100 + i) };
  const points = anchorAndIndex(s, "2000-01-01", "2020-12-31").points;
  assert.ok(windowOverTenYears("2000-01-01", "2020-12-31"));
  assert.equal(exportRows("indexed", [{ series: s, points }]).length, dates.length);
});

test("toCsv writes the header and one line per row", () => {
  const csv = toCsv([
    { series: "sp500", date: "2016-10-31", value: 2126.15, plotted: 100, mode: "indexed" },
    { series: "unemployment", date: "2016-10-01", value: 4.9, plotted: 0, mode: "indexed" },
  ]);
  assert.equal(csv, "series,date,value,plotted,mode\nsp500,2016-10-31,2126.15,100,indexed\nunemployment,2016-10-01,4.9,0,indexed\n");
});

test("exportFileName matches the brief's example", () => {
  assert.equal(
    exportFileName(["sp500", "nasdaq"], "indexed", "2016-10-31", "2026-10-30", "2026-10-30"),
    "sp500+nasdaq_indexed_2016-10-31_2026-10-30_2026-10-30.csv"
  );
  assert.equal(exportFileName(["gdp"], "actual", "2000-01-01", "2026-10-30", "2026-11-02", "png"),
    "gdp_actual_2000-01-01_2026-10-30_2026-11-02.png");
});

test("todayLocal uses the local calendar date", () => {
  assert.equal(todayLocal(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});

test("sourceCaption names sources by first appearance", () => {
  assert.equal(sourceCaption(["yahoo", "fred", "yahoo"]), "Source: Yahoo Finance, FRED.");
  assert.equal(sourceCaption(["bls"]), "Source: bls.");
});

test("pngFooter has the date, site and copyright", () => {
  assert.equal(pngFooter("2026-11-02"), "2026-11-02 · mortenlorenzen.github.io/economic-series-explorer · © 2026 Morten Lorenzen");
});

test("descriptionLines gives one line per series", () => {
  assert.deepEqual(descriptionLines([{ name: "S&P 500", description: "Index." }, { name: "GDP", description: "Output." }]),
    ["S&P 500: Index.", "GDP: Output."]);
});

test("exportLayout puts descriptions between the note and the caption, footer last", () => {
  const plain = exportLayout([480]);
  assert.equal(plain.descriptions, null);
  assert.ok(plain.footer > plain.caption && plain.height > plain.footer);
  const full = exportLayout([480], { note: 1, descriptions: 3 });
  assert.ok(full.note < full.descriptions && full.descriptions < full.caption && full.caption < full.footer);
  assert.equal(full.height - plain.height, EXPORT_TEXT.note.line + 3 * EXPORT_TEXT.descriptions.line + 4);
});

test("exportLayout stacks panels at their heights between header and caption", () => {
  const one = exportLayout([480]);
  assert.ok(one.title < one.subtitle && one.subtitle < one.panels[0]);
  assert.equal(one.note, null);
  assert.ok(one.caption > one.panels[0] + 480);
  assert.ok(one.height > one.caption);
  const two = exportLayout([288, 192], { note: 1 });
  assert.equal(two.panels[1], two.panels[0] + 288);
  assert.ok(two.note > two.panels[1] + 192 && two.caption > two.note);
  assert.equal(two.height - one.height, EXPORT_TEXT.note.line);
});

test("exportLayout makes room for wrapped lines", () => {
  const one = exportLayout([480]);
  const wrapped = exportLayout([480], { subtitle: 2, note: 3, caption: 2 });
  assert.equal(wrapped.panels[0] - one.panels[0], EXPORT_TEXT.subtitle.line);
  const noteTop = wrapped.panels[0] + 480;
  assert.ok(wrapped.caption > noteTop + 3 * EXPORT_TEXT.note.line);
  assert.equal(wrapped.height - one.height, EXPORT_TEXT.subtitle.line + 3 * EXPORT_TEXT.note.line + EXPORT_TEXT.caption.line);
});

test("wrapText breaks at words to fit the width", () => {
  const measure = (t) => t.length * 10;
  assert.deepEqual(wrapText("aaa bbb ccc dd", 75, measure), ["aaa bbb", "ccc dd"]);
  assert.deepEqual(wrapText("short", 75, measure), ["short"]);
  assert.deepEqual(wrapText("averyveryverylongword x", 75, measure), ["averyveryverylongword", "x"]);
  assert.deepEqual(wrapText("", 75, measure), [""]);
});

const fontCss = readFileSync(new URL("../fixtures/google_fonts.css", import.meta.url), "utf8");

test("parseFontFaces reads family, style, weight, range and url", () => {
  const faces = parseFontFaces(fontCss);
  assert.equal(faces.length, 6);
  assert.deepEqual(faces[2], {
    family: "Source Sans Pro", style: "normal", weight: "400",
    unicodeRange: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    url: "https://fonts.gstatic.com/s/sourcesanspro/v22/6xK3dSBYKcSV-LCoeQqfX1RYOo3qOK7l.woff2",
  });
  assert.equal(faces[5].url, "other.woff2");
  assert.equal(faces[5].unicodeRange, null);
});

test("pickFontFaces keeps only the latin normal face per weight", () => {
  const picked = pickFontFaces(parseFontFaces(fontCss), "source sans pro", [400, 700, 400]);
  assert.deepEqual(picked.map((f) => f.url.split("/").pop()), [
    "6xK3dSBYKcSV-LCoeQqfX1RYOo3qOK7l.woff2", "6xKydSBYKcSV-LCoeQqfX1RYOo3ig4vwlxdu.woff2",
  ]);
  assert.deepEqual(pickFontFaces(parseFontFaces(fontCss), "Source Sans Pro", [300]), []);
});

test("pickFontFaces accepts a variable-font weight range", () => {
  const faces = parseFontFaces("@font-face{font-family:\"V\";font-weight:300 700;src:url(v.woff2)}");
  assert.equal(pickFontFaces(faces, "V", [400]).length, 1);
});

const okSeries = (id) => ({ id, dates: ["2020-01-01"], values: [1] });

test("loadAll keeps the loaded series in order and names the failed ids", async () => {
  const load = (id) => (id === "djia" ? Promise.reject(new Error("offline")) : Promise.resolve(okSeries(id)));
  const { series, failed } = await loadAll(["sp500", "djia", "nasdaq"], load);
  assert.deepEqual(series.map((s) => s.id), ["sp500", "nasdaq"]);
  assert.deepEqual(failed, ["djia"]);
  assert.deepEqual(await loadAll([], load), { series: [], failed: [] });
});

test("fetchSeries treats an HTTP error as a failure", async () => {
  const fetch404 = async () => ({ ok: false, status: 404, json: async () => ({}) });
  await assert.rejects(fetchSeries("djia", fetch404), /djia: HTTP 404/);
  const fetchOk = async (url) => ({ ok: true, status: 200, json: async () => okSeries(url) });
  assert.equal((await fetchSeries("sp500", fetchOk)).id, "data/sp500.json");
});

test("fetchSeries rejects a malformed body", async () => {
  const bad = async () => ({ ok: true, status: 200, json: async () => ({ dates: ["a", "b", "c"], values: [1, 2] }) });
  await assert.rejects(fetchSeries("x", bad), /x: malformed series file/);
  assert.throws(() => checkSeries("y", null), /malformed/);
  assert.throws(() => checkSeries("y", { dates: [] }), /malformed/);
});

test("a failed load is retried through the loader", async () => {
  let calls = 0;
  const load = createLoader(async (id) => {
    calls++;
    if (calls === 1) throw new Error("offline");
    return okSeries(id);
  });
  assert.deepEqual((await loadAll(["djia"], load)).failed, ["djia"]);
  assert.deepEqual((await loadAll(["djia"], load)).series.map((s) => s.id), ["djia"]);
});

test("failureMessage names the series", () => {
  assert.equal(failureMessage(["Dow Jones", "NASDAQ"]), "Could not load Dow Jones, NASDAQ. Untick and tick again to retry.");
});

const meta = (name) => ({ id: name.toLowerCase(), name, description: `${name} described.` });

test("descriptionNote: no series, no note", () => {
  assert.equal(descriptionNote([]), null);
});

test("descriptionNote: one or two series as plain lines", () => {
  assert.deepEqual(descriptionNote([meta("S&P 500")]), {
    collapsed: false, summary: null, lines: [{ name: "S&P 500", description: "S&P 500 described." }],
  });
  const two = descriptionNote([meta("S&P 500"), meta("NASDAQ")]);
  assert.equal(two.collapsed, false);
  assert.deepEqual(two.lines.map((l) => l.name), ["S&P 500", "NASDAQ"]);
});

test("descriptionNote: more than two collapse with the names in the summary", () => {
  const three = descriptionNote([meta("S&P 500"), meta("NASDAQ"), meta("Unemployment Rate")]);
  assert.equal(three.collapsed, true);
  assert.equal(three.summary, "About the series: S&P 500, NASDAQ, Unemployment Rate");
  assert.equal(three.lines.length, 3);
});

test("slider steps are days from the earliest first_date", () => {
  const reg = [{ first_date: "1948-01-01", last_date: "2026-09-01" }, { first_date: "1927-12-30", last_date: "2026-10-30" }];
  const b = sliderBounds(reg);
  assert.equal(b.min, "1927-12-30");
  assert.equal(b.max, "2026-10-30");
  assert.equal(stepToDate(0, b.min), "1927-12-30");
  assert.equal(stepToDate(2, b.min), "1928-01-01");
  assert.equal(stepToDate(b.steps, b.min), "2026-10-30");
  for (const d of ["1927-12-30", "2000-02-29", "2016-10-30", "2026-10-30"]) {
    assert.equal(stepToDate(dateToStep(d, b.min), b.min), d);
  }
});

test("assignColors keeps registry colours when they are free", () => {
  const index = { sp500: 0, hsi: 4 };
  const colors = assignColors(["sp500", "hsi"], (id) => index[id]);
  assert.equal(colors.get("sp500"), OBSERVABLE10[0]);
  assert.equal(colors.get("hsi"), OBSERVABLE10[4]);
});

test("assignColors gives a clashing series the first unused colour", () => {
  const index = { sp500: 0, eleventh: 10 };
  const colors = assignColors(["sp500", "eleventh"], (id) => index[id]);
  assert.equal(colors.get("sp500"), OBSERVABLE10[0]);
  assert.equal(colors.get("eleventh"), OBSERVABLE10[1]);
});

test("assignColors never repeats a colour among eight series", () => {
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const index = { a: 0, b: 10, c: 1, d: 11, e: 2, f: 12, g: 19, h: 9 };
  assert.equal(new Set(assignColors(ids, (id) => index[id]).values()).size, 8);
});

// --- Picker, rate of change, recessions (specs/2026-12-17-picker-roc-recessions) ---

const pickerRegistry = [
  { id: "sp500", kind: "level", category: "Markets" },
  { id: "dxy", kind: "level", category: "Currency" },
  { id: "nasdaq", kind: "level", category: "Markets" },
  { id: "housing", kind: "level", category: "Prices" },
  { id: "inflation", kind: "rate", category: "Prices" },
  { id: "unemployment", kind: "rate", category: "Labour" },
];

test("pickerGroups gives one row per kind, topics by first appearance", () => {
  const groups = pickerGroups(pickerRegistry);
  assert.deepEqual(groups.map((g) => g.label), [KIND_LABELS.level, KIND_LABELS.rate]);
  assert.deepEqual(groups.map((g) => g.label), ["Prices & indices", "Rates"]);
  assert.deepEqual(groups[0].topics.map((t) => [t.category, t.series.map((s) => s.id)]), [
    ["Markets", ["sp500", "nasdaq"]], ["Currency", ["dxy"]], ["Prices", ["housing"]],
  ]);
  // Prices shows in both rows, each with its own kind only.
  assert.deepEqual(groups[1].topics.map((t) => [t.category, t.series.map((s) => s.id)]), [
    ["Prices", ["inflation"]], ["Labour", ["unemployment"]],
  ]);
});

test("pickerGroups drops a kind with no series", () => {
  assert.deepEqual(pickerGroups(pickerRegistry.slice(0, 2)).map((g) => g.kind), ["level"]);
});

test("the real registry gives the picker rows in the spec", () => {
  const registry = JSON.parse(readFileSync(new URL("../../data/series.json", import.meta.url)));
  const rows = pickerGroups(registry).map((g) => [g.label, g.topics.map((t) => t.category)]);
  assert.deepEqual(rows, [
    ["Prices & indices", ["Markets", "Currency", "Commodities", "Crypto", "Output", "Prices"]],
    ["Rates", ["Prices", "Labour", "Interest rates", "Fiscal"]],
  ]);
});

test("topicLabel counts the selected series in the topic", () => {
  assert.equal(topicLabel("Markets", ["sp500", "nasdaq"], []), "Markets");
  assert.equal(topicLabel("Markets", ["sp500", "nasdaq"], ["sp500", "nasdaq", "dxy"]), "Markets (2)");
});

test("formatPercentChange carries a sign and %, without -0.0", () => {
  assert.equal(formatPercentChange(12.34), "+12.3%");
  assert.equal(formatPercentChange(-3.06), "-3.1%");
  assert.equal(formatPercentChange(-0.04), "+0.0%");
  assert.equal(formatEndLabel("S&P 500", 12.34, "roc"), "S&P 500 (+12.3%)");
});

test("shiftMonths clamps the day to the target month", () => {
  assert.equal(shiftMonths("2024-03-31", -1), "2024-02-29");
  assert.equal(shiftMonths("2023-03-31", -1), "2023-02-28");
  assert.equal(shiftMonths("2026-01-15", -1), "2025-12-15");
  assert.equal(shiftMonths("2026-12-16", -12), "2025-12-16");
  assert.equal(shiftMonths("2024-02-29", -12), "2023-02-28");
});

test("lagDate moves back 12 months, 1 month or 7 days", () => {
  assert.deepEqual(Object.keys(ROC_PERIODS), ["12M", "1M", "1W"]);
  assert.equal(lagDate("2026-12-16", "12M"), "2025-12-16");
  assert.equal(lagDate("2026-12-16", "1M"), "2026-11-16");
  assert.equal(lagDate("2026-01-03", "1W"), "2025-12-27");
  assert.throws(() => lagDate("2026-01-03", "2Y"), /unknown period/);
});

test("rateOfChange on daily data: percent against the last day on or before the lag date", () => {
  // 2025-01-04/05 is a weekend: 2026-01-05's lag date is a Sunday, so it
  // uses Friday 2025-01-03.
  const series = {
    kind: "level",
    dates: ["2025-01-02", "2025-01-03", "2025-01-06", "2026-01-02", "2026-01-05", "2026-01-06"],
    values: [100, 80, 50, 110, 100, 100],
  };
  const points = rateOfChange(series, "2026-01-01", "2026-12-31", "12M");
  assert.deepEqual(points.map((p) => p.date), ["2026-01-02", "2026-01-05", "2026-01-06"]);
  assert.ok(Math.abs(points[0].plotted - 10) < 1e-9);
  assert.ok(Math.abs(points[1].plotted - 25) < 1e-9);
  assert.ok(Math.abs(points[2].plotted - 100) < 1e-9);
  assert.equal(points[1].value, 100);
});

test("rateOfChange on monthly rates is the change in percentage points", () => {
  const dates = [];
  const values = [];
  for (let m = 0; m < 24; m++) {
    dates.push(shiftMonths("2024-01-01", m));
    values.push(4 + m * 0.1);
  }
  const points = rateOfChange({ kind: "rate", dates, values }, "2024-01-01", "2025-12-31", "12M");
  assert.equal(points.length, 12);
  assert.equal(points[0].date, "2025-01-01");
  for (const p of points) assert.ok(Math.abs(p.plotted - 1.2) < 1e-9);
});

test("rateOfChange skips a lag more than seven days from an observation", () => {
  // Monthly data has no observation within a week of a 1-week lag.
  const monthly = { kind: "rate", dates: ["2026-01-01", "2026-02-01", "2026-03-01"], values: [4, 5, 6] };
  assert.deepEqual(rateOfChange(monthly, "2026-01-01", "2026-12-31", "1W"), []);
  assert.equal(rateOfChange(monthly, "2026-01-01", "2026-12-31", "1M").length, 2);
  // Before the series starts there is nothing to compare with.
  const daily = { kind: "level", dates: ["2026-01-05", "2026-01-12"], values: [100, 105] };
  const points = rateOfChange(daily, "2026-01-01", "2026-12-31", "1W");
  assert.deepEqual(points.map((p) => p.date), ["2026-01-12"]);
  assert.ok(Math.abs(points[0].plotted - 5) < 1e-9);
});

test("rocPanels, rocTitle and rocSubtitle name the period", () => {
  assert.deepEqual(rocPanels("12M").map((p) => [p.kind, p.label, p.reference]), [
    ["level", "Prices & indices: % change over 12 months", 0],
    ["rate", "Rates: change over 12 months, pp", 0],
  ]);
  assert.equal(rocTitle("1W"), "Rate of change over 1 week");
  assert.equal(rocSubtitle(["level", "rate"], "12M"),
    "Percent change against the value 12 months earlier; rates as change in percentage points over 12 months");
  assert.equal(rocSubtitle(["rate"], "1M"), "Rates as change in percentage points over 1 month");
});

test("recessionsIn keeps overlapping periods, clipped to the window", () => {
  const periods = [
    { start: "2001-04-01", end: "2001-12-01" },
    { start: "2008-01-01", end: "2009-07-01" },
    { start: "2020-03-01", end: "2020-05-01" },
  ];
  assert.deepEqual(recessionsIn(periods, "2009-01-01", "2020-04-15"), [
    { start: "2009-01-01", end: "2009-07-01" },
    { start: "2020-03-01", end: "2020-04-15" },
  ]);
  // A period ending on From is over before the window starts.
  assert.deepEqual(recessionsIn(periods, "2001-12-01", "2007-12-31"), []);
});

test("sourceCaption adds the shading source when recessions are drawn", () => {
  assert.equal(sourceCaption(["yahoo"]), "Source: Yahoo Finance.");
  assert.equal(sourceCaption(["yahoo"], { recessions: true }), `Source: Yahoo Finance. ${RECESSION_CAPTION}`);
  assert.equal(RECESSION_CAPTION, "Shaded: US recessions (NBER, via FRED).");
});
