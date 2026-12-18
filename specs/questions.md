# Questions

Decisions a run couldn't make. `/run-phase` stops at a phase while a box under its heading is unticked.

To answer: write the answer under the question, tick the box, commit on the phase branch, run `sdd-next` again. The run folds the answer into the spec.

## Phase 4 — Daily data workflow (2026-11-02)
- [x] The `protect-main` ruleset requires a pull request for every change to `main`, with no bypass actors, so `update-data.yml` can't push its daily data commit. How should the data reach `main`? — options: (A, recommended) add the "GitHub Actions" app to protect-main's bypass list (Settings → Rules → protect-main → Bypass list), so the workflow pushes directly with `GITHUB_TOKEN` (`contents: write`), as BRIEF §6.3 describes. PRs stay required for people. / (B) the workflow opens a daily PR and auto-merges it: needs "Allow auto-merge" and "Allow GitHub Actions to create and approve pull requests" switched on, and the site trigger must follow the merge, not the run; more moving parts and a PR per day in the history. / (C) the workflow commits `data/` to a separate `data` branch outside the ruleset, and `build-site.yml` takes `data/` from there; `main` then no longer holds current data, which changes BRIEF §6.3. blocks: specs/2026-11-02-daily-data/requirements.md § Decisions (permissions and push step)
  - Answer (Morten, 2026-11-02): **A**: GitHub Actions added to protect-main's bypass list.
  - Revised (Morten, 2026-11-02): **B**. On a personal repo the GitHub Actions app can't be a ruleset bypass actor (the Repository admin role was added instead, which covers people, not the workflow). The workflow opens a PR per run and merges it itself.

## Long history and more series (2026-12-18)
- [x] The owner prefers the CSI 300 index (`000300.SS`) over the `2827.HK` tracker for comparing with the Hang Seng. Yahoo serves no history for `000300.SS` (only the latest quote), so the series stays the tracker, with the fund's NAV from 2007 in front. Is the tracker good enough, or should the index come from another source? — options: (A, recommended) keep the tracker: same shape as the index, in HKD, with dividends and fees in it; daily since 2007, no new source. / (B) the index in CNY from China Securities Index (csindex.com.cn) or Stooq: a third live source in `get_data.R`, with a fetcher and tests of its own. blocks: nothing; the series works as built.
  - Answer (Morten, 2026-12-18): **A**: stick to `2827.HK`, with the fund's NAV from 2007 in front.
