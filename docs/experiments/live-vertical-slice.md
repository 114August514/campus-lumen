# Live vertical-slice verification — 2026-12-17

This is an operator-selected engineering smoke test, not a model leaderboard,
an independently adjudicated relevance benchmark, or a user usability study.

The [runner](../../scripts/live-vertical-slice.ts) uses authorized search and model services. Check the [local configuration](../operations/development.md#按需启用服务) and outbound budget before running.

```sh
bun run experiment:vertical-slice
# Optional: one scenario (research, internship, competition)
bun run experiment:vertical-slice research
```

The runner starts an isolated loopback Hono service with a temporary public
snapshot store. It proposes intent, uses an explicitly operator-confirmed
fixture requirement (never auto-confirms AI suggestions), performs direct
discovery, selects up to two results from predeclared institutional domains,
acquires text, persists immutable snapshots, extracts claims, reopens the
saved versions and compares each against the confirmed requirement. It checks
exact quote offsets for extraction and comparison. Reports are kept locally
under the ignored data/captures directory. Search expansion stays disabled
until its value is manually adjudicated; the original-query result budget is
now protected by regression tests.

## Observed results

| Model | Research | Internship | Competition |
| --- | --- | --- | --- |
| Qwen3.8-Flash | partial: no source completed both model stages | intent HTTP 502 | partial: extraction failures |
| Qwen4-Max | 2/2 sources completed, 42.3 s | 2/2, 46.5 s | 2/2, 38.7 s |

The second run retrieved 15 search results, selected and saved six sources,
completed six extractions and six comparisons, and attached exact quotations
to all 60 extracted claim proposals; no unanchored proposals. Exa search
and contents charges were $0.027 in total for that run, excluding model
credits. The source selection and model outputs are not semantic ground truth.
The two runs used independently retrieved sources, so do not interpret them
as a controlled model comparison.

Representative selected public pages:

- [USTC 2026 undergraduate research notice](https://www.teach.ustc.edu.cn/notice/notice-teaching/20163.html)
- [CERN technical studentship](https://careers.cern/programmes/technical-studentship/)
- [USTC 2025 mathematical modeling competition notice](https://math.ustc.edu.cn/_t1477/2025/0711/c18650a691013/page.htm)

Historical notices are deliberately allowed in this contract smoke test;
they are not claimed to be current openings. Source authority, temporal
applicability, semantic entailment and candidate relevance need human
adjudication. This experiment treated one source document as a candidate. See [opportunity resolution](opportunity-resolution.md) for the subsequent multi-source workflow.

The development configuration at the time moved to Qwen4-Max
(`qoder-cn/qmodel_latest`) based on this smoke test and prior synthetic
evidence. Flash failures remain visible; no automatic retries or silent
model substitution are introduced.

## Browser verification

Playwright exercises task start, explicit requirement confirmation,
task-goal discovery, batch acquisition, retained failed-extraction snapshot,
retry, preselected comparison candidates, and checkpoint save using
deterministic API fixtures. Real provider verification and browser regression
are separate. User simulation and real-user validation remain outstanding.
