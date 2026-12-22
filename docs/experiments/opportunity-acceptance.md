# Public opportunity acceptance — Sprint 2.4

Engineering checks on 2026-12-18, refs #29, #7 and #5. These are operator-selected
cases with manually chosen conditions and expected statuses. No student trial,
independent adjudication, search recall or provider quality estimate is implied.

The results describe the original runs. [ADR 0009](../adr/0009-semantic-assessment.md) later superseded the text expansion rule tested here. The [current semantic checks](semantic-assessment.md) have a separate evaluation scope.

## Inputs

The [manifest](../../experiments/opportunity-workflow/versions.ts) pins full
version identifiers. Matching a title alone is insufficient. Source text,
model outputs, receipts and screenshots stay in the ignored capture tree.
The original provider capture and an independently extracted table from
the same PDF are different immutable versions of a single source.

| Case | Public source | Version prefix | Check |
| --- | --- | --- | --- |
| Positions | [Westlake 2026 PDF](https://en.westlake.edu.cn/PDF/2026Summer_Research_Internship_Opportunities.pdf) | `04577105`, `25b0d6bd` | Partial and full versions, 5 extraction requests each |
| Research | [FuSEP](https://fusep.ustc.edu.cn/fusep/) | `381dfb8c` | Fees and local-student uncertainty |
| Historical | [USTC notice](https://www.teach.ustc.edu.cn/notice/notice-teaching/20163.html) | `d0ecb9e4` | Different summer, second-year eligibility |
| Internship | [Technical studentship](https://careers.cern/jobs/tsc-co/) | `c1a02b52` | Study duration at selection |
| Competition | [Organizer](https://ipb.ustc.edu.cn/2026/1209/c27527a762133/page.htm) and [university](https://ustc.edu.cn/info/1360/26244.htm) | `fe4dc32f`, `6253d071` | Manual identity, individual registration and deadline |

## Preparation

Reuse the selected public store and point `CAMPUS_LUMEN_PUBLIC_SNAPSHOTS`
at the earlier public pilot directory containing the pinned internship and
organizer notices. The initial four university and internship snapshots
and the short provider PDF extract are local prerequisites. Do not point
the application at a private corpus. A changed public page requires a new
reviewed version and a new manifest entry.

The following optional operator step prepares the other two inputs.
It uses pdfplumber outside the application because the PDF has wrapped
cells whose boundaries are lost in plain text. No new application runtime
or PDF upload API is involved. The fixture adapter checks the PDF digest
and complete sequence before emitting normalized pipe rows. The preparation
command checks the extracted version, saves it, and retrieves the public
campus announcement only if missing.

```sh
curl -fsS https://en.westlake.edu.cn/PDF/2026Summer_Research_Internship_Opportunities.pdf -o /tmp/westlake.pdf
uv run --no-project --with pdfplumber==0.11.9 experiments/opportunity-workflow/pdf-table.py /tmp/westlake.pdf > /tmp/westlake-table.md
bun experiments/opportunity-workflow/prepare.ts /tmp/westlake-table.md
```

## Run

```sh
# Saved public tables, no network
bun run experiment:opportunities
# Opt in to configured model calls for the frozen public versions
bun run experiment:opportunities --live
# Use the directory name printed by that run, with no model or search calls
bun run experiment:opportunities --replay opportunity-run-XXXXXX
# Opt in to model calls only for missing inputs, preserving the original run
bun run experiment:opportunities --live-missing opportunity-run-XXXXXX
# Separate opt-in real Chromium workflow with configured model
CAMPUS_LUMEN_LIVE_OPPORTUNITIES=1 bun run test:e2e --workers=1 e2e/opportunities.live.spec.ts
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` when using an installed Chromium.
Stop other development servers first so the tests use the intended public
stores. The application defaults to reading the selected store in
`data/captures/selected`. Neither replay nor the regular test suite opts in
to the live cases. Replay uses the local recorded responses keyed by their
exact application inputs. A changed request fails offline replay instead
of silently using an old assessment. `--live-missing` writes a new run,
counts fresh and reused responses separately and can make up to 13 calls
if all inputs have changed. It is a mixed run. Use `--live` for a fresh
provider check, including after prompt or provider changes.

## Recording compatibility

Starting with Sprint 2.5 the run directory stores the prompt contract
hash, model name and generation settings. The provider rejects prior
recordings with a missing or different contract. Replay the original
Sprint 2.4 results at commit `6120750`. For current runs, see
[semantic assessment](semantic-assessment.md).

## Sprint 2.4 outcomes and limits

- The saved 16,000-unit provider extract ends inside row 50. It yielded
  49 candidates and one skipped row, with 25 empty requirements cells.
  Comparing the official ruled cells to the extracted fields exposed a
  displaced title fragment in row 46's count column. The revised parser
  withholds that count, retaining 317 exact spans and 48 assessable positions.
  The earlier [resolution result](opportunity-resolution.md) counted 318
  text matches before this correction. Exact text alone missed the bad column.
- The six-page PDF gave 55 numbered rows and 27 empty requirements cells.
  Pages of 12, 12, 12, 12 and 7 rows preserved 358 exact title, organization
  and field spans in the normalized snapshot. Checked the page 5 and 6 layouts
  against the original. Coordinates address normalized text, not PDF pixels.
- An initial prose run lost three single notices to repeated titles. A
  unique heading now anchors these. All five notices resolved. In the
  integrated run the configured model made 5 resolution and 8 assessment
  calls. The first assessment completed at 43.761 s and the run took 63.221 s
  after the table checks. All 17 expected statuses passed and the saved
  run replayed successfully without model calls. This timing includes the
  fixture's two sequential resolution batches. It is not a user latency
  distribution. A second run with the same 13 calls passed all 17 checks
  in 82.497 s, with a first assessment at 56.143 s. Checks now also require
  the relevant fields and selected supporting phrases, including supervisor,
  background, fees, study duration and registration deadline. Replaying the
  first run passed these stricter checks too before the materials list
  fix below. There were no new Exa calls. Model credit cost was unavailable.
- Another 13-call run left FuSEP local eligibility unknown but failed one
  of the 17 evidence checks. The proposed materials quote stopped at a
  recommendation letter, omitting the next item about a passport. The
  bounded list rule in [ADR 0007](../adr/0007-opportunity-evidence.md)
  recovered this warning. The changed input correctly missed its previous
  assessment in offline replay. A mixed check reused 12 recorded responses
  and requested 1 new assessment. All 17 checks passed, then passed again
  in offline replay of the new recording with zero model calls.
- A separate fresh run after the first list fix passed all 17 checks
  in 42.260 s, with a first completed assessment at 34.845 s. A review
  using synthetic mixed-role and waiver examples found that extending
  every list could wrongly include a different applicant's requirement.
  The rule tested in that run extended only through adjacent unqualified document names.
  Both affected recordings needed one updated assessment each. The first
  two recordings still matched all request inputs without a new call.
- The final end-to-end run used 13 fresh calls, with no reused responses.
  It passed 17 checks on 8 assessed mentions. The first complete assessment
  arrived at 48.184 s and the run took 56.887 s. The final five local
  recordings (three fresh and two mixed) each replayed all 17 checks
  offline. These repeat the same scenarios and are not independent samples.
- The three checked positions retained their own supervisors. Row 1 stated
  a background preference, row 3 had no requirements and row 55 specified
  physical sciences or engineering. Row dates were absent, leaving 2027
  participation unknown. A historical 2026 research notice conflicted with
  2027, and FuSEP eligibility for a local student stayed unresolved. The
  internship study-duration evidence was located at selection time.
- The two competition notices agreed on personal registration and the
  deadline. The operator manually grouped them, kept separate citations,
  and restored both results. An initial browser assertion expected exactly
  two citations. One run produced a third valid reference to submission
  instructions. The browser now opens every result citation, checks its
  version, text range and highlight, and requires individual registration
  evidence from each source. No automatic cross-source recall claim follows.
- A separate live browser check exposed a model treating unmentioned
  preferences as violations on row 55. Added an absence guard and retained
  the test. The browser cases cover explicit review, real model responses,
  the last row's original-text highlight, desktop/mobile layouts, and save
  and restore. Deterministic browser tests separately cover interruption,
  retries and disagreement. There was no human usability test.
