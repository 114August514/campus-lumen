# Student journey design contract

## Job

Help a first-time student go from an expressed need and verified source
excerpts to a readable, locally saved decision brief and a grounded
follow-up. Scope is the existing V2 workspace and the new brief reader.
The first case is undergraduate research. The brief must also work for
internships and competitions.

## Evidence and boundaries

Public product demonstrations were viewed in Chromium on 2026-12-18.
These are official published examples, not a signed-in session. Local
screenshots are kept outside the repository. Do not redistribute them.

| Reference | Confidence | Keep | Change | Do not copy |
| --- | --- | --- | --- | --- |
| [NotebookLM](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-new-features-december-2024/) | observed | Separate source selection, central reading, studio actions, bounded panes | Put the brief at the center and questions at the right | Marks, sample notes, exact branded controls |
| [Gemini Canvas](https://blog.google/products-and-platforms/products/gemini/gemini-collaboration-features/) | observed | Visible context by the composer and explicit action | Show the actual evidence count, scope and missing evidence | Greeting, assets, product copy or simulated answers |
| [Drive Home](https://workspaceupdates.googleblog.com/2023/11/introducing-new-homepage-view-in-google-drive.html) | observed | Compact file rows with dates and actions | Save to this browser and download a portable brief | Account controls, branding and cloud claims |
| [Material canonical layouts](https://m3.material.io/foundations/layout/canonical-layouts) | observed | List-detail distinction, selected item, supporting context | Use V2 dialogs, tabs and original-text reader | Illustration, palette or icons from the demo |
| [Open Notebook](https://github.com/lfnovo/open-notebook/blob/main/frontend/src/app/%28dashboard%29/notebooks/%5Bid%5D/page.tsx) | observed | 24 px inset and gutters, equal source and note bases, flexible chat, three mobile tabs | Use installed MUI primitives and favor the central reading surface | Application code, data clients, branding and account model |
| Existing Campus Lumen at 181c290 | observed | Consent, local checkpoint and snapshot dialog | Replace the dead brief entry and connect comparison results | Placeholder actions in the primary path |
| Independent identity and research-first validation | provided | Existing slate-blue theme and confirmed goals | Apply to a task-specific reader | School logo and implied affiliation |
| Brief centered as primary action | inferred | Use the middle for reading | Test in narrow mode | Unverified claims of usability |

## Direction

Keep one coherent source, brief and question workspace. Begin with the
verified open-source shell. Apply Campus Lumen hierarchy and controls after
the geometry check. Keep the existing task context when opening a source
or returning to change a requirement.

## Risks and checks

Long quotations, incomplete model responses, interrupted requests, old
versions and small browser storage can disrupt the flow. Actual student
comprehension remains unknown. Acceptance requires all of the following.

- Consent and selection are clear, with no silent second search.
- Source and opportunity assessments remain separate.
- Every decision statement exposes its basis or uncertainty.
- A student can read, save, reopen, download, ask and revise on a phone.
- Images and keyboard checks at desktop and narrow widths show visible
  controls, focus return, working scroll and no horizontal overflow.


## Defense extension

The first Chromium pass made users scan a long goal and repeated checks
before they could see a decision. Use the same verified sources and
Open Notebook shell. Put the authorized recommendation, alternatives,
priority actions and suggested searches first in the reading pane.
Keep the complete per-condition record directly below. Opening the brief
shows the authorization screen, with editable background and explicit scope.

The home composer inherits Gemini's centered question and clear action.
Use compact Drive-style rows for examples and existing documents. Remove
unavailable navigation and separate a live task from dated playback. The
replay uses a Material list-detail structure with the same paired reader
and source check as the live UI. A permanent recording label and a visible
date must distinguish replay from a new request. Keep the original data
and the later AI synthesis separately dated. Do not simulate waiting.

## Data Tables rehearsal

| Evidence | Confidence | Keep | Change | Do not copy |
| --- | --- | --- | --- | --- |
| [Google announcement](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-data-tables/) | observed | Build one structured comparison from several sources | Use existing confirmed criteria as a default brief | Branding, examples and export claims |
| [Gemini Notebook walkthrough](https://goodroid.mediadoma.com/how-to-create-a-table-from-sources-in-gemini-notebook) | observed in screenshots | Studio entry, source count, free-text scope, a finished table with linked citations and expanded view | Per-cell references, editable authorized context and explicit fallback | Product names, images, personal notebook data |
| [Material UI table](https://mui.com/material-ui/react-table/#sticky-header) | observed in Chromium | Native table, sticky header, 440 px scroll region, 16 px cells and 14 px text | Keep the row label visible. Read one candidate per column and collapse unsupported cells to unknown | Example values or external site navigation |

The existing three-pane scaffold carries a compact table and an expanded
comparison view. A single model request provides the summary, concise
comparison cells, ordered actions and specific follow-up searches. All
claims must resolve to supplied reference IDs. Earlier assessment details
stay readable without a model. Consent applies to this generation only.
