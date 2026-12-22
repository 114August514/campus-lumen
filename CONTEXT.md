# Domain language

Campus Lumen is a general-purpose intelligent information and decision-support workspace for university students. It helps people obtain, organize, filter, research and compare information, inspect the evidence and make their own decisions. USTC students are the initial audience. Research opportunities, internships, competitions, exchange and policy questions are validation scenarios. A question can end with a cited explanation, an organized note or a checklist. Neither an opportunity nor a choice between options is required.

## Core concepts

- Source: acquired document or other information origin; access scope and provenance are explicit.
- SourceVersion: immutable evidence-bearing version with acquisition time, publication time if known, and original content or permitted excerpt.
- Evidence: exact location/quotation in a SourceVersion.
- Claim: a scoped assertion with evidence; support, refutation, inference, temporal applicability and unresolved conflicts remain distinguishable.
- Entity: a person, organization or other subject mentioned in information being studied.
- Opportunity: an optional specialized object for a concrete participation option within a source. A general information task needs no opportunity.
- Requirement: user-confirmed hard constraint, soft preference, or unresolved question. AI suggestions never silently become hard constraints.
- Assessment: per-condition match and reason with evidence. Unknown is neither met nor violated. Evidence quality is separate from relevance.
- Conversation: basic interaction context; a Project optionally groups conversations, shared sources, goals and artifacts. Workspace is the UI over the same state.
- Artifact: durable analysis, comparison, checklist or user note, with dependencies where applicable.
- Task: independently observable execution; partial results, cancellation, resumption and side questions are supported as capabilities evolve.

## Product invariants

These principles describe the intended product. For available actions and deployment-specific limits, see the [user guide](docs/guide.md) and [trial operations](docs/operations/trial.md).

- Acquisition is separable but first-class: public supply, on-demand search, authorized local reading, user import.
- User-authored and AI-inferred information remain distinct; conflicting facts and temporal ambiguity are not collapsed into a score.
- Default adaptive filtering exposes reasons, unknowns and exclusions; summaries are readable and important conclusions cite evidence.
- Clarification is optional and incremental; users can request a current answer or interrupt. Side questions read a snapshot and do not mutate the main task by default.
- Public and private data are isolated. Private sources are not shared by default. Login credentials stay in the authorized execution environment. Transfer to external models and sharing require appropriate authorization.
- Archive after 30 inactive days by default, configurable, excluding pinned/running work; archive is reversible and distinct from deletion. GC targets safe-to-rebuild objects, preserving reachable evidence versions and user data.
- One low-floor/high-ceiling interaction: chat unfolds into a workspace, not a separate product. Google-inspired UI, USTC-inspired independent brand; no official affiliation claim.
- Feedback includes demand, evidence, source suggestions and general product feedback. Community features depend on actual user demand.
