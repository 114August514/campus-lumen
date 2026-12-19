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
