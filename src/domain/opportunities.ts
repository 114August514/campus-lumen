import { calendarYears, compatiblePeriods } from "./participation";
import { validCapacity } from "./opportunity-table";
import { z } from "zod";
import { Evidence, Opportunity, type SourceVersion } from "./evidence";
import { CandidateSource } from "./comparison";
import {
  anchor,
  applicableQuote,
  Coverage,
  FieldQuotes,
  insideScope,
  lineBounds,
  OpportunityScope,
  proseScope,
} from "./opportunity-evidence";

const versionId = z.string().regex(/^[a-f0-9]{64}$/u);
export const OpportunityRequest = z
  .object({
    versionIds: z.array(versionId).min(1).max(4),
    cursor: z.int().positive().optional(),
  })
  .strict()
  .refine(
    (r) =>
      new Set(r.versionIds).size === r.versionIds.length &&
      (!r.cursor || r.versionIds.length === 1),
    "Expected unique sources or one continuation",
  );
const identityText = z.string().trim().min(1).max(240);
export const OpportunityKind = z.enum([
  "program",
  "position",
  "standing-opportunity",
  "competition",
  "other",
]);
export const OPPORTUNITY_MENTION_LIMIT = 12;
export const OPPORTUNITY_TEXT_LIMIT = 16000;
export const OpportunityDrafts = z
  .object({
    opportunities: z
      .array(
        z
          .object({
            kind: OpportunityKind,
            titleQuote: identityText,
            organizerQuote: identityText.nullable(),
            periodQuote: identityText.nullable(),
            fields: FieldQuotes.optional(),
          })
          .strict(),
      )
      .max(OPPORTUNITY_MENTION_LIMIT),
  })
  .strict();
export const OpportunityMention = z
  .object({
    source: CandidateSource,
    kind: OpportunityKind,
    title: Evidence,
    organizer: Evidence.nullable(),
    period: Evidence.nullable(),
    // Optional only for pre-scope checkpoints. Such mentions cannot be assessed.
    scope: OpportunityScope.optional(),
  })
  .refine((m) => {
    const id = m.source.versionId;
    const scope = m.scope;
    return (
      [m.title, m.organizer, m.period].every((e) => !e || e.sourceVersionId === id) &&
      (!scope || [m.title, ...Object.values(scope.fields)].every((e) => insideScope(e, scope, id)))
    );
  }, "Opportunity evidence outside source or scope");
export type OpportunityMention = z.infer<typeof OpportunityMention>;
export const OpportunityProposal = Opportunity.pick({ id: true, title: true, kind: true }).extend({
  status: z.enum(["single-source", "possible-match"]),
  mentions: z.array(OpportunityMention).min(1),
});
export type OpportunityProposal = z.infer<typeof OpportunityProposal>;
const StoredResolution = z
  .object({
    // A missing version has no trustworthy title, URL or acquisition time.
    unavailableVersionIds: z.array(versionId).max(3).optional(),
    versionIds: z.array(versionId).min(1).max(4),
    sources: z.array(
      z.object({
        source: CandidateSource,
        state: z.enum(["complete", "no-mentions", "failed"]),
        textCoverage: z.enum(["full", "partial"]),
        unanchoredCount: z.int().nonnegative(),
        mentionCount: z.int().nonnegative(),
        limitReached: z.boolean().default(false),
        coverage: Coverage.optional(),
        failure: z.enum(["model-unconfigured", "analysis-failed"]).optional(),
      }),
    ),
    proposals: z.array(OpportunityProposal),
  })
  .superRefine((value, ctx) => {
    const ids = new Set(value.versionIds);
    const sourceIds = [
      ...value.sources.map((s) => s.source.versionId),
      ...(value.unavailableVersionIds ?? []),
    ];
    const proposalIds = value.proposals.map((p) => p.id);
    const mentions = value.proposals.flatMap((p) => p.mentions);
    if (
      !value.sources.length ||
      ids.size !== value.versionIds.length ||
      sourceIds.length !== ids.size ||
      new Set(sourceIds).size !== ids.size ||
      sourceIds.some((id) => !ids.has(id)) ||
      new Set(proposalIds).size !== proposalIds.length ||
      new Set(mentions.map(mentionKey)).size !== mentions.length ||
      value.proposals.some(
        (p) =>
          !consistentProposal(p) ||
          p.mentions.some(
            (m) =>
              !ids.has(m.source.versionId) ||
              m.kind !== p.kind ||
              !value.sources.some(
                (s) => s.source.versionId === m.source.versionId && s.source.url === m.source.url,
              ),
          ),
      )
    ) {
      ctx.addIssue({ code: "custom", message: "Opportunity provenance mismatch" });
    }
  });
export const OpportunityResolution = StoredResolution.refine(
  (r) => r.proposals.every(validSuggestion),
  "Ambiguous or conflicting opportunity grouping",
);
export type OpportunityResolution = z.infer<typeof OpportunityResolution>;

export function mentionKey(m: OpportunityMention) {
  return [
    m.source.versionId,
    m.kind,
    m.title.start,
    m.title.end,
    m.organizer?.start ?? "-",
    m.period?.start ?? "-",
  ].join(":");
}

// A numbered title cannot start or end inside a longer number. The
// surrounding characters belong to the immutable source, even at a cursor.
function wholeTitle(text: string, title: Evidence) {
  const digit = (i: number) => text.charCodeAt(i) >= 48 && text.charCodeAt(i) <= 57;
  return (
    !(digit(title.start - 1) && digit(title.start)) && !(digit(title.end - 1) && digit(title.end))
  );
}

/** A repeated prose title needs unique local corroboration. Draft order alone
 * cannot tell which occurrence the model meant. */
function locateTitle(
  source: SourceVersion,
  draft: z.infer<typeof OpportunityDrafts>["opportunities"][number],
  from: number,
  through: number,
  single: boolean,
) {
  const title = anchor(source, draft.titleQuote, from, through, true);
  if (title) return wholeTitle(source.content, title) ? title : null;
  // A single notice can repeat its name in the body. A unique heading is
  // an exact title anchor, never a license to merge several roles.
  if (single && draft.kind !== "position") {
    const headings = source.content.slice(from, through).matchAll(/^[^\n]+/gmu);
    let heading: Evidence | null = null;
    for (const line of headings) {
      const text = line[0].trim();
      if (!(text === draft.titleQuote || /^#{1,6}\s/u.test(text) || /^关于.+的通知$/u.test(text)))
        continue;
      const start = from + line.index;
      const found = anchor(source, draft.titleQuote, start, start + line[0].length, true);
      if (!found || !wholeTitle(source.content, found)) continue;
      if (heading) return null;
      heading = found;
    }
    if (heading) return heading;
  }
  const hints = [
    draft.organizerQuote,
    draft.periodQuote,
    ...Object.values(draft.fields ?? {}).map(applicableQuote),
  ].filter(Boolean);
  let match: Evidence | null = null;
  for (let cursor = from; cursor < through; ) {
    const found = anchor(source, draft.titleQuote, cursor, through);
    if (!found) break;
    const line = lineBounds(source.content, found, from, through);
    if (
      wholeTitle(source.content, found) &&
      hints.every((h) => h && source.content.slice(line.start, line.end).includes(h))
    ) {
      if (match) return null;
      match = found;
    }
    cursor = found.start + 1;
  }
  return match;
}

export function groundOpportunityMentions(
  source: SourceVersion,
  metadata: CandidateSource,
  value: unknown,
  from = 0,
  through = Math.min(from + OPPORTUNITY_TEXT_LIMIT, source.content.length),
) {
  if (source.id !== metadata.versionId || source.scope.kind !== "public")
    throw new Error("Invalid source");
  const drafts = OpportunityDrafts.parse(value).opportunities;
  let unanchoredCount = 0;
  const seen = new Set<string>();
  const mentions: OpportunityMention[] = [];
  for (const draft of drafts) {
    const title = locateTitle(source, draft, from, through, drafts.length === 1);
    const organizer = anchor(source, draft.organizerQuote, from, through);
    const period = anchor(source, draft.periodQuote, from, through);
    if (!title || (draft.organizerQuote && !organizer) || (draft.periodQuote && !period)) {
      unanchoredCount++;
      continue;
    }
    const line = lineBounds(source.content, title, from, through);
    const localOnly = drafts.length > 1 || draft.kind === "position";
    if (localOnly && title.quote.includes("\n")) {
      unanchoredCount++;
      continue;
    }
    // Only a second non-overlapping title can make this line ambiguous.
    const before = source.content.slice(line.start, title.start);
    const after = source.content.slice(title.end, line.end);
    const ambiguous = drafts.some(
      (other) =>
        other.titleQuote !== draft.titleQuote &&
        (before.includes(other.titleQuote) || after.includes(other.titleQuote)),
    );
    const scope = proseScope(
      source,
      title,
      localOnly ? line : { start: from, end: through },
      draft.fields ?? {},
      ambiguous,
    );
    // Repeated organization names or years may refer to different events
    // (e.g. a deadline and a participation date). Keep the anchored title.
    const identity = (span: Evidence | null) => {
      if (!span || (localOnly && ambiguous)) return null;
      return localOnly
        ? anchor(source, span.quote, line.start, line.end, true)
        : anchor(source, span.quote, from, through, true);
    };
    const mention = OpportunityMention.parse({
      source: metadata,
      kind: draft.kind,
      title,
      organizer: identity(organizer),
      period: identity(period),
      scope,
    });
    const key = mentionKey(mention);
    if (!seen.has(key)) mentions.push(mention);
    seen.add(key);
  }
  return { mentions, unanchoredCount, limitReached: drafts.length === OPPORTUNITY_MENTION_LIMIT };
}

const normalized = (value: string) =>
  value.normalize("NFC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("en-US");

/** Exact identity suggestions only. Never coalesce unknown cycles, standing
 * opportunities, different types or shared institution names by themselves. */
export function proposalIdentity(m: OpportunityMention): string | null {
  if (
    m.kind === "standing-opportunity" ||
    !m.organizer ||
    !m.period ||
    !calendarYears(m.period.quote).length
  )
    return null;
  return JSON.stringify([
    m.kind,
    normalized(m.title.quote),
    normalized(m.organizer.quote),
    normalized(m.period.quote),
  ]);
}

export function groupOpportunityMentions(
  mentions: OpportunityMention[],
  stableId = (key: string) => key,
): OpportunityProposal[] {
  const byIdentity = new Map<string, Map<string, OpportunityMention>>();
  for (const m of mentions) {
    const key = proposalIdentity(m) ?? mentionKey(m);
    const group = byIdentity.get(key) ?? new Map<string, OpportunityMention>();
    group.set(mentionKey(m), m);
    byIdentity.set(key, group);
  }
  const order = (a: OpportunityMention, b: OpportunityMention) =>
    a.source.versionId.localeCompare(b.source.versionId) ||
    a.title.start - b.title.start ||
    mentionKey(a).localeCompare(mentionKey(b));
  return [...byIdentity.values()]
    .flatMap((group) => {
      const sorted = [...group.values()].sort(order);
      // A repeated title in one listing cannot safely acquire a cross-source review.
      return (canGroupAliases(sorted) ? [sorted] : sorted.map((m) => [m])).map((members) =>
        OpportunityProposal.parse({
          id: stableId(members.map(mentionKey).join("|")),
          title: members[0]!.title.quote,
          kind: members[0]!.kind,
          status: members.length > 1 ? "possible-match" : "single-source",
          mentions: members,
        }),
      );
    })
    .sort((a, b) => order(a.mentions[0]!, b.mentions[0]!));
}

function distinctSources(members: OpportunityMention[]) {
  return (
    members.length >= 2 &&
    members.length <= 4 &&
    new Set(members.map((m) => m.kind)).size === 1 &&
    new Set(members.map((m) => m.source.url)).size === members.length
  );
}

export function canGroupAliases(members: OpportunityMention[]) {
  return (
    distinctSources(members) &&
    compatiblePeriods(
      members.map((m) => ({
        title: m.title.quote,
        period: m.period?.quote,
        timing: m.scope?.fields.timing?.quote,
      })),
    )
  );
}

function consistentProposal(p: OpportunityProposal) {
  const first = p.mentions[0];
  if (!first || p.title !== first.title.quote) return false;
  if (p.status === "single-source")
    return p.mentions.every((m) => m.source.url === first.source.url);
  const identity = proposalIdentity(first);
  return (
    !!identity &&
    p.mentions.length >= 2 &&
    p.mentions.every((m) => proposalIdentity(m) === identity)
  );
}

function validSuggestion(p: OpportunityProposal) {
  return p.status !== "possible-match" || canGroupAliases(p.mentions);
}

export function resolutionMentions(resolution: OpportunityResolution) {
  return resolution.proposals.flatMap((p) => p.mentions);
}

export const StoredOpportunityCheckpoint = z
  .object({
    resolution: StoredResolution,
    reviews: z.record(z.string(), z.enum(["same-opportunity", "keep-separate"])),
    aliases: z.array(z.array(z.string()).min(2).max(4)).optional(),
    accepted: z.array(z.string()).optional(),
  })
  .refine((value) => {
    const { proposals } = value.resolution;
    const mentions = resolutionMentions(value.resolution);
    const keys = value.aliases?.flat() ?? [];
    return (
      new Set(keys).size === keys.length &&
      value.accepted?.every((id) =>
        mentions.some((m) => mentionKey(m) === id && m.scope?.origin === "prose"),
      ) !== false &&
      value.aliases?.every((group) => {
        const members = mentions.filter((m) => group.includes(mentionKey(m)));
        return members.length === group.length && distinctSources(members);
      }) !== false &&
      Object.keys(value.reviews).every((id) =>
        proposals.some(
          (p) =>
            p.id === id &&
            p.status === "possible-match" &&
            !p.mentions.some((m) => keys.includes(mentionKey(m))),
        ),
      )
    );
  }, "Invalid opportunity review");
export type OpportunityCheckpoint = z.infer<typeof StoredOpportunityCheckpoint>;

function compatibleAliases(value: OpportunityCheckpoint, group: string[]) {
  return canGroupAliases(
    resolutionMentions(value.resolution).filter((m) => group.includes(mentionKey(m))),
  );
}

export const OpportunityCheckpoint = StoredOpportunityCheckpoint.refine(
  (v) =>
    v.resolution.proposals.every(validSuggestion) &&
    v.aliases?.every((group) => compatibleAliases(v, group)) !== false,
  "Conflicting saved groups",
);

/** Old checkpoints could contain aliases with conflicting title years and
 * shifted count cells. Keep the rest of the workspace, without transferring
 * the affected decision to different members or to a new set of fields. */
export function reconcileStoredOpportunity(value: OpportunityCheckpoint): OpportunityCheckpoint {
  const aliases = value.aliases?.filter((group) => compatibleAliases(value, group));
  let changed = aliases?.length !== value.aliases?.length;
  const reviews = { ...value.reviews };
  const proposals = value.resolution.proposals.flatMap((p) => {
    const members = p.mentions.map((m) => {
      const scope = m.scope;
      if (
        scope?.origin !== "table-row" ||
        !scope.fields.capacity ||
        validCapacity(scope.fields.capacity.quote)
      )
        return m;
      const fields = { ...scope.fields };
      delete fields.capacity;
      changed = true;
      return { ...m, scope: { ...scope, fields, rejectedCount: scope.rejectedCount + 1 } };
    });
    if (validSuggestion(p)) return [{ ...p, mentions: members }];
    changed = true;
    delete reviews[p.id];
    return members.map((m) => ({
      id: mentionKey(m),
      kind: m.kind,
      title: m.title.quote,
      status: "single-source" as const,
      mentions: [m],
    }));
  });
  if (!changed) return value;
  return OpportunityCheckpoint.parse({
    ...value,
    aliases,
    reviews,
    resolution: { ...value.resolution, proposals },
  });
}
export type OpportunityReview = OpportunityCheckpoint["reviews"][string];

export type OpportunityCandidate = {
  id: string;
  title: string;
  kind: string;
  identityStatus: "user-grouped" | "source-only";
  mentions: OpportunityMention[];
};

/** Identity confirmation never changes a member's evidence. */
export function deriveOpportunityCandidates(value: OpportunityCheckpoint): OpportunityCandidate[] {
  const mentions = resolutionMentions(value.resolution);
  const linked = new Set(value.aliases?.flat());
  const candidates: OpportunityCandidate[] = [];
  for (const keys of value.aliases ?? []) {
    const members = mentions.filter((m) => keys.includes(mentionKey(m)));
    candidates.push({
      id: keys.join("|"),
      title: members[0]!.title.quote,
      kind: members[0]!.kind,
      identityStatus: "user-grouped",
      mentions: members,
    });
  }
  for (const p of value.resolution.proposals) {
    if (p.status === "possible-match" && value.reviews[p.id] === "same-opportunity") {
      candidates.push({
        id: p.id,
        title: p.title,
        kind: p.kind,
        identityStatus: "user-grouped",
        mentions: p.mentions,
      });
    } else {
      for (const m of p.mentions)
        if (!linked.has(mentionKey(m))) {
          candidates.push({
            id: mentionKey(m),
            title: m.title.quote,
            kind: m.kind,
            identityStatus: "source-only",
            mentions: [m],
          });
        }
    }
  }
  return candidates;
}

export function appendOpportunityPage(
  current: OpportunityCheckpoint,
  page: OpportunityResolution,
): OpportunityCheckpoint {
  const prior = current.resolution;
  const next = page.sources[0];
  const old = prior.sources.find((s) => s.source.versionId === next?.source.versionId);
  const a = old?.coverage,
    b = next?.coverage;
  if (
    page.sources.length !== 1 ||
    !a ||
    !b ||
    !old ||
    !next ||
    next.state === "failed" ||
    a.unit !== b.unit ||
    a.total !== b.total ||
    a.through !== b.from ||
    b.through <= a.through
  ) {
    throw new Error("Failed or mismatched continuation");
  }
  const sources = prior.sources.map((s) =>
    s !== old
      ? s
      : {
          ...next,
          coverage: { ...b, from: a.from, skipped: a.skipped + b.skipped },
          textCoverage: a.skipped ? ("partial" as const) : next.textCoverage,
          state: old.mentionCount ? ("complete" as const) : next.state,
          mentionCount: old.mentionCount + next.mentionCount,
          unanchoredCount: old.unanchoredCount + next.unanchoredCount,
        },
  );
  return mergePage(current, page, sources);
}

export function retryFailedSource(
  current: OpportunityCheckpoint,
  page: OpportunityResolution,
): OpportunityCheckpoint {
  const next = page.sources[0];
  const prior = current.resolution;
  const failed = prior.sources.find((s) => s.source.versionId === next?.source.versionId);
  if (
    page.versionIds.length !== 1 ||
    !next ||
    next.state === "failed" ||
    next.coverage?.from !== 0 ||
    failed?.state !== "failed" ||
    failed.mentionCount !== 0 ||
    failed.source.url !== next.source.url
  )
    throw new Error("Expected a new first page of a previously failed source");
  return mergePage(
    current,
    page,
    prior.sources.map((s) => (s === failed ? next : s)),
  );
}

function mergePage(
  current: OpportunityCheckpoint,
  page: OpportunityResolution,
  sources: OpportunityResolution["sources"],
) {
  const prior = current.resolution;
  const proposals = groupOpportunityMentions(
    [...prior.proposals, ...page.proposals].flatMap((p) => p.mentions),
  );
  // Group IDs include all anchors. Never extend a previous review to new members.
  const reviews = Object.fromEntries(
    Object.entries(current.reviews).filter(([id]) => proposals.some((p) => p.id === id)),
  );
  return OpportunityCheckpoint.parse({
    ...current,
    resolution: { ...prior, sources, proposals },
    reviews,
  });
}
