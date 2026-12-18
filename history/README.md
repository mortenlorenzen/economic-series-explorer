# history/

Static history for series whose daily source starts late. `get_data.R` reads `history/<id>.csv` (`date,value`, ISO dates) when it exists and puts the dates before the first fetched date in front of the fetched data; the fetched data wins where both exist. Values are never rescaled. Where history and fetch overlap, their median ratio must be within 2% of 1 over at least 10 matched dates, or the run fails.

The files are made once by `history/prepare_history.R` from the downloaded originals (not in the repo) and change only when remade by hand.

| File | Fetched series | History | Source |
|---|---|---|---|
| `gold.csv` | Yahoo `GC=F`, from 2000 | 1915–1967 month-end, 1968–2023 daily | Macrotrends gold price (1915–1967); LBMA gold price, USD (1968 on) |
| `oil.csv` | FRED `DCOILWTICO`, from 1986 | 1946 on, month-end | Macrotrends crude oil price |
| `copper.csv` | Yahoo `HG=F`, from 2000 | 1959 on, daily, USD per pound | Macrotrends copper price |
| `djia.csv` | Yahoo `^DJI`, from 1992 | 1914 on, month-end closes | Macrotrends Dow Jones 100-year chart |
| `csi300.csv` | Yahoo `2827.HK`, from 2024 | 2007 on, daily NAV per unit, HKD | BOCI-Prudential, W.I.S.E. CSI 300 China Tracker (02827) |

Notes
- Macrotrends' monthly gold and oil label each month with its 1st, but the value is the month-end price (checked against LBMA and WTI); the files date them at the month's last day, and the unfinished month of the download is dropped.
- The tracker's NAV and its market price on Yahoo agree within 0.5% over 2024–2026.
- Downloaded 2026-12-18.
