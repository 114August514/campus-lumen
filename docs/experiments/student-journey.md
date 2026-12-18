# First student journey · operator check

2026-12-18 · #36 · [design contract](../design/student-journey/design-contract.md)

An operator used the actual Chromium interface and a synthetic USTC student
profile. This was not an unassisted student trial. The local API used its
configured model and Exa. No account login or private record was used.

## Reproduction

Start the local API and web client described in the README. Set a fresh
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
items and placed synthesis behind a follow-up. The next step is an
authorized, evidence-grounded decision summary and targeted gap searches.
The official pages may change. A matching title cannot substitute for
the recorded version.
