# 0007 — Scope evidence to an opportunity mention

Accepted for Sprint 2.2, refs #27 and #7.

## Decision

A source version can describe several independently selectable opportunities. An
opportunity mention owns a title anchor and a set of named exact excerpts.
Identity proposals, user-confirmed identities and evidence ownership are
separate. A source judgment cannot be attached to a member of a group.

- A recognized pipe table supplies one physical position row per mention.
  Column boundaries supply offsets, even for repeated strings. The parser
  requires an explicit title heading, another recognized heading and a
  delimiter. It ignores surrounding prose, including page-wide dates.
  Incomplete rows count as skipped. A suspect count column leaves a visible
  candidate pending source correction and blocks assessment. A list of subtopics within
  one cell remains part of that position.
- For other documents the configured model suggests contiguous excerpts.
  The application verifies them against the bounded input window and drops
  ambiguous or missing fields. For a single non-position notice a unique
  heading can locate a title repeated in the body. Position fields and multi-mention fields are
  restricted to the title line. A single non-position proposal can include
  excerpts on different lines. Users must review prose attribution before
  assessment. The range from first to last excerpt is never permission to
  use intervening text.
- Each field carries the source version, exact text and half-open offsets
  in JavaScript UTF-16 code units. Absence means unknown. The organizer and
  period used to suggest identity are separate from the assessment fields.
- Automatic suggestions require exact identity and unambiguous source
  membership. Explicit alias groups require distinct sources, matching kind
  and no contradictory explicit cycles. A year range can include a more
  precise date from another source. Two distinct precise periods remain
  separate. Compare years in the title and period together. Distinct
  academic-year ranges remain separate even when they overlap. Restoring
  an earlier checkpoint splits incompatible groups and holds suspicious
  count cells, retaining independent drafts and results with a warning.
  A review concerns its exact member set. Adding a new member cannot silently expand prior consent. Undo leaves
  every piece of evidence on its original mention.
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
