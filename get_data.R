# Fetches every series in series.csv and writes data/<id>.json and
# data/series.json. Names no series itself; everything comes from the
# registry, plus an optional static history/<id>.csv per series. The one
# exception is the US recession indicator for the chart's shading, which is
# not a series: it is written to data/recessions.json.
# Run with `Rscript get_data.R`; sourcing it only defines functions.

registry_columns <- c(
  "id", "name", "category", "source", "symbol", "kind", "transform",
  "unit", "max_stale_days", "description"
)

sources <- c("yahoo", "fred")
kinds <- c("level", "rate")
text_columns <- c("name", "category", "symbol", "unit", "description")

# Transform functions by name, each (df) -> df. Adding one is one entry.
transforms <- list(
  none = \(df) df,
  yoy = \(df) yoy(df)
)

read_registry <- function(path = "series.csv") {
  reg <- readr::read_csv(
    path,
    col_types = readr::cols(.default = "c"),
    na = character(),
    progress = FALSE
  )
  if (!identical(names(reg), registry_columns)) {
    stop(
      "series.csv must have columns ", paste(registry_columns, collapse = ", "),
      "; found ", paste(names(reg), collapse = ", "),
      call. = FALSE
    )
  }
  validate_registry(reg)
  reg |>
    dplyr::mutate(max_stale_days = as.numeric(max_stale_days))
}

# Stops with every problem in the registry at once, one line per problem.
validate_registry <- function(reg) {
  dup <- duplicated(reg$id)
  stale <- suppressWarnings(as.numeric(reg$max_stale_days))
  problems <- seq_len(nrow(reg)) |>
    purrr::map(\(i) {
      empty <- text_columns |>
        purrr::keep(\(col) trimws(reg[[col]][i]) == "")
      msgs <- c(
        if (!grepl("^[a-z0-9_]+$", reg$id[i])) "id must be lowercase letters, digits or _",
        if (dup[i]) "duplicate id",
        if (!reg$source[i] %in% sources) paste0("unknown source '", reg$source[i], "'"),
        if (!reg$kind[i] %in% kinds) paste0("unknown kind '", reg$kind[i], "'"),
        if (!reg$transform[i] %in% names(transforms)) {
          paste0("unknown transform '", reg$transform[i], "'")
        },
        if (is.na(stale[i]) || stale[i] <= 0) "max_stale_days must be a number above 0",
        paste0(empty, " is empty", recycle0 = TRUE)
      )
      sprintf("row %d (%s): %s", i, reg$id[i], msgs)
    }) |>
    purrr::list_c(ptype = character())
  if (length(problems)) {
    stop("invalid series.csv:\n", paste(problems, collapse = "\n"), call. = FALSE)
  }
  invisible(reg)
}

# Calls f() up to `tries` times, waiting `wait`, then 2 × `wait`, … between
# attempts; the last error is rethrown with the series id.
with_retry <- function(f, id, tries = 3, wait = 2) {
  for (attempt in seq_len(tries)) {
    result <- tryCatch(f(), error = \(e) e)
    if (!inherits(result, "error")) return(result)
    if (attempt < tries) Sys.sleep(wait * 2^(attempt - 1))
  }
  stop(id, ": fetch failed after ", tries, " tries: ", conditionMessage(result),
       call. = FALSE)
}

fetch_yahoo <- function(symbol) {
  adj <- quantmod::getSymbols(
    symbol, src = "yahoo", from = "1900-01-01", auto.assign = FALSE
  ) |>
    quantmod::Ad()
  tibble::tibble(date = zoo::index(adj), value = as.numeric(adj))
}

# The FRED API key, from the environment variable FRED_API_KEY (a repository
# secret in CI, ~/.Renviron locally). FRED's public CSV download refuses
# automated requests since 2026-12-19.
fred_api_key <- function() {
  key <- Sys.getenv("FRED_API_KEY")
  if (key == "") stop("FRED_API_KEY is not set", call. = FALSE)
  key
}

fetch_fred <- function(symbol, key = fred_api_key()) {
  httr2::request("https://api.stlouisfed.org/fred/series/observations") |>
    httr2::req_url_query(series_id = symbol, api_key = key, file_type = "json") |>
    httr2::req_error(body = fred_error_message) |>
    httr2::req_perform() |>
    httr2::resp_body_string() |>
    parse_fred_json(symbol)
}

# FRED's own reason for a failed request, such as "The series does not exist."
fred_error_message <- function(resp) {
  tryCatch(httr2::resp_body_json(resp)$error_message, error = \(e) NULL)
}

# The API's JSON: an `observations` array of objects with `date` and `value`
# (both strings; "." is missing). Stops if FRED returned fewer observations
# than it counted, so a truncated download is never written.
parse_fred_json <- function(text, symbol) {
  x <- jsonlite::fromJSON(text, simplifyVector = FALSE)
  obs <- x$observations
  if (is.null(obs)) {
    stop("FRED response for ", symbol, " has no observations", call. = FALSE)
  }
  if (!is.null(x$count) && x$count > length(obs)) {
    stop("FRED response for ", symbol, " has ", length(obs), " of ", x$count,
         " observations", call. = FALSE)
  }
  tibble::tibble(
    date = as.Date(purrr::map_chr(obs, "date")),
    value = suppressWarnings(as.numeric(purrr::map_chr(obs, "value")))
  )
}

fetchers <- list(yahoo = fetch_yahoo, fred = fetch_fred)

# Full available history as a data frame of date and value.
fetch_series <- function(row, wait = 2) {
  fetch <- fetchers[[row$source]]
  if (is.null(fetch)) {
    stop(row$id, ": unsupported source '", row$source, "'", call. = FALSE)
  }
  with_retry(\() fetch(row$symbol), row$id, wait = wait)
}

# Drops NA values and duplicate dates (keeping the first), sorts by date.
clean_series <- function(df, id) {
  df <- df |>
    dplyr::filter(!is.na(value)) |>
    dplyr::distinct(date, .keep_all = TRUE) |>
    dplyr::arrange(date)
  if (nrow(df) == 0) stop(id, ": no observations after cleaning", call. = FALSE)
  df
}

# Optional static history for a series: history/<id>.csv with columns
# date (ISO) and value. NULL when the series has none.
read_history <- function(id, dir = "history") {
  path <- file.path(dir, paste0(id, ".csv"))
  if (!file.exists(path)) return(NULL)
  df <- readr::read_csv(
    path, col_types = readr::cols(.default = "c"), na = "", progress = FALSE
  )
  if (!identical(names(df), c("date", "value"))) {
    stop(id, ": ", path, " must have columns date, value", call. = FALSE)
  }
  df |>
    dplyr::transmute(date = as.Date(date), value = as.numeric(value))
}

# Puts the history dates before the first fetched date in front of the
# fetched data; fetched data wins where both exist. History is never
# rescaled: each history date from the first fetched date on is matched to
# the latest fetched value at most `max_gap` days earlier, and the median
# ratio of at least `min_overlap` matches must be within `tolerance` of 1.
stitch_history <- function(df, hist, id, tolerance = 0.02, min_overlap = 10,
                           max_gap = 7) {
  if (is.null(hist)) return(df)
  hist <- clean_series(hist, id)
  start <- dplyr::first(df$date)
  shared <- hist |>
    dplyr::filter(date >= start)
  at <- findInterval(shared$date, df$date)
  matched <- at > 0 & as.numeric(shared$date - df$date[pmax(at, 1)]) <= max_gap
  if (sum(matched) < min_overlap) {
    stop(id, ": history overlaps the fetched data on ", sum(matched),
         " dates (needs ", min_overlap, ")", call. = FALSE)
  }
  ratio <- stats::median(shared$value[matched] / df$value[at[matched]])
  if (abs(ratio - 1) > tolerance) {
    stop(id, ": history disagrees with the fetched data (median ratio ",
         format(round(ratio, 4), nsmall = 4), ")", call. = FALSE)
  }
  hist |>
    dplyr::filter(date < start) |>
    dplyr::bind_rows(df)
}

apply_transform <- function(df, row) {
  transform <- transforms[[row$transform]]
  if (is.null(transform)) {
    stop(row$id, ": unknown transform '", row$transform, "'", call. = FALSE)
  }
  transform(df)
}

# Year-over-year change in percent against the same calendar date one year
# earlier; dates without that earlier observation are dropped.
yoy <- function(df) {
  df |>
    dplyr::mutate(
      earlier = as.Date(paste0(
        as.integer(format(date, "%Y")) - 1, format(date, "-%m-%d")
      ), format = "%Y-%m-%d", optional = TRUE),
      prev = value[match(earlier, date)]
    ) |>
    dplyr::filter(!is.na(prev)) |>
    dplyr::transmute(date, value = 100 * (value / prev - 1))
}

# US recession indicator for the shading (NBER-based, monthly, 1 = recession).
recession_source <- list(
  id = "recessions", symbol = "USREC", max_stale_days = 100,
  source = "NBER via FRED"
)

fetch_recessions <- function(wait = 2) {
  with_retry(\() fetch_fred(recession_source$symbol), recession_source$id, wait = wait)
}

# First day of the month after each date.
next_month <- function(date) {
  y <- as.integer(format(date, "%Y"))
  m <- as.integer(format(date, "%m"))
  as.Date(sprintf("%04d-%02d-01", y + m %/% 12, m %% 12 + 1))
}

# Runs of 1 in a monthly 0/1 indicator as periods: from the first recession
# month to the first day of the month after the last one.
recession_periods <- function(df) {
  if (!all(df$value %in% c(0, 1))) {
    stop("recession indicator has values other than 0 and 1", call. = FALSE)
  }
  on <- df$value == 1
  starts <- which(on & !dplyr::lag(on, default = FALSE))
  ends <- which(on & !dplyr::lead(on, default = FALSE))
  tibble::tibble(
    start = format(df$date[starts], "%Y-%m-%d"),
    end = format(next_month(df$date[ends]), "%Y-%m-%d")
  )
}

# The recessions file: fetched, cleaned, checked for staleness like a series.
build_recessions <- function(fetch, today) {
  df <- fetch() |>
    clean_series(recession_source$id)
  check_staleness(recession_source, df, today)
  periods <- recession_periods(df)
  message("recessions: ", nrow(periods), " periods to ", dplyr::last(df$date))
  list(
    source = recession_source$source, symbol = recession_source$symbol,
    last_date = format(dplyr::last(df$date), "%Y-%m-%d"),
    periods = periods
  )
}

series_json <- function(row, df) {
  dates <- format(df$date, "%Y-%m-%d")
  list(
    id = row$id, name = row$name, category = row$category,
    source = row$source, symbol = row$symbol, kind = row$kind,
    unit = row$unit, description = row$description,
    first_date = dplyr::first(dates), last_date = dplyr::last(dates), n = nrow(df),
    dates = I(dates), values = I(df$value)
  )
}

write_json_file <- function(x, path) {
  jsonlite::toJSON(x, auto_unbox = TRUE, digits = I(7)) |>
    writeLines(path, useBytes = TRUE)
}

# Writes one file per series plus the metadata index, in registry order,
# and the recessions file when given.
write_data <- function(series, dir = "data", recessions = NULL) {
  dir.create(dir, showWarnings = FALSE)
  purrr::walk(series, \(s) write_json_file(s, file.path(dir, paste0(s$id, ".json"))))
  series |>
    purrr::map(\(s) s[setdiff(names(s), c("dates", "values"))]) |>
    write_json_file(file.path(dir, "series.json"))
  if (!is.null(recessions)) write_json_file(recessions, file.path(dir, "recessions.json"))
}

# Warns when the last observation is older than max_stale_days, fails when
# it is older than twice that.
check_staleness <- function(row, df, today) {
  age <- as.numeric(today - dplyr::last(df$date))
  if (age > 2 * row$max_stale_days) {
    stop(row$id, ": last observation is ", age, " days old (fails above ",
         2 * row$max_stale_days, ")", call. = FALSE)
  }
  if (age > row$max_stale_days) {
    warning(row$id, ": last observation is ", age, " days old (warns above ",
            row$max_stale_days, ")", call. = FALSE)
  }
  invisible(age)
}

# Fails when the new data has fewer observations than the published file.
check_regression <- function(id, n, dir = "data") {
  path <- file.path(dir, paste0(id, ".json"))
  if (!file.exists(path)) return(invisible(TRUE))
  published <- jsonlite::read_json(path)$n
  if (n < published) {
    stop(id, ": ", n, " observations, published file has ", published, call. = FALSE)
  }
  invisible(TRUE)
}

build_series <- function(row, fetch, dir, today, history = \(id) NULL) {
  df <- fetch(row) |>
    clean_series(row$id) |>
    stitch_history(history(row$id), row$id) |>
    apply_transform(row)
  if (nrow(df) == 0) stop(row$id, ": no observations after transform", call. = FALSE)
  check_staleness(row, df, today)
  check_regression(row$id, nrow(df), dir)
  message(row$id, ": ", nrow(df), " observations, ", dplyr::first(df$date), " to ",
          dplyr::last(df$date))
  series_json(row, df)
}

# Builds every series, and the recessions file when `recessions` (a fetch
# function) is given, collecting errors so one run reports everything
# broken; writes only when all succeed. `history` gives a series' static
# history by id, or NULL.
run_pipeline <- function(reg, fetch = fetch_series, dir = "data",
                         today = as.Date(format(Sys.time(), tz = "UTC")),
                         recessions = NULL, history = \(id) NULL) {
  results <- seq_len(nrow(reg)) |>
    purrr::map(\(i) {
      id <- reg$id[i]
      tryCatch(build_series(reg[i, ], fetch, dir, today, history), error = \(e) {
        msg <- conditionMessage(e)
        if (!startsWith(msg, paste0(id, ": "))) msg <- paste0(id, ": ", msg)
        simpleError(msg)
      })
    })
  rec <- if (!is.null(recessions)) {
    tryCatch(build_recessions(recessions, today), error = \(e) {
      simpleError(paste0("recessions: ", sub("^recessions: ", "", conditionMessage(e))))
    })
  }
  failed <- purrr::map_lgl(results, \(r) inherits(r, "error"))
  rec_failed <- inherits(rec, "error")
  if (any(failed) || rec_failed) {
    msgs <- c(purrr::map_chr(results[failed], conditionMessage),
              if (rec_failed) conditionMessage(rec))
    what <- c(
      if (any(failed)) paste(sum(failed), "of", nrow(reg), "series failed"),
      if (rec_failed) "recessions failed"
    )
    stop(paste(what, collapse = ", "), ", nothing written:\n",
         paste(msgs, collapse = "\n"), call. = FALSE)
  }
  write_data(results, dir, rec)
}

main <- function() {
  read_registry() |>
    run_pipeline(recessions = fetch_recessions, history = read_history)
}

if (sys.nframe() == 0) main()
