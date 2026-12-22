# 0007 — Scope evidence to an opportunity mention

Accepted for Sprint 2.2, refs #27 and #7. See the [field and citation contract](../../src/opportunity-evidence.ts), [table adapter](../../src/opportunity-table.ts) and [recorded experiments](../experiments/opportunity-resolution.md).

## Decision

A source version can describe several independently selectable opportunities. An
opportunity mention owns a title anchor and a set of named exact excerpts.
Identity proposals, user-confirmed identities and evidence ownership are
separate. A source judgment cannot be attached to a member of a group.

- A recognized pipe table supplies one physical position row per mention.
  Column boundaries supply offsets, even for repeated strings. The parser
  requires an explicit title heading, another recognized heading and a
  delimiter. Repeated headers can vary in case and cell spacing without
  affecting offsets. The parser ignores surrounding prose, including
  page-wide dates.
  Incomplete rows count as skipped. A suspect count column leaves a visible
  candidate pending source correction and blocks assessment. Multiple
  subtopics in one cell remain part of that position.
- For other documents the configured model suggests contiguous excerpts.
  The application verifies them against the bounded input window and drops
  ambiguous or missing fields. For a single non-position notice a unique
  heading can locate a title repeated in the body. Repeated identity
  quotes with no unique location remain unknown. Position fields and
  multi-mention fields are restricted to the title line.
- A single non-position proposal can include excerpts on different lines.
  [Decision 0009](0009-semantic-assessment.md) supersedes list expansion.
  Keep the model's exact excerpt only when it is attributed to the
  opportunity, fits the configured excerpt budget and is uniquely located. Do not
  complete a list or interpret its heading in code. The user must verify
  attribution before evaluation. Text between excerpts stays out of scope.
- Each field carries the source version, exact text and half-open offsets
  in JavaScript UTF-16 code units. Absence means unknown. The organizer and
  period used to suggest identity are separate from the assessment fields.
- Automatic suggestions require exact identity and unambiguous source
  membership. Explicit alias groups require distinct sources, matching kind
  and no contradictory explicit cycles. A year range can include a more
  precise date from another source. Two distinct precise periods remain
  separate. Check literal years and ranges across the title, identity period
  and participation evidence. Distinct free-text period labels stay separate. A broad date range cannot reconcile two
  different specific years. Overlapping academic years are distinct. Restoring
  an earlier checkpoint splits incompatible groups and holds suspicious
  count cells, retaining independent drafts and results with a warning.
  A review concerns its exact member set. Adding a new member cannot
  silently expand prior consent. Undo leaves each piece of evidence on
  its original mention.
- Resolution pages advance over physical rows or snapshot text. Continuing
  adds one version at a time to a browser checkpoint. It does not refresh,
  append to or mutate an immutable version. A cursor is a position in that
  version, not a guarantee of inventory recall.

## Alternatives and limits

Searching the full document for a claim can select the first occurrence in
another row. Asking a model to reconstruct all table rows compounds that
ambiguity with truncation and output limits. Direct extraction of known
columns is deterministic and needs no model. Other layouts still need
interpretation, so the bounded prose path and explicit review remain.

The parser is deliberately conservative about layout. Mixed sources use
only their recognized tables. PDF layout, OCR, unsupported headings, facts
shared across roles and compound positions require further review. Neither
an exact span nor grouping proves semantic truth, freshness or eligibility.
Assessment must re-open the selected public version and recheck the
individual excerpts. Legacy identity-only checkpoints require re-extraction.
