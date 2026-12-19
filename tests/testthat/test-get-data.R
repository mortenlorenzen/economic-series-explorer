test_that("read_registry reads the ten columns", {
  reg <- read_registry(fixture("registry.csv"))
  expect_equal(names(reg), registry_columns)
  expect_equal(nrow(reg), 1)
  expect_type(reg$max_stale_days, "double")
  expect_equal(reg$description, "Test description, with a comma.")
})

test_that("read_registry stops on missing or extra columns", {
  path <- withr::local_tempfile(fileext = ".csv")
  writeLines(c("id,name", "sp500,S&P 500"), path)
  expect_error(read_registry(path), "must have columns")
  writeLines(c(paste(c(registry_columns, "extra"), collapse = ","),
               "a,b,c,yahoo,d,level,none,u,7,desc,x"), path)
  expect_error(read_registry(path), "must have columns")
})

test_that("the real series.csv is a valid registry", {
  reg <- read_registry(test_path("..", "..", "series.csv"))
  expect_equal(reg$id, c(
    "sp500", "djia", "nasdaq", "hsi", "csi300", "msci_acwi", "dxy",
    "usd_eur", "cny_usd", "gold", "oil", "copper", "bitcoin", "gdp", "housing", "inflation", "cpi_dk",
    "unemployment", "labor_participation", "fedfunds", "treasury10yr", "debt_gdp",
    "natgas", "treasury2yr", "ethereum", "russell2000", "dax", "nikkei"
  ))
})

test_that("every history file belongs to a series and reads as date,value", {
  reg <- read_registry(test_path("..", "..", "series.csv"))
  dir <- test_path("..", "..", "history")
  ids <- tools::file_path_sans_ext(list.files(dir, pattern = "\\.csv$"))
  expect_setequal(ids, c("gold", "oil", "copper", "djia", "csi300"))
  expect_true(all(ids %in% reg$id))
  purrr::walk(ids, \(id) {
    h <- read_history(id, dir)
    expect_false(anyNA(h$date), label = id)
    expect_false(anyNA(h$value), label = id)
    expect_false(is.unsorted(h$date), label = id)
  })
})

test_that("validate_registry reports every problem with its row", {
  err <- tryCatch(read_registry(fixture("registry_invalid.csv")), error = conditionMessage)
  expected <- c(
    "row 2 (good): duplicate id",
    "row 3 (Bad Id): id must be lowercase",
    "row 4 (src): unknown source 'bloomberg'",
    "row 5 (knd): unknown kind 'ratio'",
    "row 6 (trf): unknown transform 'cube'",
    "row 7 (stl): max_stale_days must be a number above 0",
    "row 8 (zer): max_stale_days must be a number above 0",
    "row 9 (nam): name is empty"
  )
  for (e in expected) expect_match(err, e, fixed = TRUE)
  expect_false(grepl("row 1 ", err, fixed = TRUE))
})

test_that("clean_series drops NA and duplicate dates and sorts", {
  df <- clean_series(read_raw_fixture("sp500_raw.csv"), "sp500")
  expect_equal(format(df$date), c("1927-12-30", "1928-01-03", "1928-01-04", "1928-01-06"))
  expect_equal(df$value, c(17.66, 17.76, 17.72, 17.66))
})

test_that("clean_series stops when nothing is left", {
  df <- data.frame(date = as.Date(c("2020-01-01", "2020-01-02")), value = NA_real_)
  expect_error(clean_series(df, "empty"), "empty: no observations")
})

test_that("unsupported source and transform stop with the series id", {
  row <- read_registry(fixture("registry.csv"))[1, ]
  row$source <- "bloomberg"
  expect_error(fetch_series(row), "sp500: unsupported source 'bloomberg'")
  row <- read_registry(fixture("registry.csv"))[1, ]
  row$transform <- "cube"
  expect_error(apply_transform(data.frame(), row), "sp500: unknown transform 'cube'")
})

test_that("write_data writes the per-series file and the index", {
  row <- read_registry(fixture("registry.csv"))[1, ]
  df <- clean_series(read_raw_fixture("sp500_raw.csv"), "sp500")
  dir <- withr::local_tempdir()
  write_data(list(series_json(row, df)), dir)

  s <- jsonlite::read_json(file.path(dir, "sp500.json"), simplifyVector = TRUE)
  expect_equal(names(s), c(
    "id", "name", "category", "source", "symbol", "kind", "unit",
    "description", "first_date", "last_date", "n", "dates", "values"
  ))
  expect_equal(s$first_date, "1927-12-30")
  expect_equal(s$last_date, "1928-01-06")
  expect_equal(s$n, 4)
  expect_length(s$dates, 4)
  expect_equal(s$values, c(17.66, 17.76, 17.72, 17.66))

  idx <- jsonlite::read_json(file.path(dir, "series.json"))
  expect_length(idx, 1)
  expect_equal(idx[[1]]$id, "sp500")
  expect_equal(idx[[1]]$n, 4)
  expect_false(any(c("dates", "values") %in% names(idx[[1]])))
})

test_that("values are written with 7 significant digits", {
  path <- withr::local_tempfile(fileext = ".json")
  write_json_file(list(values = c(7744.0601, 17.66, 0.123456789)), path)
  expect_equal(readLines(path), '{"values":[7744.06,17.66,0.1234568]}')
})

test_that("a single observation is still written as arrays", {
  row <- read_registry(fixture("registry.csv"))[1, ]
  df <- data.frame(date = as.Date("2020-01-02"), value = 1.5)
  dir <- withr::local_tempdir()
  write_data(list(series_json(row, df)), dir)
  json <- readLines(file.path(dir, "sp500.json"))
  expect_match(json, '"dates":["2020-01-02"]', fixed = TRUE)
  expect_match(json, '"values":[1.5]', fixed = TRUE)
})

fred_fixture <- function(name) {
  paste(readLines(fixture(name)), collapse = "\n")
}

test_that("parse_fred_json reads dates and values, \".\" as NA", {
  df <- parse_fred_json(fred_fixture("fred_dgs10.json"), "DGS10")
  expect_s3_class(df$date, "Date")
  expect_equal(format(df$date), c("1962-01-04", "1962-01-02", "1962-02-12", "1962-01-03"))
  expect_equal(df$value, c(3.99, 4.06, NA, 4.03))
  expect_equal(nrow(clean_series(df, "treasury10yr")), 3)
})

test_that("parse_fred_json stops on a response without observations", {
  expect_error(parse_fred_json('{"error_code":400}', "DGS10"),
               "FRED response for DGS10 has no observations")
})

test_that("parse_fred_json stops on a truncated response", {
  text <- '{"count":3,"observations":[{"date":"2020-01-01","value":"1"}]}'
  expect_error(parse_fred_json(text, "DGS10"),
               "FRED response for DGS10 has 1 of 3 observations")
})

test_that("parse_fred_json returns no rows for an empty response", {
  df <- parse_fred_json('{"count":0,"observations":[]}', "DGS10")
  expect_equal(nrow(df), 0)
})

test_that("fred_api_key stops when FRED_API_KEY is not set", {
  withr::local_envvar(FRED_API_KEY = "")
  expect_error(fred_api_key(), "FRED_API_KEY is not set")
})

test_that("with_retry succeeds after transient failures", {
  calls <- 0
  f <- function() {
    calls <<- calls + 1
    if (calls < 3) stop("timeout")
    "ok"
  }
  expect_equal(with_retry(f, "x", wait = 0), "ok")
  expect_equal(calls, 3)
})

test_that("with_retry gives up after three tries with the id and last error", {
  calls <- 0
  f <- function() {
    calls <<- calls + 1
    stop("HTTP 503")
  }
  expect_error(with_retry(f, "gdp", wait = 0), "gdp: fetch failed after 3 tries: HTTP 503")
  expect_equal(calls, 3)
})

cpi_fixture <- function() {
  clean_series(parse_fred_json(fred_fixture("fred_cpiaucsl.json"), "CPIAUCSL"), "inflation")
}

test_that("transform none passes the data through", {
  df <- cpi_fixture()
  row <- list(id = "x", transform = "none")
  expect_identical(apply_transform(df, row), df)
})

test_that("yoy on monthly data starts a year later, in percent", {
  df <- cpi_fixture()
  expect_equal(nrow(df), 25)
  out <- apply_transform(df, list(id = "inflation", transform = "yoy"))
  expect_equal(nrow(out), 13)
  expect_equal(out$date[1], as.Date("2024-01-01"))
  expect_equal(out$date[13], as.Date("2025-01-01"))
  expect_equal(out$value[1], 100 * (df$value[13] / df$value[1] - 1))
  expect_equal(out$value[13], 100 * (df$value[25] / df$value[13] - 1))
})

test_that("yoy drops dates without an observation one year earlier", {
  df <- data.frame(
    date = as.Date(c("2020-01-01", "2020-03-01", "2021-01-01", "2021-02-01", "2021-03-01")),
    value = c(100, 200, 110, 120, 210)
  )
  out <- yoy(df)
  expect_equal(format(out$date), c("2021-01-01", "2021-03-01"))
  expect_equal(out$value, c(10, 5))
})

test_that("yoy handles a series that starts on 29 February", {
  df <- data.frame(date = as.Date(c("2024-02-29", "2024-03-01", "2025-03-01")),
                   value = c(1, 2, 3))
  out <- yoy(df)
  expect_equal(format(out$date), "2025-03-01")
  expect_equal(out$value, 50)
})

test_that("yoy drops 29 February, which has no date a year earlier", {
  df <- data.frame(date = as.Date(c("2023-02-28", "2024-02-28", "2024-02-29")),
                   value = c(100, 102, 103))
  expect_equal(format(yoy(df)$date), "2024-02-28")
})

test_that("check_staleness passes, warns, then fails at twice the limit", {
  row <- list(id = "gdp", max_stale_days = 10)
  df <- data.frame(date = as.Date("2026-01-01"), value = 1)
  expect_silent(check_staleness(row, df, as.Date("2026-01-11")))
  expect_warning(check_staleness(row, df, as.Date("2026-01-12")),
                 "gdp: last observation is 11 days old")
  expect_warning(check_staleness(row, df, as.Date("2026-01-21")), "20 days old")
  expect_error(check_staleness(row, df, as.Date("2026-01-22")),
               "gdp: last observation is 21 days old \\(fails above 20\\)")
})

test_that("check_regression fails on fewer observations than published", {
  dir <- withr::local_tempdir()
  writeLines('{"id":"sp500","n":10}', file.path(dir, "sp500.json"))
  expect_error(check_regression("sp500", 9, dir),
               "sp500: 9 observations, published file has 10")
  expect_silent(check_regression("sp500", 10, dir))
  expect_silent(check_regression("sp500", 11, dir))
  expect_silent(check_regression("new_series", 1, dir))
})

pipeline_registry <- function() {
  data.frame(
    id = c("a", "b"), name = c("A", "B"), category = "Markets", source = "yahoo",
    symbol = c("A", "B"), kind = "level", transform = "none", unit = "Index points",
    max_stale_days = 7, description = "Test."
  )
}

fake_fetch <- function(row) {
  if (row$symbol == "B-broken") stop("HTTP 404")
  data.frame(date = as.Date(c("2026-01-01", "2026-01-02")), value = c(1, 2))
}

test_that("run_pipeline writes every series when all succeed", {
  dir <- withr::local_tempdir()
  run_pipeline(pipeline_registry(), fake_fetch, dir, today = as.Date("2026-01-03"))
  expect_setequal(list.files(dir), c("a.json", "b.json", "series.json"))
})

test_that("run_pipeline writes nothing when one series fails, and names it", {
  dir <- withr::local_tempdir()
  run_pipeline(pipeline_registry(), fake_fetch, dir, today = as.Date("2026-01-03"))
  before <- tools::md5sum(list.files(dir, full.names = TRUE))

  reg <- pipeline_registry()
  reg$symbol[2] <- "B-broken"
  err <- tryCatch(
    run_pipeline(reg, fake_fetch, dir, today = as.Date("2026-01-03")),
    error = conditionMessage
  )
  expect_match(err, "1 of 2 series failed, nothing written")
  expect_match(err, "b: HTTP 404", fixed = TRUE)
  expect_false(grepl("\na:", err))
  expect_equal(tools::md5sum(list.files(dir, full.names = TRUE)), before)
})

test_that("run_pipeline names every failed series, without doubling ids", {
  dir <- withr::local_tempdir()
  reg <- pipeline_registry()
  reg$symbol[2] <- "B-broken"
  err <- tryCatch(
    run_pipeline(reg, fake_fetch, dir, today = as.Date("2026-03-01")),
    error = conditionMessage
  )
  expect_match(err, "2 of 2 series failed, nothing written")
  expect_match(err, "\na: last observation is 58 days old")
  expect_match(err, "\nb: HTTP 404")
  expect_false(grepl("a: a:", err, fixed = TRUE))
  expect_length(list.files(dir), 0)
})

usrec_fixture <- function() {
  parse_fred_json(fred_fixture("fred_usrec.json"), "USREC")
}

test_that("next_month rolls over the year", {
  expect_equal(next_month(as.Date(c("2020-04-01", "2020-12-01"))),
               as.Date(c("2020-05-01", "2021-01-01")))
})

test_that("recession_periods runs from the first 1 to the month after the last", {
  periods <- recession_periods(usrec_fixture())
  expect_equal(periods$start, c("2020-03-01", "2020-07-01"))
  # An ongoing recession ends the month after the last observation.
  expect_equal(periods$end, c("2020-05-01", "2020-08-01"))
})

test_that("recession_periods: no recession, no periods", {
  df <- data.frame(date = as.Date(c("2020-01-01", "2020-02-01")), value = c(0, 0))
  expect_equal(nrow(recession_periods(df)), 0)
})

test_that("recession_periods stops on values other than 0 and 1", {
  df <- data.frame(date = as.Date("2020-01-01"), value = 0.5)
  expect_error(recession_periods(df), "other than 0 and 1")
})

test_that("run_pipeline writes recessions.json with the series", {
  dir <- withr::local_tempdir()
  run_pipeline(pipeline_registry(), fake_fetch, dir, today = as.Date("2026-01-03"),
               recessions = \() data.frame(date = as.Date(c("2025-11-01", "2025-12-01")), value = c(1, 0)))
  expect_setequal(list.files(dir), c("a.json", "b.json", "series.json", "recessions.json"))
  rec <- jsonlite::read_json(file.path(dir, "recessions.json"), simplifyVector = TRUE)
  expect_equal(rec$symbol, "USREC")
  expect_equal(rec$last_date, "2025-12-01")
  expect_equal(rec$periods, data.frame(start = "2025-11-01", end = "2025-12-01"))
})

test_that("run_pipeline writes nothing when the recessions fetch fails", {
  dir <- withr::local_tempdir()
  err <- tryCatch(
    run_pipeline(pipeline_registry(), fake_fetch, dir, today = as.Date("2026-01-03"),
                 recessions = \() stop("HTTP 500")),
    error = conditionMessage
  )
  expect_match(err, "^recessions failed, nothing written")
  expect_match(err, "\nrecessions: HTTP 500")
  expect_length(list.files(dir), 0)
})

test_that("stale recession data fails at twice its limit", {
  dir <- withr::local_tempdir()
  err <- tryCatch(
    run_pipeline(pipeline_registry(), fake_fetch, dir, today = as.Date("2026-01-03"),
                 recessions = \() data.frame(date = as.Date("2025-06-01"), value = 0)),
    error = conditionMessage
  )
  expect_match(err, "recessions: last observation is 216 days old")
})

daily <- function(from, to, value = 1) {
  dates <- seq(as.Date(from), as.Date(to), by = "day")
  data.frame(date = dates, value = rep_len(value, length(dates)))
}

test_that("stitch_history puts history before the first fetched date in front", {
  live <- daily("2000-01-01", "2000-03-01", 2)
  hist <- daily("1990-01-01", "2001-01-01", 2)
  out <- stitch_history(live, hist, "x")
  expect_equal(dplyr::first(out$date), as.Date("1990-01-01"))
  expect_equal(dplyr::last(out$date), as.Date("2000-03-01"))
  expect_equal(nrow(out), nrow(live) + sum(hist$date < as.Date("2000-01-01")))
  expect_false(is.unsorted(out$date))
})

test_that("stitch_history: fetched data wins on shared dates", {
  live <- daily("2000-01-01", "2000-03-01", 2)
  hist <- daily("1999-01-01", "2000-03-01", 2.01)
  out <- stitch_history(live, hist, "x")
  expect_true(all(out$value[out$date >= as.Date("2000-01-01")] == 2))
})

test_that("stitch_history without history returns the fetched data", {
  live <- daily("2000-01-01", "2000-03-01")
  expect_identical(stitch_history(live, NULL, "x"), live)
})

test_that("stitch_history matches monthly history to the latest daily value", {
  live <- daily("2000-01-03", "2001-12-31", 5)
  # Month-end dates, some on weekends.
  hist <- data.frame(
    date = seq(as.Date("1990-02-01"), as.Date("2002-01-01"), by = "month") - 1,
    value = 5
  )
  out <- stitch_history(live, hist, "x")
  expect_equal(dplyr::first(out$date), as.Date("1990-01-31"))
})

test_that("stitch_history fails when history disagrees with the fetch", {
  live <- daily("2000-01-01", "2000-03-01", 2)
  hist <- daily("1999-01-01", "2000-03-01", 4)
  expect_error(stitch_history(live, hist, "gold"),
               "gold: history disagrees with the fetched data (median ratio 2.0000)",
               fixed = TRUE)
})

test_that("stitch_history fails on too little overlap", {
  live <- daily("2000-01-01", "2000-03-01", 2)
  hist <- daily("1999-01-01", "2000-01-05", 2)
  expect_error(stitch_history(live, hist, "oil"),
               "oil: history overlaps the fetched data on 5 dates (needs 10)",
               fixed = TRUE)
})

test_that("read_history reads date,value and returns NULL without a file", {
  dir <- withr::local_tempdir()
  expect_null(read_history("none", dir))
  file.copy(fixture("history_sample.csv"), file.path(dir, "a.csv"))
  h <- read_history("a", dir)
  expect_equal(h$date, as.Date(c("1999-12-30", "1999-12-31", "2000-01-03")))
  expect_equal(h$value, c(9, 10, 100))
  writeLines("day,price\n2000-01-01,1", file.path(dir, "b.csv"))
  expect_error(read_history("b", dir), "b: .*must have columns date, value")
})

test_that("run_pipeline stitches history into the written series", {
  dir <- withr::local_tempdir()
  fetch <- \(row) daily("2025-12-01", "2026-01-02", 2)
  hist <- \(id) if (id == "a") daily("2020-01-01", "2026-01-02", 2)
  run_pipeline(pipeline_registry(), fetch, dir, today = as.Date("2026-01-03"),
               history = hist)
  a <- jsonlite::read_json(file.path(dir, "a.json"))
  b <- jsonlite::read_json(file.path(dir, "b.json"))
  expect_equal(a$first_date, "2020-01-01")
  expect_equal(b$first_date, "2025-12-01")
})

test_that("run_pipeline writes nothing when a history disagrees", {
  dir <- withr::local_tempdir()
  fetch <- \(row) daily("2025-12-01", "2026-01-02", 2)
  hist <- \(id) if (id == "b") daily("2020-01-01", "2026-01-02", 3)
  err <- tryCatch(
    run_pipeline(pipeline_registry(), fetch, dir, today = as.Date("2026-01-03"),
                 history = hist),
    error = conditionMessage
  )
  expect_match(err, "1 of 2 series failed, nothing written")
  expect_match(err, "\nb: history disagrees", fixed = TRUE)
  expect_length(list.files(dir), 0)
})
