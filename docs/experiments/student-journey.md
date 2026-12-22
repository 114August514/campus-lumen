# First student journey · operator check

2026-12-18 · #36 · [design contract](../design/student-journey/design-contract.md)

An operator used the actual Chromium interface and a synthetic USTC student
profile. This was not an unassisted student trial. The local API used its
configured model and Exa. No account login or private record was used.

## Reproduction of the recorded run

For current controls see the [user guide](../guide.md). To reproduce the original check, start the [local API and web client](../operations/development.md). Set a fresh
ignored source store and use an isolated browser origin. Enter a goal,
confirm suggested criteria, add clarification and edit the local eligibility
condition. Inspect the outgoing search and approve it only if appropriate.
Select public HTTPS notices, save progress, reload, restore and acquire the
selected texts. Under 比较 choose 识别实际机会, inspect each source and
confirm attribution. Select the candidates, assess and generate the brief.
Follow a citation, choose which evidence to ask about, save locally and
download the file. A saved brief is separate from a saved workspace.

## Observed first pass

| Stage | Observation |
| --- | --- |
| Goal | 2027 undergraduate summer research in artificial intelligence or data science. Five criteria were confirmed. |
| Discovery | One direct query produced eight candidates. Search reported 1.696 seconds and USD 0.007. Content and model charges are not included. |
| Recovery | Eight hits and the three selected checkboxes survived reload without a second search. |
| Acquisition | All three selected official university pages were saved and analyzed. |
| Resolution | Two succeeded first. The Westlake request failed for an undetermined reason. Only that source was retried, in 20.780 seconds. Both other confirmations survived. |
| Comparison | Three opportunities × five criteria. Individual local request times were 19.791, 23.839 and 28.276 seconds, with up to two in flight. |
| Evidence | Opening the FuSEP citation fetched the local snapshot in 3 ms and highlighted the selected application materials. |
| Follow-up | Only two selected sources supplied evidence. First response failed after 27.060 seconds. After using opaque text reference IDs the retry took 16.051 seconds, with four supported passages and three open questions. The first failure's root cause was not established. |
| Output | Saved the three-option brief locally and downloaded Markdown with conditions, reasons, a personal plan and exact reference positions. |

Times above are the measured requests, not student completion time.
A page reload reset earlier browser timing entries. No per-stage latency
is inferred for those operations. Separate loopback testing returned a
31.5-second response and honored cancellation after 202 ms under the
60-second long-context deadline. Neither result measures provider uptime.

## Source versions

- [USTC research notice](https://www.teach.ustc.edu.cn/notice/notice-teaching/20163.html), version prefix 366d88c42ed4.
- [FuSEP](https://fusep.ustc.edu.cn/fusep/), version prefix 7b8438500214.
- [Westlake](https://en.westlake.edu.cn/admissions/summer_sessions/summer_graduate_research_internship/), version prefix 9b282c01c617.

The first brief made the comparison inspectable, but repeated checklist
items and placed synthesis behind a follow-up. This check motivated a cited decision summary and targeted gap searches.
The official pages may change. A matching title cannot substitute for
the recorded version.

## General information research · 2026-12-18 · #39

A first-use walkthrough found three sources of avoidable friction. All home
examples were opportunity searches. Submitting an open question first led to
a condition editor. A saveable result depended on a prior comparison. That iteration of the
workbench accepted a question and selected public documents directly.
The comparison and scoped opportunity paths remained available. The product
definition in [CONTEXT.md](../../CONTEXT.md) applies across all of them.

An operator used an isolated Chromium profile on the local build, saved
public snapshots and the configured model. Public web discovery was not
run in these checks. Selecting a source, generation, citation navigation,
local save, Markdown download and opening the result after reload were
exercised. The phone view was checked at 390 CSS pixels.

| Question and sources | Observed on the final run |
| --- | --- |
| [USTC Library loan rules](https://lib.ustc.edu.cn/读者指南/图书借阅规则/), article text only, version prefix fd5b16944c18 | 11.456 s to answer. The two highlighted references included the student row and renewal headers. |
| [Zotero groups](https://www.zotero.org/support/groups) and [file storage](https://www.zotero.org/support/individual_storage), c2d4e1fdeabb and d76b06a4779f | 16.637 s to a Chinese digest. Nine links opened the corresponding original passages. The answer preserved the three file permissions and the group owner's storage responsibility. |

An early run lost repeated list items during HTML normalization. Retaining
ordered blocks exposed ambiguous duplicate quotations. A later output was
rejected. Reproduction found an identical sentence in two sections. The resulting [numbered reading adapter](../../src/ai/research.ts) resolves model-selected lines against the exact source text.
Tests cover duplicate labels, wrong positions, cross-source evidence, hidden
tails, cancellation, saved references and a synthetic checklist.

Times describe single runs and exact quote navigation checks location only.
These are operator observations on two public questions. They do not measure
semantic accuracy, discovery recall, speed distributions or unassisted
student benefit. Reproduction requires the public versions, which are kept
outside Git. The authenticated university portal and private sources were
not used.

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
