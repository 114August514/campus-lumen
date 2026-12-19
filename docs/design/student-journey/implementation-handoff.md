# Student journey handoff

Read DESIGN.md, design-contract.md, V2 AGENTS.md, ADRs 0003 and 0009,
src/theme.ts, src/OpportunityWorkspace.tsx and src/ComparisonWorkspace.tsx.

First prove a data-free Open Notebook reference shell in an isolated
preview. Desktop uses 24 px insets and gaps, two one-third columns plus
flexible chat. Narrow uses three tabs and one mounted work surface.
Then adapt the proportions for a readable center. Preserve the existing
theme and installed React, MUI and Vite stack. No product imagery is needed.

Connect the same reader to both comparison dialogs. Render an immutable,
dated evidence set with scoped claims, uncertainty and actions. Use the
current snapshot reader. Make local save and download explicit, protect
unfinished work and never send private notes in a question.

Inspect 1440×900, 1015 px and 390×844. Test loading, errors, partial results,
changed conditions and reopening a saved brief. Exercise the student journey
in a browser and distinguish synthetic, public and student observations.

## Structural preview checked

The isolated, data-free Chromium reference pass used the upstream
`p-6`, `gap-6`, `basis-1/3` twice and flexible final column. At 1440×900
the three panels measured 464, 464 and 416 px, with 24 px gaps. At 1015
and 390 px each tab exposed one full-width surface with no page overflow.
The initial preview collapsed to its content height. A viewport-bound
parent corrected it. The adapted reader keeps the same hierarchy and
moves extra width to the reading pane so quotations stay legible.

## Decision table

Use TableContainer, Table, TableHead, TableBody, TableRow and TableCell.
Validate the reference geometry with a data-free table first. Verify left-to-right
comparison and keyboard horizontal scrolling at 390 px. Ensure a citation
opens its own snapshot, including from expanded mode. Use the screenshot
references in the contract, not a generic dashboard grid.

## Open questions

Reproduce the Morphic question surface in isolation and inspect it before
adapting to the app. Use the V2 theme, one obvious question input, clear
choices for searching versus using selected sources, and a compact scope
confirmation. Reuse the current reference reader for different result types.
Do not force the comparison matrix or an action plan into a direct answer.
