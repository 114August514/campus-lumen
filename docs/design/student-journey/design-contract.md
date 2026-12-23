# Student journey design contract

This record connects observed references to specific interface decisions.
See the [product definition](../../../CONTEXT.md), [visual rules](DESIGN.md)
and [frontend workflow](implementation-handoff.md#reference-first) for their respective scopes.
Reference dimensions describe the observed product unless explicitly identified as Campus Lumen measurements.

## Evidence and boundaries

Public product demonstrations were viewed in Chromium on 2026-12-18.
These are official published examples, not a signed-in session. Local
screenshots are kept outside the repository. Do not redistribute them.

| Reference | Confidence | Keep | Change | Do not copy |
| --- | --- | --- | --- | --- |
| [NotebookLM](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-new-features-december-2024/) | observed | Separate source selection, central reading, studio actions, bounded panes | Put the brief at the center and questions at the right | Marks, sample notes, exact branded controls |
| [Gemini Canvas](https://blog.google/products-and-platforms/products/gemini/gemini-collaboration-features/) | observed | Visible context by the composer and explicit action | Show the actual evidence count, scope and missing evidence | Greeting, assets, product copy or simulated answers |
| [Drive Home](https://workspaceupdates.googleblog.com/2023/11/introducing-new-homepage-view-in-google-drive.html) | observed | Compact file rows with dates and actions | Save to this browser and download a portable brief | Account controls, branding and cloud claims |
| [Material canonical layouts](https://m3.material.io/foundations/layout/canonical-layouts) | observed | List-detail distinction, selected item, supporting context | Use existing dialogs, tabs and original-text reader | Illustration, palette or icons from the demo |
| [Open Notebook](https://github.com/lfnovo/open-notebook/blob/main/frontend/src/app/%28dashboard%29/notebooks/%5Bid%5D/page.tsx) | observed | 24 px inset and gutters, equal source and note bases, flexible chat, three mobile tabs | Use installed MUI primitives and favor the central reading surface | Application code, data clients, branding and account model |
| Existing Campus Lumen at 181c290 | observed | Consent, local checkpoint and snapshot dialog | Replace the dead brief entry and connect comparison results | Placeholder actions in the primary path |
| Independent identity and research-first validation | provided | Existing slate-blue theme and confirmed goals | Apply to a task-specific reader | School logo and implied affiliation |
| Brief centered as primary action | inferred | Use the middle for reading | Test in narrow mode | Unverified claims of usability |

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


### Narrow comparisons

| Evidence | Confidence | Keep | Change | Do not copy |
| --- | --- | --- | --- | --- |
| 390 px student screenshot | provided | Full question, inline verification, expand action | Free the 148 px dimension column | Off-screen second value |
| [Apple China Mac comparison](https://www.apple.com.cn/mac/compare/) | observed in 390 × 844 Chromium | Sticky subject names, two left-aligned columns, a shared heading above a thin rule, aligned content and superscript notes | Keep subject names readable, retain uncertainty and make notes focusable | Brand assets, hardware copy, inactive selectors and commerce |

Use the Mac comparison as the sole visual reference for narrow comparisons.
At 390 px the reference has a 341 px reading area, two 160 px columns and
a 22 px gap. Body type is 17 px with 25 px leading. Keep the complete
dimension name on the left and the divider beneath it. Let the taller
cell set the starting position of the next dimension. Keep the existing
stacked reading order when more than two subjects cannot fit.
Check narrow and expanded views, long text, keyboard focus and original
source navigation. Never hide an unknown behind an ambiguous dash.

## First-use extension for general information work

| Evidence | Confidence | Keep | Change | Do not copy |
| --- | --- | --- | --- | --- |
| [ChatGPT Deep Research](https://help.openai.com/en/articles/10500283-deep-research-in-chatgpt) | observed in official guide | Scope review, progress and revision before further work, cited output | A short scope preview and explicit data boundaries | No claim of autonomous deep research, no branded layout |
| [Perplexity Search](https://www.perplexity.ai/en-GB/hub/products/search) | observed in published product images | Question at the top, inline source access, follow-up in context | Use local versioned citations | No third-party UI artwork or claims |
| [Morphic](https://github.com/miurla/morphic/blob/main/components/chat-panel.tsx) | observed in React source | Centered max-w-3xl, px-4, gap-2, rounded-3xl composer | Use the shared MUI theme and separate public search | No external runtime, client state or identity |
| [Product scope](../../../CONTEXT.md) | provided | Open questions can end at an explanation. Students decide | Put research alongside option comparison | No opportunity requirement |

The public OpenAI guide was available through web reading. Its signed-in
product was not inspected. Local Chromium did not load the OpenAI page.
The two forms of evidence are intentionally distinguished.

Test a first-time user with one policy page, two tool guides and the existing
multi-opportunity workflow. A direct question must not require a constraint,
a decision or an external search. A closed workspace must not silently reuse a
previous task's question as the current intent.

## Campus Lumen brand

The owner provided the compass as the sole reusable brand asset. The
`ustc-vis` guidance limits independent projects to compatible reading
principles. [Voice and brand](DESIGN.md#8-voice--brand) governs its use.

## Workspace references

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
| Campus Lumen compass, user direction and local ustc-vis boundaries | provided | Original geometry, neutral student product, well-set documents | Share one SVG across views | University marks, legacy code or AI sparkle glyphs |
| Delayed context and simpler reading hierarchy | inferred | Let the task reveal tools | Test with real saved versions | Claims about independent student usability |

Before broad rollout, inspect an isolated shell and high-fidelity home,
source selection and reading screens in Chromium. Then verify navigation,
selection, question editing, consent, source highlighting, comparison,
download, restoration, cancellation, keyboard focus and narrow screens.
Old views are regression evidence. Preserve their functions, not their
prototype wording. Ordinary student usability remains unmeasured.

## Supporting pane

A university student should be able to glance at what the current question
uses, change one property and get back to reading. The supporting pane has
four views. Editing the full question, reading documents, reviewing a
comparison and working on an output each need their own space.

| Evidence | Confidence | Keep | Change | Do not copy |
| --- | --- | --- | --- | --- |
| [Linear issue properties](https://linear.app/docs/assigning-issues) | observed in the official walkthrough | Short sections and directly editable values beside an uncluttered main view | Use the value as the action, with one editor at a time | Issue states, icons, workspace links and dark marketing background |
| [Notion layouts](https://www.notion.com/help/layouts) and [property panel examples](https://www.notion.com/help/guides/build-the-perfect-workflow-with-customizable-layouts) | observed in published screens | Keep compact property groups in a supporting pane and the long body on the page | Click or focus a property to adjust it. Keep full text reachable | Page templates, emoji and decorative badges |
| [NotebookLM sources and Studio](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-new-features-december-2024/) and [notebook walkthrough](https://goodroid.mediadoma.com/how-to-create-a-table-from-sources-in-gemini-notebook) | observed in official illustrations and public walkthrough | Selection per source, generated items before secondary actions | Share actual selected versions with the comparison and reading dialogs | An array of colorful generator buttons, unsupported file types or claims of cloud storage |
| [Gemini Canvas](https://blog.google/products-and-platforms/products/gemini/gemini-collaboration-features/) and [ChatGPT Canvas](https://openai.com/index/introducing-canvas/) | observed in published examples and OpenAI text | Context-specific actions and full editing area | Keep brief and selection intact across openings | Implied unlimited context. Chromium returned 403 for the OpenAI page |
| [Material supporting pane](https://developer.android.com/develop/ui/compose/layouts/adaptive/build-a-supporting-pane-layout), [lists](https://m3.material.io/components/lists/overview), [menus](https://m3.material.io/components/menus/overview) | observed | Main work remains prominent, one row per item, transient secondary actions | Full-height mobile drawer, focus return, keyboard and touch access | Android runtime or tertiary pane |
| [Open Notebook sources](https://github.com/lfnovo/open-notebook/blob/main/frontend/src/app/%28dashboard%29/notebooks/components/SourcesColumn.tsx) and [notes](https://github.com/lfnovo/open-notebook/blob/main/frontend/src/app/%28dashboard%29/notebooks/components/NotesColumn.tsx) | observed in React source | Fixed header, one scrolling list, 8 px gaps, title wrap, 32 px overflow action | Reproduce layout in isolation. Adapt to flat MUI rows and always reachable actions | Upstream cards, color bars, account model and providers |
| Real public task restore and long five-condition history | provided and observed | Keep original wording, provenance, explicit confirmation and unknowns | Split question, clarification and requirements; leave legacy classifications intact | Inferring a profile or converting missing data to a preference |

The initial proposal used a four-tab inspector with one scroll area, 16–20 px insets,
36–44 px interactive rows and a single menu for progress and secondary
operations. Group by purpose. Show selected documents before the library,
student-approved conditions separately from questions and generated work
before creation tools. Avoid repeated edit/delete pairs and always-open
text fields. This is an inferred layout, subject to real user review.

Check long and short questions, multiple long conditions, missing evidence,
empty and failed lists, resulting documents, keyboard editing, exact quote
return, phone widths and draft preservation. Previous records have no
structured background or information requests. Do not invent either.

## Continuing research in a project

Students can resume several lines of inquiry, choose reusable context, check
files and authorize a bounded research pass. Keep the existing shell. The same article and source reader must handle fresh research.

| Reference | Confidence | Keep | Change | Do not copy |
| --- | --- | --- | --- | --- |
| [ChatGPT Projects](https://help.openai.com/en/articles/10169521-projects-in-chatgpt) | observed in official guide | Related conversations, sources and instructions in one project | Local, explicit profile and scoped reuse | Account and sharing policies |
| [ChatGPT Deep Research](https://help.openai.com/en/articles/10500283-deep-research-in-chatgpt) and [Gemini](https://blog.google/products/gemini/google-gemini-deep-research/) | observed in official descriptions | Plan review, visible steps, interruption, linked report | Preset query budget and explicit authorization before each new scope | Claims about the autonomy or reach of other products |
| [Notebook sources](https://support.google.com/notebooklm/answer/16215270?hl=en) and Drive | observed in documentation and product captures | Per-document selection, compact document rows and recents | Browser-local imports, separately authorized use | Cloud storage or automatic file sharing |
| [Morphic](https://github.com/miurla/morphic/blob/main/components/app-sidebar.tsx) | observed in React code | 16 rem rail, 8 px inset, 16 px vertical padding, 768 px composer | Use our MUI navigation, actual saved titles and open compass | Runtime, accounts, supplied branding |
| Current workspace | provided | Existing dialogs and tabbed panel | Keep progress in the conversation and secondary tools behind named actions | Placeholder activity or automatic publication |

Inferred direction: one current project and a short recent list, one
question surface, explicit approval with visible limits, and ordinary
document rows. Use the existing reader for inspecting claims. Test switching
tasks, editing scope before resuming, refresh, cancellation and imports in a
fresh browser. Prior model approval never authorizes a different task.

The home and conversation composers share one group of source actions.
Use the same 14 px labels, medium weight, neutral ink and 18 px outline
icons for 校内资料, 问资料 and 搜索网页. Hide the icons together when the
composer is narrow. Keep labels visible and use a single primary send
button. A proposed query has a separate 核对检索词 action. Preserve a
visible focus ring and keep warnings, outbound scope and limits beside
the relevant decision. Use plain replies without a greeting or a second
copy of the plan. Project files and campus matches use flat document rows.

## Document selection

The review found that opening a preview could change selection. The
[shared row](../../../src/components/SelectableDocumentRow.tsx) separates these actions
when a preview exists. A checkbox selects the document. The title opens the
original. When there is no preview, the label can toggle selection.
[Campus tests](../../../e2e/sources/campus.spec.ts) cover this separation.

Comparison headers retain identity and a link to details. Warnings stay
outside the matrix to keep the headers aligned. For styling and example
cards, follow the [design system](DESIGN.md) and the [home reference](#one-question-at-a-time).

## Research scope review

A student can choose the starting point and the amount of reading before any retrieval.

| Reference | Evidence | Keep | Adapt | Exclude |
| --- | --- | --- | --- | --- |
| [Gemini Deep Research](https://support.google.com/gemini/answer/15719111) | Observed in the official guide | Choose sources, edit plan, approve | One optional directory entry and visible query limits in the current dialog | Connected Google account services |
| [Notebook source review](https://support.google.com/gemininotebook/answer/16215270) | Observed in the official guide | Review and deselect sources | Clear the suggestion or find a different public entry | Drive import and branding |
| Existing Campus Lumen plan | Provided | Current Material UI dialog, compact selectors and pinned confirmation | Add a Crossref option with a metadata-only notice | Extra setup screens |

Keep research navigation in the existing shell. Verify that long titles fit on phones,
a selected entry is removable by keyboard, the budget changes before confirmation
and finished queries are locked on resume. Reading a catalog page cannot by itself
verify an application deadline. No signed-in reference session or student trial was used.

## User-initiated source lookup

| Reference | Evidence | Keep | Adapt | Exclude |
| --- | --- | --- | --- | --- |
| [Gemini Connected Apps](https://support.google.com/gemini/answer/13695044) | Observed in the official help flow | Select a provider and review permission | Local permission for one query, no claim of account status | Connected-by-default access, Google assets |
| [Gemini Notebook sources](https://support.google.com/gemininotebook/answer/16215270) | Observed in official help | Select and review before import | Public pages enter the source library only after a click. Personal results stay in the dialog. | Automatic import or sharing |
| Campus Lumen ProjectFiles and CampusDialog | Provided | Existing sidebar, dialog title, search, list, fixed actions and phone layout | Two mutually exclusive scopes. Reset on change. | Any automatic transfer of an existing question |

Use the existing Material dialog shell and list spacing. Keep the recipient, reading
scope and save behavior beside the action. Keyboard and touch tests must verify
no retrieval on opening, no stale personal result after closing and no clipping.
Group the public directory by category in the existing autocomplete. Keep custom
sites in the personal provider menu. Opening a local browser, reading one page
and sending an excerpt for analysis each require a separate action.
These are official walkthroughs and current local components, not signed-in Google captures.

## Integrated trial and reusable methods

| Reference | Evidence | Keep | Adapt | Exclude |
| --- | --- | --- | --- | --- |
| Existing deployed login and verification screens | Observed in the trial build | Google Account style, separate invitation and code steps | Return to the shared workspace and isolate account storage | Any Google identity claim |
| [Gemini Gems](https://support.google.com/gemini/answer/15146780) | Official help | Named, editable instructions | A project method with a fresh problem each time | Sharing, automatic access to old files |
| [Guided learning](https://support.google.com/gemini/answer/16448384) | Official help | Progressive questioning | Optional questions with skip and editable review | Lessons, grading and required interviews |
| [Research plans](https://support.google.com/gemini/answer/15719111) | Official help | Review before running | New query and budget approval on every use | Reusing prior grants |

Reuse the measured sidebar, compact Material dialog and full-screen phone variant.
Check sign-out, an empty account, a reused method with a new topic, skipped
questions, and an independently preserved first result.

## One question at a time

The owner retained the existing entry points and asked to remove redundant captions.
The integration review found a crowded mobile header, three layers of
sample copy and up to five simultaneous actions after one answer.

| Reference | Observed | Adapt | Leave behind |
| --- | --- | --- | --- |
| [Gemini](https://gemini.google.com/app) | Anonymous Chinese desktop session, short rail, one centered question and compact controls | Keep four actions at hand, move trial account details into a menu | Gradient, greeting and promotional controls |
| [NotebookLM](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-new-features-december-2024/) | Google walkthrough, sources and output beside reading | Keep active sources in context, move source acquisition into tools | Branding and tile grid |
| [Drive Home](https://workspaceupdates.googleblog.com/2023/11/introducing-new-homepage-view-in-google-drive.html) | Official demo, low-noise rows for resuming work | Compact navigation groups, one line of metadata per sample | File columns on the question surface |
| [Material menus](https://m3.material.io/components/menus/guidelines) | Temporary choice surface | Anchored, keyboard operable menus with focus return | Additional permanent controls |
| [Morphic](https://github.com/miurla/morphic/blob/main/components/chat-panel.tsx) | Source inspected, max-w-3xl, gap-2, px-3, rounded-3xl | Rehearse the empty shell then use our own MUI controls and compact input | Runtime and visual assets |

Empty scaffold verified at 1440 px (256 px rail, 768 px form) and 390 px (358 px form). Retain the 680 px product composer and mobile stacking. Check discoverability of secondary tools, long project names, keyboard
return, consent and mobile menus. Never hide a chosen outgoing URL, query,
account scope, credit limit or active workflow in collapsed settings.

When an answer already exists, disclose the approach on demand. Show a short
scope notice on focus or while a draft is present. Keep opted-in context
and disabled history visible. Describe a concrete coverage gap once, where it
matters. Omit pipeline narration, unconditional caveats and redundant acknowledgements.

### Project picker

Use only the [Linear workspace switcher](https://linear.app/docs/workspaces) for this control. In the official image the trigger fits its name and chevron, retains a tinted surface while open, and sits about 4 px above a left-aligned popup. Rehearse the 232 px menu, 34 px text rows, subtle edge and right-opening workspace list before adapting. Leave the rail undimmed.

Use our light palette. Match the primary menu to the full navigation row, 232 px on desktop and 264 px in the mobile drawer, independent of label length. Keep 新建项目 first and 项目设置 last. Only show 切换项目 when another project exists. On narrow screens show its list in place with a way back. Retain 44 px touch targets. Verify focus return, long names, project isolation and switching with mouse, touch and keyboard.
