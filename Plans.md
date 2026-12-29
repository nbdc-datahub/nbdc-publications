# ABCD Publications — Static Site Plans.md

Created: 2026-08-11
Spec: [spec.md](spec.md) (product contract; precedence `spec.md` > `Plans.md`)

Goal: replace the Shiny app at <https://abcd-study.shinyapps.io/abcd-publications/> with a
static Next.js site on GitHub Pages at `https://pubs.nbdc-datahub.org/` (Phase 8; it first
shipped as a project page under `software.nbdc-datahub.org/abcd-publications/`).

---

## Phase 0: Repo scaffolding & tooling baseline

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 0.1 | Move `app_MAIN.R` + `portfolio_forApp_2026-07-06.rds` to `legacy/`; move `abcd-pubs_data-document.pdf` to `data/`. Update `.gitignore` for `web/public/data/`, `web/public/downloads/`, `web/out/`, `.next/`, `node_modules/` [tdd:skip:file-moves-only] | `legacy/app_MAIN.R` and `data/abcd-pubs_data-document.pdf` exist; `git status` clean after commit; no build output tracked | - | cc:done [4681977] |
| 0.2 | Export `legacy/portfolio_forApp_2026-07-06.rds` → `data/portfolio.csv` via a one-off R command; write `data/portfolio.meta.json` with `{"lastUpdated":"2026-07-06"}` [tdd:skip:one-off-data-export] | Parsing `data/portfolio.csv` yields 1,848 records × 46 columns whose names match spec §3.1 verbatim, and every column is identical to the RDS after NA→`""` normalization (records span physical lines — count by parsing, not by `wc -l`) | 0.1 | cc:done [4681977] |
| 0.3 | Root tooling: `package.json` (scripts `prep`/`test`/`lint`/`format`), `biome.json` and `vitest.config.ts` copied from `abcd-ror`, `tsconfig.base.json`, Node 20 | `npm run lint` and `npm test` both exit 0 on the empty baseline | 0.1 | cc:done [4681977] |
| 0.4 | Scaffold `web/` — Next.js 15 App Router + React 19 + TS strict + Tailwind v4; `next.config.ts` with `output:'export'`, `trailingSlash:true`, `images.unoptimized`, basePath from `NEXT_PUBLIC_BASE_PATH`; add `web/lib/base-path.ts`; add `web/public/.nojekyll` | `npm run build --prefix web` produces `web/out/index.html` and `web/out/.nojekyll` | 0.3 | cc:done [4681977] |

## Phase 1: Data pipeline (`scripts/prep.ts`)

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 1.1 | CSV reader + schema validator: parse RFC-4180 CSV, assert the 46 required columns in order, assert `ABCD.member ∈ {yes,no}`, `Pub.Year` 4-digit int, domain flags ∈ {0,1}, rowCount > 0, and `URL` unique; non-zero exit with a named-column error message on failure [tdd:required] | Vitest: valid fixture passes; 6 malformed fixtures (missing column, bad member value, non-int year, domain=2, zero rows, duplicate URL) each fail with a message naming the offending column | 0.3 | cc:done [07e14a7] |
| 1.2 | Columnar encoder → `web/public/data/index.json` per spec §3.2 (journal dictionary, 10-bit `domainMask`, `extra` map preserving original column names) [tdd:required] | Vitest round-trip: `decode(encode(rows))` equals the source rows field-for-field for all 1,848 rows including empty/quoted values | 1.1 | cc:done [07e14a7] |
| 1.3 | Abstract sharding → `web/public/data/abstracts/NN.json`, 32 shards, `shardSize = ceil(rowCount/32)`; shard lookup is `floor(rowIndex/shardSize)` [tdd:required] | Vitest: every row index maps to a shard containing its abstract; concatenating shards in order reproduces the Abstract column exactly | 1.2 | cc:done [07e14a7] |
| 1.4 | Prebuilt exports: full CSV → `web/public/downloads/abcd-pubs_unfiltered_<lastUpdated>.csv` generated with the **same writer the browser uses**, so all four downloads share one quoting style; copy `data/abcd-pubs_data-document.pdf` → `web/public/downloads/` [tdd:required] | Re-parsing the generated CSV yields records field-for-field identical to parsing `data/portfolio.csv` (byte-identity was the original DoD but would only have tested a file copy — R quotes every string field, the shared writer quotes only when required); PDF present and non-zero size | 1.1 | cc:done [07e14a7] |
| 1.5 | Size gate in `prep`: gzip `index.json` and each shard, fail if index > 350 KB or any shard > 60 KB; print a size table [tdd:required] | Vitest with an oversized fixture exits non-zero; real data run prints index ≤ 350 KB gz and exits 0 | 1.2, 1.3 | cc:done [07e14a7] |
| 1.6 | Shared types + pure filter/encode helpers in `web/lib/data.ts` imported by both `prep` and the browser (single source of truth for the format) | `npm run build --prefix web` and `npm run prep` both compile against the same exported types; no duplicated shape definitions | 1.2 | cc:done [07e14a7] |

## Phase 2: Design system & app shell

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 2.1 | Port `abcd-ror` tokens into `web/app/globals.css`: `:root`/`.dark` variables, `@theme inline`, `.glass-card`, `.gradient-text`, `.btn-primary`, `.focus-ring`, ambient `body::before`, `fadeUp`/`fadeIn`, `prefers-reduced-motion` disable block [tdd:skip:css-only] | Light and dark render with the abcd-ror palette; `prefers-reduced-motion: reduce` suppresses all keyframe animation (verified in DevTools emulation) | 0.4 | cc:done [88b981b] |
| 2.2 | `ThemeProvider` + `ThemeToggle` (next-themes, class strategy) and Geist via `next/font/local`; header with title, "Last updated", total count [tdd:skip:thin-ui-wrapper] | Toggle switches themes with no flash on reload; no network request to a font CDN in the Network panel | 2.1 | cc:done [88b981b] |
| 2.3 | Data loading: fetch `index.json` through the base-path helper, decode into typed row objects, expose via context; skeleton + error state if the fetch fails [tdd:required] | Vitest covers decode + error path; app renders "Showing 1,848 publications" on load and a visible error message when the fetch 404s | 1.6, 2.2 | cc:done [88b981b] |

## Phase 3: Filters & charts

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 3.1 | Pure filter engine in `web/lib/filter.ts`: domain ANY/ALL over `domainMask`, `ABCD.member`, year range; returns filtered index array [tdd:required] | Vitest: ANY/ALL cases against a hand-checked fixture, empty-selection = pass-through, boundary years inclusive, all-filters-combined case | 2.3 | cc:done [88b981b] |
| 3.2 | Filter rail UI: domain multi-select, ANY/ALL radio, member checkboxes, year range slider bounded by `yearMin`/`yearMax` from data, Clear domains / Reset year / Clear all filters [tdd:skip:ui-wiring-covered-by-3.1] | Every control is keyboard-operable; "Clear all filters" restores defaults and clears the table search; collapses to a disclosure panel below `md` | 3.1 | cc:done [88b981b] |
| 3.3 | Domain chart: horizontal Plotly bar, descending counts, selected vs unselected coloring from CSS tokens, end-of-bar count labels, "not mutually exclusive" subtitle; `next/dynamic` `ssr:false` [tdd:skip:chart-rendering] | Renders the same per-domain counts as the Shiny app on the unfiltered data; re-themes on toggle; empty filtered set shows the empty-state message | 3.1, 2.1 | cc:done [88b981b] |
| 3.4 | Year chart: vertical Plotly bar stacked by `ABCD.member`, per-segment counts, bold total above each bar, legend "ABCD Member?" [tdd:skip:chart-rendering] | Per-year totals match the Shiny app on unfiltered data; re-themes on toggle | 3.1, 2.1 | cc:done [88b981b] |
| 3.5 | Chart layout: side-by-side ≥1450 px, stacked below; screen-reader text summary per chart [tdd:skip:layout-only] | Breakpoint verified at 1449/1451 px; each chart has an associated text summary in the a11y tree | 3.3, 3.4 | cc:done [88b981b] |

## Phase 4: Table, abstracts & exports

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 4.1 | TanStack Table v8: columns per spec §4.3, global search + Clear Search, sorting, pagination (default 10), page-size selector, "Showing N publications" live count [tdd:skip:covered-by-4.2-and-3.1] | Search/sort/paginate work over 1,848 rows; Title links open the DOI in a new tab | 3.1, 2.3 | cc:done [88b981b] |
| 4.2 | Row selection keyed by `URL`: checkbox + row-click toggle (ignoring clicks on `a`/`button`/`input`), persists across pagination and search; "N rows selected" + "Clear selections" shown only when non-empty [tdd:required] | Vitest on the selection reducer; manual: select on page 1, search, paginate, return — selection intact; count matches | 4.1 | cc:done [88b981b] |
| 4.3 | Abstract modal: lazy-fetch the row's shard, cache it, loading and error states; Escape / backdrop / Close all dismiss; focus trapped and restored to the triggering button [tdd:required] | Vitest on shard-index + cache logic; Network panel shows exactly one shard request per distinct shard; keyboard-only open/close round-trip works | 4.1, 1.3 | cc:done [88b981b] |
| 4.4 | CSV writer in `web/lib/csv.ts`: RFC-4180 quoting/escaping, original 46 headers in original order [tdd:required] | Vitest: fields with comma, double-quote, CR, LF, and empty values round-trip through a CSV parser back to the input | 1.6 | cc:done [88b981b] |
| 4.5 | Four downloads wired: filtered, unfiltered (direct static link), search results, selected rows; hide "selected" when empty; "Preparing download…" state while shards load; Download Documentation link [tdd:required] | Vitest on row-set selection for each variant; each download produces a 46-column CSV with the spec §4.4 filename; unfiltered issues no shard fetches | 4.2, 4.3, 4.4 | cc:done [88b981b] |

## Phase 5: Deploy

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 5.1 | `.github/workflows/deploy_pages.yml` on `ubuntu-latest`: checkout → Node 20 → `npm ci` (root + web) → `npm run lint` → `npm test` → `npm run prep` → `npm run build --prefix web` with `NEXT_PUBLIC_BASE_PATH=/abcd-publications` → **publish `web/out` to the `gh-pages` branch** via `peaceiris/actions-gh-pages@v4` with `GITHUB_TOKEN`; `concurrency: pages-deploy, cancel-in-progress`; triggers `push: [main]` + `workflow_dispatch` [tdd:skip:ci-config] | Push to `main` produces a green run, the `gh-pages` branch contains the built site incl. `.nojekyll`, and the project-pages URL serves working assets, charts and downloads | Phase 4 | cc:done [06c9423] |
| 5.2 | One-time repo config: GitHub Pages source = `gh-pages` branch, `/` root; document the click-path in the README so it survives a repo re-create [tdd:skip:repo-settings] | Pages settings point at `gh-pages`; the live URL returns HTTP 200 | 5.1 | cc:done [06c9423] |
| 5.3 | Failure-path proof: a deliberately malformed `data/portfolio.csv` on a branch fails the workflow at the `prep` step [tdd:skip:ci-config] | Workflow run fails at `prep` with a message naming the bad column; no publish step executes | 5.1 | blocked |
| 5.4 | **README — local development section**: prerequisites (Node 20+), `npm ci` (root) + `npm ci --prefix web`, `npm run prep` to generate `web/public/data/`, `npm run dev --prefix web` → `http://localhost:3000`, plus `lint` / `test` / `build` / `format` commands and a note that `prep` must run before `dev` or the app 404s on `index.json` [tdd:skip:docs-only] | A developer with a clean clone reaches a working local site using only the README, in the documented order | 0.4, 1.5 | cc:done [06c9423] |
| 5.5 | **README — data refresh & deployment section (end of file)**: the §3.4 procedure (overwrite `data/portfolio.csv`, update `data/portfolio.meta.json`, commit, push to `main`), what CI does with it, how to read a failed run, where the site lands (`gh-pages` → project URL), and the two-line custom-domain switch [tdd:skip:docs-only] | A non-developer can publish a new CSV using only the README; the custom-domain note names both files to change | 5.1, 5.4 | cc:done [06c9423] |

## Phase 6: Polish (Recommended, not blocking)

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 6.1 | Shareable filter permalinks: sync filter + search state to query params, restore on load [tdd:required] | Vitest on serialize/parse round-trip; pasting a copied URL reproduces the exact filtered view | 4.1 | cc:done [88b981b] |
| 6.2 | About page: dataset description, domain taxonomy, refresh cadence, link to the documentation PDF [tdd:skip:content-only] | `/about/` exports and is linked from the header | 2.2 | cc:done [88b981b] |
| 6.3 | A11y + perf pass: keyboard-only walkthrough of every control, Lighthouse a11y ≥ 95, first-load transfer verified to contain no abstract bytes [tdd:skip:audit-task] | Lighthouse a11y ≥ 95; Network panel confirms 0 requests to `data/abstracts/` on first paint | Phase 5 | cc:done [06c9423] |
| 6.4 | Evaluate the Next 16 bump. Next 15.5.23 carries 3 high advisories via bundled `postcss` and optional `sharp`; both are build-time-only and unreachable in a static export with `images.unoptimized` (no image optimizer, no attacker-controlled CSS), so this is hygiene, not exposure. Bump only if the static-export config survives it [tdd:skip:dependency-bump] | Either `npm audit --prefix web` reports 0 high with a green `npm run build --prefix web`, or a one-line note in the README records the accepted risk and why | Phase 5 | cc:done [06c9423] |

---

## Phase 7: Post-launch UI fixes

Raised after the first deployment (2026-08-11), from viewing the live site.

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 7.1 | Restore the Plotly mode bar (PNG download, zoom, autoscale). It was removed in 6.3 because its buttons were focusable inside an `aria-hidden` subtree; `.modebar-container` turns out to be a **child** of `.svg-container`, so hide the sibling `svg.main-svg` graphics individually and leave the mode bar exposed and named [tdd:required] | Mode bar visible on both charts with a working PNG download; Lighthouse accessibility stays at 100 with `aria-hidden-focus` passing; every mode-bar button has an accessible name | - | cc:done [5c5006b] |
| 7.2 | Widen the page container from `92rem` to `108rem` so 1080p desktops use the available width [tdd:skip:layout-only] | At a 1920px viewport the content spans ~1728px with balanced gutters; the layout is unchanged at ≤1472px | - | cc:done [5c5006b] |
| 7.3 | Make the abstract modal opaque — the glass surface let the page behind it show through and made the abstract text hard to read [tdd:skip:css-only] | The dialog paints a fully opaque `--card` background in both themes; no page content is visible through it; backdrop darkened | - | cc:done [5c5006b] |
| 7.4 | Point `NEXT_PUBLIC_SITE_URL` and the docs at the canonical origin. The site serves from `software.nbdc-datahub.org/abcd-publications/`; the github.io URL redirects there, so `og:url` currently advertises a redirecting URL [tdd:skip:config-only] | `og:url` on the deployed page equals the canonical origin; README and spec name it | - | cc:done [5c5006b] |

## Outstanding

- **5.3** — the CI failure-path proof is still unexercised. The happy path is now proven (the
  first push deployed successfully), but no run has yet been made to fail. The local
  equivalent is verified: renaming a column in `data/portfolio.csv` makes `npm run prep` exit
  1 with `column 17 must be "Altmetric.Attention.Score", found "Altmetric.Score"`, and the
  workflow runs `prep` before `build`, so nothing would be published. Proving it end-to-end
  needs one throwaway branch with a deliberately broken CSV.

## Planning record — Phase 9 (multi-study, 2026-09-09)

- `team_validation_mode`: `manual-pass` — sub-agents not used (standing session instruction:
  do not call the Agent tool unless requested). Product / Architecture / Security / QA /
  Skeptic were evaluated individually; findings are folded into the DoDs above.
- Skeptic findings that changed the plan: (a) `URL` stops being unique the moment a paper
  uses both ABCD and HBCD data — it is the selection and export key, so 9.6 moves row
  identity to `<study>:<URL>` and 9.3 warns instead of failing; (b) a header-only HBCD file
  hits the existing `rows.length === 0` hard failure, so 9.3 makes emptiness a per-study
  allowance with a combined-set floor; (c) if HBCD later ships a different domain taxonomy
  the shared bitmask silently misaligns, so 9.3 fails the build by name instead.
- Architecture: prep concatenates studies in `STUDIES` declaration order, because row index
  drives shard assignment — a non-deterministic merge would reshuffle every abstract shard
  on each build and blow the browser cache.
- QA: the repo has no component-test harness (happy-dom is installed, `@testing-library/react`
  is not), so UI tasks carry `[tdd:skip:no-component-test-harness]` and every decidable rule
  is pushed into the pure modules (`filter.ts`, `selection.ts`, `data.ts`) where it is tested.
  Adding RTL is Optional, not Required — it is not a prerequisite for this phase.
- Security: no new inputs, no secrets, no network surface. Both CSVs are public data committed
  to the repo; the only credential remains the workflow's built-in `GITHUB_TOKEN`.
- Lint/formatter baseline: Biome already configured — no setup task needed.
- Wheel-reinvention check: the study filter reuses the existing domain-bitmask machinery
  rather than introducing a second filtering idiom; the banner reuses `glass-card` tokens.
- Deliberately out of scope: renaming the GitHub repo (`abcd-publications`) — later done in
  Phase 10 — per-study domain taxonomies, and splitting the charts by study.

## Planning record

- `team_validation_mode`: `manual-pass` — sub-agents not used (session instruction: do not
  call the Agent tool unless requested). Product / Architecture / Security / QA / Skeptic
  were evaluated individually; findings are folded into the spec and the DoDs above.
- Wheel-reinvention check: `abcd-ror` at `/home/lz/Desktop/lz100/website/abcd-ror` already
  solves static export + basePath + Plotly-partial-bundle + gh-pages publish + Biome/Vitest
  baseline. Phases 0 and 5 reuse its config rather than re-deriving it.
- Lint/formatter baseline: none in this repo today → task 0.3 establishes Biome + Vitest
  before any implementation task.
- Security: no secrets, no auth, no user data. The only credential is the workflow's
  built-in `GITHUB_TOKEN`. All published data is already public. `.env` was not read.
- Skeptic notes carried into the spec: (a) the 4 MB payload problem is really a 3.2 MB
  *abstract* problem — measured, hence the shard split; (b) a future CSV with a renamed or
  dropped column is the most likely way this breaks — hence the hard validation gate at 1.1
  and the failure-path proof at 5.2; (c) `URL` is assumed unique and is the selection key —
  if a future export duplicates it, selection and "download selected" silently over-select,
  so 1.1 should also warn on duplicate URLs.

## Phase 8: Move to a dedicated domain

The site gets its own hostname, `pubs.nbdc-datahub.org`, instead of living as a project page
under `software.nbdc-datahub.org/abcd-publications/`.

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 8.1 | Serve from `https://pubs.nbdc-datahub.org/`: add `web/public/CNAME`, set `NEXT_PUBLIC_BASE_PATH=''` and `NEXT_PUBLIC_SITE_URL=https://pubs.nbdc-datahub.org` in the deploy workflow, and retarget README + spec at the new origin [tdd:skip:config-only] | `web/out/CNAME` contains the hostname; built HTML references `/_next/...` and `/data/...` with no `/abcd-publications` prefix; `og:url` is the new origin; README and spec name it | - | cc:done [ba79221] |

## Phase 9: Multi-study support (NBDC)

Requested 2026-09-09. The site broadens from one study to the NBDC portfolio: ABCD today,
HBCD once its data collection finishes. Everything ABCD-specific in the *chrome* becomes
NBDC; "ABCD" survives only where it genuinely names the ABCD Study.

The governing constraint is that **HBCD ships empty**: `data/portfolio_hbcd.csv` is a
header-only placeholder, so every task below must behave correctly with a zero-row study.

Contract: [spec.md](spec.md) §3 (per-study inputs) and §4 (study filter, study column,
banner). Task 9.1 lands that contract before any code depends on it.

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 9.1 | Rewrite the product contract for multiple studies: spec.md §1 purpose (NBDC portfolio, not ABCD alone), §3.1 per-study source files and the 46-column-per-study / 47-column-export schema, §3.2 `studies[]` + `cols.study[]` in `index.json`, §3.4 the per-study republish workflow, §4.1 study selector, §4.3 Study column, §4.5 the HBCD banner. Record the three data-contract decisions verbatim: **no column name is study-specific** — both source files share one identical 46-column contract in which the membership flag is `Study.member` (the R export's `ABCD.member` is renamed by the operator before committing), exports prepend a derived `Study` column for 47 total, and row identity becomes `<study>:<URL>` [tdd:skip:docs-only] | spec.md names both source CSVs, states that the 46-column contract is identical across studies with no study-specific name, states the export column count as 47 with `Study` first, defines `Study.member`, defines `<study>:<URL>` as the selection/export key, states that an individual study file MAY have zero rows while the combined set MUST NOT, and tells the operator to rename `ABCD.member` to `Study.member` on each new R export | - | cc:done [0be9113] |
| 9.2 | Per-study data model. Add `STUDIES` (`abcd`/`hbcd`, with label + full study name) to `web/lib/data.ts`; rename `ABCD.member` to `Study.member` in `COLUMNS` **and in the committed ABCD CSV header**; `EXPORT_COLUMNS` = derived `Study` + the 46. Prep also emits `web/public/data/studies.json` (id, label, name, rowCount, lastUpdated) so the banner and About page can be rendered at build time instead of after a client fetch. Index gains `studies: string[]` and `cols.study: number[]`. `git mv data/portfolio.csv data/portfolio_abcd.csv`; add header-only `data/portfolio_hbcd.csv`; move `data/portfolio.meta.json` to per-study `{"studies":{"abcd":{"lastUpdated":"2026-07-06"},"hbcd":{"lastUpdated":null}}}`. `scripts/prep.ts` reads every study in `STUDIES` declaration order and concatenates ABCD-then-HBCD so row indexes and shard assignment stay deterministic [tdd:required] | `npm run prep` reports 1,848 ABCD + 0 HBCD rows; `data/portfolio_abcd.csv` column 34 reads `Study.member`; `index.json` carries `studies` and a `cols.study` of length 1,848; `studies.json` lists both studies with their row counts; encode→decode reproduces every source row exactly; `buildExportRows` emits 47 columns with `Study` first and `Study.member` at position 35; `index.json` stays under the 350 KB gzipped budget | 9.1 | cc:done [63dba3d] |
| 9.3 | Study-aware validation gate in `scripts/validate.ts`. Both study files are validated against the same 46-column header, so a divergent HBCD taxonomy fails on the header check itself rather than silently misaligning the bitmask; a study file with a header but **zero rows** is valid, while an empty *combined* set still fails; `URL` stays unique within a study, and a URL appearing in two studies emits a build **warning** naming both, not a failure — a paper using both datasets is legitimate and `<study>:<URL>` keeps it addressable [tdd:required] | Tests cover: header-only HBCD file passes; all-studies-empty fails; renamed/dropped column fails by name; a leftover `ABCD.member` header fails with a message naming `Study.member`; `Study.member` outside `{yes,no}` fails; divergent domain taxonomy fails; cross-study duplicate URL warns and still builds | 9.2 | cc:done [63dba3d] |
| 9.4 | Study filter in the engine. `FilterState.studies` as a bitmask over `STUDIES` (mirroring the domain bitmask), defaulting to **all studies selected**; `filterRows` honours it; `defaultFilter`/`isDefaultFilter` account for it so "Clear All Filters" restores both studies; `url-state.ts` round-trips `?studies=abcd,hbcd` and omits the param at the default [tdd:required] | Tests cover: default selects both; deselecting HBCD is a no-op today (0 rows) while deselecting ABCD yields 0 rows; deselecting both yields 0 rows; `toQuery`→`fromQuery` round-trips; an unknown study name in the query is ignored rather than throwing | 9.2 | cc:done [b127bf6] |
| 9.5 | Study selector as the **first** control in the filter rail, above Research Domain(s). Checkbox group legend "Study", options "ABCD" and "HBCD", both checked by default, each labelled with its full study name for screen readers. Reuses the existing "nothing can match" hint when both are unchecked [tdd:skip:no-component-test-harness] | The study fieldset is the first child of the rail panel in DOM order, both boxes checked on first load, keyboard-operable with a visible focus ring, and unchecking both shows the hint; Lighthouse accessibility stays at 100 | 9.4 | cc:done [dbc4795] |
| 9.6 | Study column as the first **data** column in the table (immediately after the select checkbox, which is a control rather than data), sortable, rendering the study label. Switch row identity from `URL` to `<study>:<URL>` across `selection.ts`, `PubTable` (`getRowId`), `Dashboard` and `DownloadPanel`, so two studies citing the same paper stay separately selectable [tdd:required] | Study is the first column after the select box and sorts; `selection.ts` tests cover the composite key; selecting a row then paginating/searching keeps exactly that row selected; "Download Selected Rows" exports the selected rows and no others | 9.4 | cc:done [f930635] |
| 9.7 | Small banner directly below the navbar: HBCD data is still under collection, so no HBCD publications are listed yet. Rendered **conditionally on the data** — it appears only while the HBCD study has zero rows, so it disappears on its own when real HBCD data lands rather than needing a code change. Non-sticky, so it scrolls away; informational (not `role="alert"`) [tdd:skip:no-component-test-harness] | The banner renders below the header with today's data and names HBCD; a fixture with a non-zero HBCD row count renders no banner; it does not overlap the sticky header and does not appear in print output | 9.2 | cc:done [55eb074] |
| 9.8 | ABCD → NBDC sweep across chrome, metadata and artifacts. `<h1>` becomes "Publications Using NBDC Data"; header wordmark "NBDC·Publications"; layout `SITE`/`DESC`/`applicationName`/title template; the YearChart member legend loses its ABCD prefix; export filenames `abcd-pubs_*` → `nbdc-pubs_*` (filtered/unfiltered/search/selected); documentation moves to per-study `data/docs/<study>_data-document.pdf`, prep copies only those that exist and the download panel renders one labelled link per available doc. "ABCD" is kept wherever it names the ABCD Study itself [tdd:required] | No user-visible "ABCD" remains except as the name of the ABCD Study; `exportFileName` tests assert the `nbdc-pubs_` prefix; the four download buttons and the ABCD documentation link all resolve to files that exist under `web/out/downloads/`; `og:title` reads "Publications Using NBDC Data" | 9.2 | cc:done [cd18e1e] |
| 9.9 | Operator and reader docs. README: the republish workflow now names `data/portfolio_abcd.csv` / `data/portfolio_hbcd.csv`, the per-study meta file, the per-study documentation PDFs, and how to add a third study. About page: NBDC portfolio framing, both studies with their full names, HBCD's under-collection status, and the shared domain taxonomy [tdd:skip:docs-only] | README states, in order, the exact steps to publish new data for one study without touching the other, and the steps to add a study; the About page names both studies and no longer implies the catalog is ABCD-only | 9.3, 9.5, 9.6, 9.7, 9.8 | cc:done [73c2e4d] |

## Phase 10: Rename the repository

Requested 2026-09-09. Phase 9 left the repo called `abcd-publications` while the product
became NBDC-wide; this closes that gap. `nbdc-datahub/abcd-publications` →
`nbdc-datahub/nbdc-publications`, local checkout included.

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 10.1 | Rename the repo on GitHub and locally, and retire the old name from every place that names *this* repository: npm package names and both lockfiles, the README clone command, the spec `Repo:` line, and the project-page base-path examples. Leave the two names that are **not** this repo alone — the retired Shiny app at `abcd-study.shinyapps.io/abcd-publications` and the historical `software.nbdc-datahub.org/abcd-publications/` path. Also correct the stale README claim that `NEXT_PUBLIC_BASE_PATH=/abcd-publications` reproduces the deployed URL — production has served from the domain root since Phase 8 [tdd:skip:rename-and-docs] | `gh repo view nbdc-datahub/nbdc-publications` resolves; `git remote -v` points at the new name; `npm ci` succeeds against both renamed lockfiles; all five quality gates pass; the deploy runs green under the new name and `pubs.nbdc-datahub.org` still serves with its custom domain intact; no occurrence of `abcd-publications` remains except the two historical URLs; the local directory is `nbdc-publications` | Phase 9 | cc:done [70a40a8] |

## Phase 11: DSM design guide (`nbdc` brand) and accessibility

Requested 2026-12-07: follow the DSM design guide (`DSMthemes`) with its `nbdc` brand and its
accessibility rules, and keep the gradient accents in the brand's colors. Spec delta: §5 Design.

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 11.1 | Brand tokens in `globals.css` from `nbdc.yml` + `_shared.yml` (light and Nord dark; dark on screen only, so print is always light); Lato + Roboto Mono via `next/font/google` (drop `geist`); gradients from the fill to `--accent-2` (NBDC logo navy `#254290` / `#7FD3CE`); solid cards; the page font in both charts [tdd:skip:css-only] | Both modes use the guide's tokens; every gradient stop ≥ 4.5:1 as text and under the button label; no runtime font request | - | cc:done |
| 11.2 | Accessibility per the guide: 2px solid focus ring in the brand text color everywhere (replaces `.focus-ring`; the slider rings the focused thumb); input borders in the muted ink; table header on the subtle background; the year chart's in-bar counts in an ink with 4.5:1 on their bar; the HBCD notice becomes a named landmark [tdd:skip:a11y-audit] | Org audit (`dsm-gha-a11y_check`, run locally, since the org's workflow cannot run from this org): 0 findings on 5 pages × 2 modes; axe on the loaded dashboard: 0 violations in both modes; no sideways scroll at 320px | 11.1 | cc:done |

## Phase 12: Colors and fonts from DSMthemes

Requested 2026-12-25: take the `nbdc` brand's colors and fonts from the files that DSMthemes has
for web apps, so that a brand change reaches this site at its next deploy. Visitors see one
difference: solid colors instead of gradients (12.4). Spec delta: §5 Design, §6, §7.

| Task | Content | DoD | Depends | Status |
|------|---------|-----|---------|--------|
| 12.1 | `web/dsm-theme/` (the committed copy, left out of Biome) and `npm run theme` (`scripts/update-theme.mjs`: from the tag `v1`, or from `DSMTHEMES_DIR`) [tdd:skip:script-of-the-guide] | `npm run theme` writes the copy from a local folder; a `v1` without the files gives a clear message and leaves the copy as it is | - | cc:done |
| 12.2 | `globals.css` points to `--dsm-*`; fonts from the copy instead of `next/font/google`; `themeColor` and the fallback colors of the charts from `tokens.json` [tdd:required for the fallback colors] | Computed colors of every element, hover and focus state and chart mark are the same as before in both modes; no request to another host; axe finds nothing new on `/` and `/about` | 12.1 | cc:done |
| 12.3 | The deploy updates the copy from `v1` before lint, tests and build; a failed step gives a warning and the site builds with the committed copy. The checkout saves no token, and the two steps that use the network stop after 5 minutes [tdd:skip:ci-config] | The shell step warns and exits 0 without a token, and with a `v1` that lacks the files. Open: the secret `DSM_THEME_APP_SECRET` for this repo, and DSMthemes 1.3.0 | 12.1 | cc:done |
| 12.4 | Solid colors instead of gradients on buttons, the slider's line and brand-colored text, in both modes, as on the other DSM sites and in `abcd-ror` [tdd:skip:css-only] | No gradient but the ambient aura; text ≥ 4.5:1 in both modes; axe finds nothing new | 12.2 | cc:done |
| 12.5 | `layout.tsx` preloads the two font files of the first screen (Lato regular and bold, Latin), which the copy has under fixed names since DSMthemes 1.3.0 [tdd:required] | A test compares the two files with the ones that the theme's CSS loads, and fails when a name changes; no font is loaded twice; at 1.6 Mbit/s another font shows for a shorter time than before | 12.2 | cc:done |
| 12.6 | A test of the color pairs that this site uses, in both modes, with the values of `tokens.json`. It found the ambient aura: its two lights added up, and took muted text and links down to 4.4:1 on phones. So the page has one color [tdd:required] | Text ≥ 4.5:1; focus ring, input borders and bars ≥ 3:1; no gradient in `globals.css`; the pixels behind all text outside the charts on `/` and `/about` at 320, 390 and 1280 px give ≥ 4.5:1 in both modes | 12.4 | cc:done |
| 12.7 | Solid fills in both charts instead of hatching. Plotly left the gray out behind the hatching, so the counts in "No study member author" stood on its lines: 2.6:1 in light mode, 1.6:1 in dark mode. The gray bars have a line of 1 px; the dark gray is the brand's line color, for 3:1 to the teal bars. The test also covers the button under the mouse and the call that preloads the fonts [tdd:required] | The pixels behind all text on `/` and `/about`, now with the charts, also with a domain selected, at 320, 390, 768 and 1280 px give ≥ 4.5:1 in both modes; the two fills have 3:1 to each other; the legend shows the same; no `pattern` in the charts | 12.6 | cc:done |
| 12.8 | "Publications by Year": no gray line where a year has no publications of that kind (the line of 12.7 made Plotly draw bars of height 0), and no count too small to read. Plotly's `uniformtext` hides a count below 11 px (10 px in narrow bars) by its size on the screen, so a zoom shows it. When a year has less than 38 px, the counts may turn, the gap is smaller and the totals have 11 px. Another width of the window keeps a zoom and what the legend hides. Known limit: at 320 px, only the totals show in Firefox, and in all browsers from the tenth year on [tdd:required] | At 320, 390, 768 and 1280 px, with all publications, one year, three years, one domain, and one kind of author: each count in a bar has ≥ 10 px, no bar of height 0 has a line, no total touches a bar, all chart text ≥ 4.5:1; a test fails for a count of 0 | 12.7 | cc:done |
