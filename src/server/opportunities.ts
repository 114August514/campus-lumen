import { createHash } from "node:crypto";
import type { Capture } from "../acquisition";
import { verifiesCapture } from "../acquisition";
import type { OpportunityAnalyzer } from "../ai/opportunities";
import { candidateSource } from "./comparison";
import { groundOpportunityMentions, groupOpportunityMentions, OPPORTUNITY_TEXT_LIMIT, OpportunityResolution, type OpportunityMention } from "../opportunities";

export async function resolveOpportunities(captures:Capture[],analyzer:OpportunityAnalyzer,signal?:AbortSignal) {
  const results: OpportunityResolution["sources"] = new Array(captures.length);
  const mentions: OpportunityMention[][]=new Array(captures.length);
  let next=0;
  async function worker() {
    while(next<captures.length) {
      signal?.throwIfAborted();
      const index=next++, capture=captures[index]!;
      if (!verifiesCapture(capture)) throw new Error("Invalid public snapshot");
      const source=candidateSource(capture);
      const textCoverage=capture.version.content.length>OPPORTUNITY_TEXT_LIMIT?"partial" as const:"full" as const;
      try {
        const grounded=groundOpportunityMentions(capture.version,source,await analyzer(capture.version,signal));
        signal?.throwIfAborted();
        mentions[index]=grounded.mentions;
        results[index]={source,textCoverage,state:grounded.mentions.length?"complete":grounded.unanchoredCount?"failed":"no-mentions",mentionCount:grounded.mentions.length,unanchoredCount:grounded.unanchoredCount,limitReached:grounded.limitReached};
      } catch(error) {
        if(signal?.aborted || (error instanceof Error && error.name==="AbortError")) throw error;
        mentions[index]=[];
        results[index]={source,textCoverage,state:"failed",mentionCount:0,unanchoredCount:0,limitReached:false};
      }
    }
  }
  await Promise.all([worker(),worker()]);
  return OpportunityResolution.parse({
    versionIds:captures.map(c=>c.version.id),sources:results,
    proposals:groupOpportunityMentions(mentions.flat(),key=>createHash("sha256").update(key).digest("hex")),
  });
}
