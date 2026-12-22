# Campus Lumen · V2 research workspace

## 1. Visual Theme & Atmosphere

A quiet white reading surface with a low-contrast navigation rail. Open to
one question. Bring context in beside the answer when the reader needs it.
The open blue compass is the recognizable element. The product is for
university students across subject areas.

## 2. Color

Paper #FFFFFF, navigation #F7F8FA, ink #1C2331, secondary #596575, fine
rules #E3E7ED. Preserve the original #0969DA compass and use a darker
blue #075DC5 for primary controls, links, keyboard focus and active
references. Pale blue indicates selection. Reserve warning and error
colors for genuine uncertainty or failure. Always include text.

## 3. Typography

Use the system sans-serif stack with PingFang SC, Microsoft YaHei and
Noto Sans CJK SC. Normal tracking. Use 14 px navigation, 13 px metadata,
16 px reading text, 20–24 px article headings and one 28–32 px home prompt.
Keep article line height near 1.8. Use the local serif stack for original
source text at 16 px and 1.85 leading. Wrap long and multilingual content.

## 4. Spacing & Grid

Use 4 and 8 px increments. Reference shell width 256 px with 8 px rail inset.
Cap the question surface at 768 px including its breathing space. Keep text
near 38–44 em. Use a narrow inspector for secondary controls. No page-wide
horizontal scroll. Give only tables and source excerpts their own scroll.

## 5. Layout & Composition

The home view presents one open question, compact entry actions and three
real examples. Recent work appears only when real data exists. In a task,
put the proposed focus and next useful action together. Reveal requirements,
saved sources, comparisons and generated work on demand. The reader gives
the most width to the answer, with source selection and follow-up within
reach. At narrow widths, show one reading pane at a time. Use drawers for
the two workspace side panels and full-height dialogs for source selection.

The right pane is for context, not the complete workflow. Use four fixed
tabs over a single scrolling list. The task question, background, essential
conditions, preferences, requested facts and unresolved items have different
meanings. Show only present groups. The current selection is shared between
sources, reading and comparison. Keep one short property editor active.
Full conversations, matrices, provenance and output content expand outside
the supporting pane. Progress management belongs in its own menu.

A project switcher anchors the rail. Recent research sits below its main
actions. The question surface retains the #42 visual language. A reviewable
plan, progress and cited result live with the conversation. Source, file
and interest lists use the existing document rows and MUI dialogs.

For #61 keep the three prompt cards and all permanent composer actions.
Remove the extra heading and card subtitles. Reserve quieter text for context
that changes an action. Group quota and logout. Only secondary research
parameters collapse. Show the actual outgoing scope and limits before approval.

For comparisons, size the matrix to the actual reading pane. In a narrow
two-subject view, use the Mac comparison structure. Put the left-aligned
dimension above a single fine rule and two equally wide values. Keep
footnote references small on screen and easy to tap.
With more subjects in a narrow pane, keep related values together under
one dimension and put each subject name next to its value. Preserve body
type size, inline citations and the full text.

## 6. Components

Keep V2 React, Material UI and shared theme overrides. Use flat lists,
ordinary text buttons, compact toolbars and inline source links. Use a
single moderate radius on the composer. Keep ordinary controls at 6–8 px.
Use checkboxes for selection, normal links for original web pages and
buttons for local actions. Keep native table semantics, sticky labels,
expandable comparison, status text and accessible horizontal scrolling.

Review research scope in the existing dialog. Keep optional directory selection
clearable, show only active rounds, and place the exact outgoing limits directly
above confirmation. Distinguish a paper record from full-text evidence.

Keep manual sources in the rail. In the existing full-width small dialog,
use a flat tab pair to separate public capture from ephemeral personal results.
Use plain text for progress and reading scope.

Use the rail for saved methods. Keep guided questions in the existing needs dialog. Show only the current question group and the editable summary.

## 7. Motion & Interaction

Use a visible focus ring and respect reduced motion. Keep focus in modal
surfaces and return it to the trigger. No model call on opening a reader or
restoring local state. Enter submits only outside input-method composition.
Do not hide a pending selection, unsaved work or a failed request. No
automatic retrieval. Review exactly what goes out before searching.

## 8. Voice & Brand

Use the unchanged [open compass](../../../public/campus-lumen-mark.svg)
from the owner in navigation, home, browser favicon and future presentation
materials. Preserve its proportions and clear area. An adjacent text name
makes the image decorative. Show Campus Lumen as an independent service.
Use the document typography and restraint discussed in ustc-vis. No school
marks, official lockups, institutional palette or copied V1 implementation.

Use short Chinese labels that tell students what will happen. Name the
source, scope, evidence and missing facts at the point of use. Hide
implementation detail behind an explicit disclosure.

For general-purpose features, describe the action, what the feature can do,
and any consequences that affect the user's decision. Leave the purpose,
domain and intent to the user. Keep internal category labels out of helper text.

## 9. Anti-patterns

No slogan above the question, duplicated title, fictional account, sample
activity, sparkle icon, gradients, outer frame around every section, repeated
chip rows, decorative shadows, fake progress or permanently visible setup
manuals. Do not present the summer research case as the product definition.
Never suppress a conflict, an unconfirmed suggestion, an external request
or the distinction between saved public snapshots and live search.
