# Campus Lumen · Student research journey

## 1. Visual Theme & Atmosphere

One workspace for exploring an open question, organizing information or checking a decision. Keep the MUI home
and open a calm, full-screen reader from either comparison. Sources,
reading and a grounded follow-up remain adjacent. Retain the original
independent brand. The canonical open compass in public/campus-lumen-mark.svg
is shared by the home, navigation, favicon and future deck. Keep its #0969DA.
Institutional marks and V1 UI code are outside the design system.

## 2. Color

Use V2 theme tokens. Primary #426A8D, deep ink #202B38, muted #667382,
canvas #F6F8FB, paper #FFFFFF and divider #E4E9EF. Use pale primary for
selection. Color always has a text counterpart for status and uncertainty.

## 3. Typography

Use the existing sans-serif and CJK fallbacks. Use normal Chinese casing
and tracking. Titles use h3 or h4. Reading text uses body1 or body2 and
line height 1.65 or greater. Reserve caption for metadata. Wrap long titles,
original-language passages and unbroken identifiers.

## 4. Spacing & Grid

Start with Open Notebook's 24 px shell inset and gutters, two one-third
bases and one flexible pane. Use a 48 px collapsed rail. Adapt the center
for reading after verifying the reference scaffold. Use the theme's 8 px
grid and 16 px inside compact panels. Below 1024 px show one pane at a
time with three accessible tabs. Inspect at 1440, 1015 and 390 px.

## 5. Layout & Composition

Keep a fixed top action row and independently scrolling panes. Source
versions on the left, the current brief in the center, questions and
next steps on the right. At narrow widths open on the brief. The same
selection survives pane changes. A quote opens the existing original-text
reader and returns focus to the reference.

## 6. Components

Compose existing MUI Dialog, Paper, Typography, List, Divider, Tabs, Stack,
Chip, TextField, Checkbox, Button, IconButton, Alert and progress controls.
For synthesis, lead with one paragraph answering the decision, then
a native MUI Table with sticky column labels and a pinned criterion.
Citations sit in the cell they support. Give the table an expanded
reading mode and keep prioritized actions within one scroll.
One surface per pane. Row-level separators inside. Use MUI action icons and the original Campus Lumen compass for brand marks.
Primary actions save locally or ask explicitly. Keep secondary downloads
and returning to the task visible. A local saved brief is distinct from a
workspace checkpoint.

## 7. Motion & Interaction

Keep focus visible and use the existing MUI transitions. Honor reduced
motion. At most 150 ms for pane resizing. Keep a readable status during
requests and allow cancellation. Opening a brief never causes a search
or a model call. Check the disclosed context before a user asks a question.

## 8. Voice & Brand

Use plain Chinese tied to actions. State whether evidence is a snapshot,
model interpretation, unknown or a conflict. Say when a brief is a saved
snapshot and when a claim needs checking. No ranking of people, unsupported
endorsement or claim that a student qualifies.

## 9. Anti-patterns

No fake rows, example judgments, dead primary actions, logos borrowed from
Google or a university, gradients, KPI scores, nested card walls, raw
identifiers as document titles, hidden off-screen actions or dashboard
navigation that loses an unfinished draft.


**Open questions**

Keep the same typography and source reader. Start with a centered,
768 px maximum question area using a softly tinted 24 px radius input and
a 16 px horizontal inset. Use a clear primary action, independent public
search and the existing material selector. Show policy lookup, cross-source
organization and option comparison together. Use concise file-like example
rows and contextual actions. Never force a ranking, application form or
decision recommendation onto a simple question.
