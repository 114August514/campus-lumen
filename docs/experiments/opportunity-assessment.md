# Scoped assessment — Sprint 2.3

This check used the mention-level scope from [ADR 0008](../adr/0008-scoped-assessment.md). For the subsequent change in interpretation, see [ADR 0009](../adr/0009-semantic-assessment.md).

## Saved-snapshot check with the configured model

Two separate requests used rows 1 and 3 of the public Westlake extract
beginning `04577105`. The test conditions concerned summer 2027, an AI or
machine-learning topic, named supervision and an explicit preference for
a computer science background. Both requests returned proposed matches for
the topic and supervisor. The first cited its requirements cell for the
background preference. The third left it unknown, consistent with that
cell being blank. The year remained unknown on both rows because neither
contained participation dates. The document title belongs to the
historical 2026 listing and is not evidence of a 2027 opening.

The requests completed in approximately 3.6 and 4.6 seconds in this one
run. The test used no additional Exa requests. It measures one provider
run against saved text. It cannot establish semantic accuracy, live
availability, costs or user benefit.

## Regression boundaries

[Synthetic tests](../../tests/opportunity-assessment.test.ts) cover cross-row and cross-version substitutions, widening
a prose scope, missing and duplicate answers, incomplete citations, source
disagreement, cancellation, grouped retry, invalidation and explicit
checkpoint restore. Browser fixtures exercise separate earlier and later
answers, reader navigation and per-condition retries. Retry never depends
on an unconfirmed requirement or an automatic exclusion.
