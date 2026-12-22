# Sprint 4 implementation handoff

Read CONTEXT.md, this directory's DESIGN.md and design-contract.md,
then src/theme.ts and src/App.tsx. The shared open compass lives at
public/campus-lumen-mark.svg. Use it without edits. No other V1 asset,
layout or code belongs here.

Begin with the measured Morphic shell and a data-free browser pass.
Check the 256 px rail, 768 px input, 24 px reference corners and mobile
insets before adapting them. Preserve the V2 MUI runtime. Build and
review the question surface, source selector and reader before applying
the same type, spacing, control hierarchy and disclosure to the other
views. Keep the source viewer's serif text and exact version highlight.

A student should be able to read an answer without learning a pipeline.
The initial screen must permit a question, a public search and a choice
of existing material. Confirm outbound text, never silently send notes
and keep previous work accessible. Measure desktop (1440×900), tablet
(1015 px) and phone (390×844) in Chromium. Check visible focus, drawer
return, keyboard controls, no page overflow and no stuck scroll area.
Use public, local, synthetic and live labels truthfully. Keep review
captures outside the repository.

## Browser evidence for #42

An isolated, data-free Morphic geometry check measured 256/288 px rails
and 768/358 px question surfaces on desktop and phone. The first adapted
pass exposed wrapping toolbar labels at 320 px. Hiding nonessential icons
at the smallest width kept the text. The integrated home, picker and
reader then used the real local library and live model on the public
library page. A reading request and follow-up, quote check, save and
reopen succeeded. No student participant was involved.

Saved public opportunity results were separately restored in an isolated
profile with outgoing POSTs intercepted. The original selection, review,
comparison and exact citation were inspected in desktop and phone layouts.
That is a replay of saved results, not another external discovery run.

For the right pane, reproduce Open Notebook's vertical source and note
layout first. Test the left/right split, single scroll region and mobile
drawer, then use flat Campus Lumen property rows. Check the long task,
several sources, generated outputs, a clean browser and inline editing
with touch and keyboard. Do not silently move old confirmed preferences.

For #46–48, verify the Morphic rail and input in isolation, then extend the
existing project styles. Check new, ongoing, interrupted and reopened states
in Chromium. Use real public topics and synthetic private files. Confirm no
campus documents or private files leave their intended context and no
external request starts on refresh.

Reuse the research plan dialog for #52. Keep the existing desktop width and
full-screen phone layout, a searchable optional starting page, editable public
queries, and one review action. Show the recipient beside each new scope.
Check the original citations after saving and reopening a six-source report.

For #54 retain the CampusDialog/ProjectFiles geometry, mobile full-screen mode,
fixed footer and keyboard focus return. Verify the public and personal actions
use different labels and that neither pre-fills personal content.

For #58 and #57 keep the trial login standalone and the workspace shared. Verify
account switches, mobile quota controls, a method run from a fresh conversation,
and a route back to direct study without answering follow-up questions.

#61 keeps the question cards and four persistent input actions. Check the current project, saved work,
recent tasks and menu focus first. Reuse the measured sidebar and composer
shell. Verify 320, 390, 1015 and 1440 px, including a real trial build with
isolated accounts. No interaction should trigger hidden outbound requests.


### Comparison reader

Use the existing MUI table and citation buttons in DecisionTable. At a
390 px viewport use about 341 px for the two-column Mac layout. Compare localStorage
and sessionStorage under each full-width dimension with no horizontal
scroll. Test the available pane independently of the viewport, including
the expanded reader, four long names, mixed languages and missing evidence.
Keep citations beside the relevant text and return focus after verification.
