# Requirements — FRED API

## Scope
- In: FRED fetch through the API with a key, for the fifteen FRED series and `USREC`; the key as a secret in the update workflow.
- Out: any change to series, transforms, checks or the site; FRED in the browser (a public page can't hide the key).

## Decisions
- Official FRED API with a key over the public CSV download, which refuses automated requests since 2026-12-19 (`403 Access Denied` from FRED's firewall, for every id, from GitHub's runners and locally). Sending a browser user agent to get past the block was ruled out: the block is deliberate, and the API is the supported route.
- The key comes only from `FRED_API_KEY`; it is never written to the repo, logs or error messages. CI: repository secret `FRED_API_KEY`. Locally: `~/.Renviron` in the home folder, not the project, which sits in iCloud and has no `.Renviron` in `.gitignore`.
- `file_type=json`; the API's `.` for a missing value becomes NA, as a blank cell did in the CSV. Default limit 100,000 observations per request covers every series (longest: `DGS10`, about 17,000).

## Context
- Daily `update-data.yml` run of 2026-12-19 failed: "11 of 28 series failed, recessions failed, nothing written". Four FRED series got through that run; minutes later none did.
- Reverses the 2026-11-02 decision (`specs/2026-11-02-r-style/`) to keep the CSV download over a key secret.

## Scenarios

### Requirement: FRED through the API
The pipeline SHALL fetch FRED series from `api.stlouisfed.org/fred/series/observations` with `series_id`, `api_key` and `file_type=json`.

#### Scenario: observations with a missing value
- WHEN `parse_fred_json()` gets a response whose observations include value `.`
- THEN it returns `date` as Date and `value` as numeric with NA there, and cleaning drops that row

#### Scenario: response without observations
- WHEN the response has no `observations` field
- THEN it stops with "FRED response for <symbol> has no observations"

#### Scenario: truncated response
- WHEN `count` is larger than the number of observations returned
- THEN it stops with "FRED response for <symbol> has <n> of <count> observations", so nothing truncated is written

#### Scenario: failed request
- WHEN FRED answers with an HTTP error
- THEN the error carries FRED's `error_message` (e.g. "The series does not exist."), and the usual retries apply

### Requirement: key from the environment
The pipeline SHALL read the key from `FRED_API_KEY` and fail clearly without it.

#### Scenario: key not set
- WHEN `FRED_API_KEY` is empty
- THEN fetching a FRED series stops with "FRED_API_KEY is not set"
