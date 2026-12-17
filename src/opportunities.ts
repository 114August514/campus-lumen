import { z } from "zod";
import { Evidence, Opportunity, type SourceVersion, verifiesEvidence } from "./domain";
import { CandidateSource } from "./comparison";

const versionId = z.string().regex(/^[a-f0-9]{64}$/u);
export const OpportunityRequest = z.object({
  versionIds: z.array(versionId).min(1).max(4),
}).strict().refine(r => new Set(r.versionIds).size === r.versionIds.length, "Duplicate source version");
const identityText = z.string().trim().min(1).max(240);
export const OPPORTUNITY_MENTION_LIMIT=12;
export const OpportunityDrafts = z.object({
  opportunities: z.array(z.object({
    kind: z.enum(["program", "position", "standing-opportunity", "competition", "other"]),
    titleQuote: identityText,
    organizerQuote: identityText.nullable(),
    periodQuote: identityText.nullable(),
  }).strict()).max(OPPORTUNITY_MENTION_LIMIT),
}).strict();
export const OpportunityMention = z.object({
  source: CandidateSource,
  kind: z.enum(["program", "position", "standing-opportunity", "competition", "other"]),
  title: Evidence,
  organizer: Evidence.nullable(),
  period: Evidence.nullable(),
});
export type OpportunityMention = z.infer<typeof OpportunityMention>;
export const OpportunityProposal = Opportunity.pick({id:true,title:true,kind:true}).extend({
  status: z.enum(["single-source", "possible-match"]),
  mentions: z.array(OpportunityMention).min(1),
});
export type OpportunityProposal = z.infer<typeof OpportunityProposal>;
export const OpportunityResolution = z.object({
  versionIds: z.array(versionId),
  sources: z.array(z.object({
    source: CandidateSource,
    state: z.enum(["complete","no-mentions","failed"]),
    textCoverage: z.enum(["full","partial"]),
    unanchoredCount: z.number().int().nonnegative(),
    mentionCount: z.number().int().nonnegative(),
    limitReached: z.boolean().default(false),
  })),
  proposals: z.array(OpportunityProposal),
}).superRefine((value,ctx)=>{
  const ids=new Set(value.versionIds);
  const sourceIds=value.sources.map(s=>s.source.versionId);
  const proposalIds=value.proposals.map(p=>p.id);
  if(ids.size!==value.versionIds.length||sourceIds.length!==ids.size||new Set(sourceIds).size!==ids.size||
    sourceIds.some(id=>!ids.has(id))||new Set(proposalIds).size!==proposalIds.length||
    value.proposals.some(p=>p.mentions.some(m=>!ids.has(m.source.versionId)||
      [m.title,m.organizer,m.period].some(e=>e!==null&&e.sourceVersionId!==m.source.versionId)))) {
    ctx.addIssue({code:"custom",message:"Opportunity provenance mismatch"});
  }
});
export type OpportunityResolution = z.infer<typeof OpportunityResolution>;

export const OpportunityCheckpoint = z.object({
  resolution: OpportunityResolution,
  reviews: z.record(z.string(),z.enum(["same-opportunity","keep-separate"])),
}).refine(value=>Object.keys(value.reviews).every(id=>value.resolution.proposals.some(p=>p.id===id&&p.status==="possible-match")),"Review must refer to an existing grouping suggestion");
export type OpportunityCheckpoint = z.infer<typeof OpportunityCheckpoint>;
export type OpportunityReview = OpportunityCheckpoint["reviews"][string];

export const OPPORTUNITY_TEXT_LIMIT = 16000;
const normalized = (value: string) => value.normalize("NFC").trim().replace(/\s+/gu," ").toLocaleLowerCase("en-US");

/** An exact text span anchors a proposed field; it does not verify its semantic role. */
function anchor(source: SourceVersion, quote: string | null): Evidence | null {
  if (!quote) return null;
  const visible = source.content.slice(0, OPPORTUNITY_TEXT_LIMIT);
  const start = visible.indexOf(quote);
  if (start < 0) return null;
  const evidence = {sourceVersionId:source.id,start,end:start+quote.length,quote};
  return verifiesEvidence(evidence,source) ? evidence : null;
}
export function groundOpportunityMentions(source: SourceVersion, metadata: z.infer<typeof CandidateSource>, value: unknown) {
  if (source.id !== metadata.versionId || source.scope.kind !== "public") throw new Error("Invalid source");
  const mentions: OpportunityMention[] = [];
  let unanchoredCount = 0;
  const drafts=OpportunityDrafts.parse(value).opportunities;
  for (const draft of drafts) {
    const title=anchor(source,draft.titleQuote);
    const organizer=anchor(source,draft.organizerQuote);
    const period=anchor(source,draft.periodQuote);
    if (!title || (draft.organizerQuote && !organizer) || (draft.periodQuote && !period)) {
      unanchoredCount++; continue;
    }
    const mention=OpportunityMention.parse({source:metadata,kind:draft.kind,title,organizer,period});
    const key=JSON.stringify([mention.kind,title.start,organizer?.start,period?.start]);
    if (!mentions.some(m=>JSON.stringify([m.kind,m.title.start,m.organizer?.start,m.period?.start])===key)) mentions.push(mention);
  }
  return {mentions,unanchoredCount,limitReached:drafts.length===OPPORTUNITY_MENTION_LIMIT};
}

/** Exact identity suggestions only. Never coalesce unknown cycles, standing
 * opportunities, different types or shared institution names by themselves. */
export function proposalIdentity(m: OpportunityMention): string | null {
  if (m.kind==="standing-opportunity" || !m.organizer || !m.period || !/\b20\d{2}\b/u.test(m.period.quote)) return null;
  return JSON.stringify([m.kind,normalized(m.title.quote),normalized(m.organizer.quote),normalized(m.period.quote)]);
}
export function groupOpportunityMentions(mentions: OpportunityMention[], stableId: (key:string)=>string): OpportunityProposal[] {
  const byIdentity=new Map<string,OpportunityMention[]>();
  for (const m of mentions) {
    const singleKey=JSON.stringify(["single",m.source.versionId,m.kind,m.title.start,m.organizer?.start,m.period?.start]);
    const key=proposalIdentity(m) ?? singleKey;
    const group=byIdentity.get(key)??[];
    if (!group.some(old=>old.source.versionId===m.source.versionId && old.title.start===m.title.start && old.organizer?.start===m.organizer?.start && old.period?.start===m.period?.start)) group.push(m);
    byIdentity.set(key,group);
  }
  return [...byIdentity.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,members])=>{
    const sorted=[...members].sort((a,b)=>a.source.versionId.localeCompare(b.source.versionId)||a.title.start-b.title.start);
    return OpportunityProposal.parse({
      id:stableId(key),title:sorted[0]!.title.quote,kind:sorted[0]!.kind,
      status:new Set(sorted.map(m=>m.source.url)).size>1?"possible-match":"single-source",mentions:sorted,
    });
  });
}

/** Effective candidate partition for downstream assessment. Pending and rejected
 * merge suggestions never transfer facts across documents. A user-confirmed
 * grouping records identity intent, not verified factual or eligibility claims.
 */
export function deriveOpportunityCandidates(value:OpportunityCheckpoint) {
  return value.resolution.proposals.flatMap<{id:string;title:string;kind:string;identityStatus:"user-grouped"|"source-only";mentions:OpportunityMention[]}>(p=>{
    if(p.status==="possible-match" && value.reviews[p.id]==="same-opportunity") {
      return [{id:p.id,title:p.title,kind:p.kind,identityStatus:"user-grouped" as const,mentions:p.mentions}];
    }
    return p.mentions.map(m=>({
      id:[p.id,m.source.versionId,m.title.start,m.organizer?.start??"none",m.period?.start??"none"].join(":"),
      title:m.title.quote,kind:p.kind,identityStatus:"source-only" as const,mentions:[m],
    }));
  });
}
