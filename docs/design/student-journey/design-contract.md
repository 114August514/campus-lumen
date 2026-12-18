# Student journey design contract

## Job

Design the V2 question surface, research workspace, source selector and
cited output for a first-time university student. A task can end with a
single answer, organized information, a checklist or a comparison. Keep
the original summer research path intact as one validation case.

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

Use one white research surface with a muted collapsible navigation rail,
an open question as the entry and a readable article as the destination.
Turn on context when it helps the current action. Give blue to the
compass, actions, selected state and exact evidence references. Keep the
source text distinct from interface copy. Home, task and reader are
parts of the same product. The following material records the references
and the decisions that led here.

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


## First-use extension for general information work

| Evidence | Confidence | Keep | Change | Do not copy |
| --- | --- | --- | --- | --- |
| [ChatGPT Deep Research](https://help.openai.com/en/articles/10500283-deep-research-in-chatgpt) | observed in official guide | Scope review, progress and revision before further work, cited output | A short scope preview and explicit data boundaries | No claim of autonomous deep research, no branded layout |
| [Perplexity Search](https://www.perplexity.ai/en-GB/hub/products/search) | observed in published product images | Question at the top, inline source access, follow-up in context | Use local versioned citations | No third-party UI artwork or claims |
| [Morphic](https://github.com/miurla/morphic/blob/main/components/chat-panel.tsx) | observed in React source | Centered max-w-3xl, px-4, gap-2, rounded-3xl composer | Use the existing V2 MUI theme and separate public search | No external runtime, client state or identity |
| [V2 baseline](../../../CONTEXT.md) | provided | Open questions can end at an explanation. Students decide | Put research alongside option comparison | No opportunity requirement |

The public OpenAI guide was available through web reading. Its signed-in
product was not inspected. Local Chromium did not load the OpenAI page.
The two forms of evidence are intentionally distinguished.

Test a first-time user with one policy page, two tool guides and the existing
multi-opportunity workflow. A direct question must not require a constraint,
a decision or an external search. A closed workspace must not silently reuse a
previous task's question as the current intent.

## Campus Lumen brand

Use the owner-provided [open compass](../../../public/campus-lumen-mark.svg)
unchanged. It is the only brand asset imported from V1. Preserve the SVG
viewBox, open ring, proportions, clear space and blue (#0969DA). Use the
same file in the home view, application navigation, sidebar, favicon and
future presentation materials. No generated sparkle mark, badge behind
the compass, gradients, shadows or institutional co-branding. The visible
name stays Campus Lumen. An adjacent name makes the image decorative.

The local ustc-vis skill explicitly excludes independent products from
the university identity. Apply only its document reading principles here.
Use plain paper, ink, fine rules, restrained metadata, sans-serif controls
and readable serif source excerpts with generous leading. No official
emblem, university wordmark, masthead or university color system. V2
retains its own Material UI theme, application structure and components.

## Sprint 4 · system review

Additional public product references were observed on 2026-12-18.
Measurements refer to source code or published examples. A help article
is evidence of an interaction pattern only. No authenticated account UI
was inspected or embedded.

| Reference | Confidence | Keep | Change | Do not copy |
| --- | --- | --- | --- | --- |
| [Linear refresh](https://linear.app/changelog/2026-03-12-ui-refresh) and [sidebar](https://linear.app/changelog/2024-12-18-personalized-sidebar) | observed in Chromium | Quieter navigation, restrained secondary controls, reveal uncommon actions | Keep common research actions discoverable | Team hierarchy, status symbols or dark marketing backgrounds |
| [Notion sidebar](https://www.notion.com/help/navigate-with-the-sidebar) | observed in Chromium | Compact document rows, contextual expansion, collapsed navigation | Only show real local work | Emoji, template categories or account switcher |
| [ChatGPT Search](https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt) | observed in official guide | Inline references and separate source access | Resolve a citation to the exact local version | Search claims, account data or assumed geometry. Browser access to the guide returned 403 |
| [Morphic sidebar](https://github.com/miurla/morphic/blob/main/components/ui/sidebar.tsx) and [panel](https://github.com/miurla/morphic/blob/main/components/chat-panel.tsx) | observed in React source | 16 rem desktop rail, 18 rem phone drawer, 768 px composer, secondary toolbar | Reproduce the geometry first. Use MUI, reduce rounding and adapt information density | Upstream source files, identity and dependencies |
| Campus Lumen compass, user direction and local ustc-vis boundaries | provided | Original geometry, neutral student product, well-set documents | Share one SVG across views | University marks, V1 code or AI sparkle glyphs |
| Delayed context and simpler reading hierarchy | inferred | Let the task reveal tools | Test with real saved versions | Claims about independent student usability |

Before broad rollout, inspect an isolated shell and high-fidelity home,
source selection and reading screens in Chromium. Then verify navigation,
selection, question editing, consent, source highlighting, comparison,
download, restoration, cancellation, keyboard focus and narrow screens.
Old views are regression evidence. Preserve their functions, not their
prototype wording. Ordinary student usability remains unmeasured.
