# Builds the static history files history/<id>.csv (date,value) from the
# downloaded originals. Run once, by hand, when a history file needs
# remaking: `Rscript history/prepare_history.R <raw-dir>`. The pipeline
# (get_data.R) only reads the results. See history/README.md.
#
# <raw-dir> holds:
#   gold_macrotrends.csv    Macrotrends gold, monthly, "Date","Value", MM/DD/YYYY
#   lbma_gold.rds           LBMA gold price, daily: DT_price, AMT_price
#   oil_macrotrends.csv     Macrotrends crude oil, monthly
#   copper_macrotrends.csv  Macrotrends copper, daily
#   dow_macrotrends.csv     Macrotrends Dow Jones, monthly closes
#   boci_02827.csv          BOCI-Prudential CSI 300 tracker (2827) NAV, daily

read_macrotrends <- function(path) {
  readr::read_csv(path, col_types = "cd", progress = FALSE) |>
    rlang::set_names(c("date", "value")) |>
    dplyr::mutate(date = as.Date(date, format = "%m/%d/%Y"))
}

# Macrotrends' monthly gold and oil label each month with its 1st, but the
# value is the month-end price: date it at the month's last day. The month
# still running when the file was downloaded has no month-end yet: dropped.
month_end <- function(df, downloaded) {
  df |>
    dplyr::filter(date < as.Date(format(downloaded, "%Y-%m-01"))) |>
    dplyr::mutate(date = next_month(date) - 1)
}

next_month <- function(date) {
  y <- as.integer(format(date, "%Y"))
  m <- as.integer(format(date, "%m"))
  as.Date(sprintf("%04d-%02d-01", y + m %/% 12, m %% 12 + 1))
}

lbma_start <- as.Date("1968-01-01")

prepare_history <- function(raw, out = "history", downloaded = as.Date("2026-12-18")) {
  path <- \(name) file.path(raw, name)
  lbma <- readRDS(path("lbma_gold.rds")) |>
    dplyr::transmute(date = DT_price, value = AMT_price)
  gold <- read_macrotrends(path("gold_macrotrends.csv")) |>
    month_end(downloaded) |>
    dplyr::filter(date < lbma_start) |>
    dplyr::bind_rows(lbma)
  oil <- read_macrotrends(path("oil_macrotrends.csv")) |>
    month_end(downloaded)
  copper <- read_macrotrends(path("copper_macrotrends.csv"))
  djia <- read_macrotrends(path("dow_macrotrends.csv"))
  csi300 <- readr::read_csv(path("boci_02827.csv"), col_types = "Dd__",
                            progress = FALSE) |>
    rlang::set_names(c("date", "value"))
  list(gold = gold, oil = oil, copper = copper, djia = djia, csi300 = csi300) |>
    purrr::iwalk(\(df, id) {
      df <- df |>
        dplyr::filter(!is.na(value)) |>
        dplyr::distinct(date, .keep_all = TRUE) |>
        dplyr::arrange(date) |>
        dplyr::mutate(date = format(date, "%Y-%m-%d"))
      readr::write_csv(df, file.path(out, paste0(id, ".csv")))
      message(id, ": ", nrow(df), " rows, ", dplyr::first(df$date), " to ",
              dplyr::last(df$date))
    })
}

if (sys.nframe() == 0) {
  args <- commandArgs(trailingOnly = TRUE)
  if (length(args) != 1) stop("usage: Rscript history/prepare_history.R <raw-dir>")
  prepare_history(args[1])
}
