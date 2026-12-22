# Sprint 2.5 assessment checks

2026-12-18 · [Decision 0009](../adr/0009-semantic-assessment.md) · #33

The application uses the existing model via the AI SDK and Zod, with no
search requests during these checks. The model interprets meaning. Code
validates a closed evidence set, relation, applicability and support for
adverse claims. The unit fixtures now inject semantic records, including
previously grounded results in outage tests. Their assertions check the
contract. They cannot demonstrate model accuracy. Old outcomes were also
tested through the live model where semantic interpretation is required.

## Reproduce

Start with the [local checks](../operations/development.md#验证). The [semantic test runner](../../experiments/semantic-assessment/live.test.ts) uses the following opt-in modes.

```sh
# Explicit opt-in to configured model calls on synthetic material
CAMPUS_LUMEN_SEMANTICS=regression bun run experiment:semantics
CAMPUS_LUMEN_SEMANTICS=holdout bun run experiment:semantics
```

For the public cases, use the [pinned inputs](opportunity-acceptance.md#inputs) and [live or offline run modes](opportunity-acceptance.md#run).
Recordings under the ignored capture directory store the model ID, prompt
contract hash and generation settings. There is no model credential in
these files. Outputs may vary, even for unchanged prompts.

## What was checked

- **Evidence integrity.** The complete public table yielded 55 positions
  and 358 exact spans. The truncated snapshot yielded 49 complete rows and
  317 spans, with one row held for verification. Rejected citations,
  differently scoped inputs, duplicate answers, missing snapshots and
  unfinished text windows are covered by synthetic tests.
- **Known semantic cases.** The first prompt passed 29 of 31 scoped checks.
  A second version still passed 29, with a different pair of mistakes.
  The main failure was treating a named group as an exhaustive list.
  The first run also missed a waiver and the source comparison failed
  near its timeout. The final contract requires a cited contradiction
  against the exact condition. It passed 31 of 31 checks and all four
  source and extraction tests in one 19-case run (181 seconds). The
  evaluator checks both the raw status and the returned status.
- **Independent synthetic holdout.** The implementation and prompts were
  frozen at `7d96b24` before a separate reviewer authored six cases without
  viewing the code or prompts. The original file digest is
  `9d2ecd64b149b9f2c7db39a2870267cd9604afb6448eb840014a39f4e0867860`.
  All 18 scoped decisions passed in 75.59 seconds. The cases cover
  a scholarship, exchange, graduate admission, rental, consumer product
  and local service. Only the inputs, not the expected labels, went to the
  model. This small set is now public regression material. It is not an
  independent human benchmark or a measure of student benefit.
- **Public run.** The first new-contract run lost a competition extraction
  for an undiagnosed reason. Reusing 11 exact prior inputs and making 2
  new calls passed all 17 checks. On the frozen version 13 calls took
  80.709 seconds, including a 30-second timeout on one position. The other
  seven results remained visible. The mixed run reused 12 responses and
  made one new call in 12.504 seconds. All 17 checks and the subsequent
  offline replay passed. The fresh run alone did not pass all checks.
  Chromium also passed both opt-in public cases, including each source's
  actual range and highlight. Model credit cost was unavailable.
- **Student value.** These are engineering and operator checks. No ordinary
  student's unassisted task completion has yet been observed.

## Recovery and limitations

If no model or matching prior interpretation exists, plain prose alone
cannot establish an offline semantic verdict. The API explicitly reports
unavailability. During a failed comparison refresh the browser preserves
the previous unchanged conditions for the same version. Explicit retries
keep valid prior results. An invalid negative proof is retryable. A valid
uncertain interpretation remains unknown. Cold-start model outages are a
real loss of capability relative to the earlier rule-based warnings.

The review identified conservative identity handling and the historical
name of a time-warning code as follow-ups. A model can return a consistent
but incorrect interpretation even with exact citations. Read the source
before acting. No rule automatically excludes a candidate.
