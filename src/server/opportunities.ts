import { verifiesCapture, type Capture } from "../acquisition";
import type { OpportunityAnalyzer } from "../ai/opportunities";
import { candidateSource } from "./comparison";
import { groundTableRow, opportunityTable } from "../opportunity-table";
import { groundOpportunityMentions, groupOpportunityMentions, OPPORTUNITY_MENTION_LIMIT, OPPORTUNITY_TEXT_LIMIT,
  OpportunityResolution, type OpportunityMention } from "../opportunities";
import type { Coverage } from "../opportunity-evidence";

type Page = {
  mentions: OpportunityMention[]; coverage: Coverage; limitReached: boolean; unanchoredCount: number;
};
export class InvalidOpportunityCursor extends Error {}

function pageEnd(text: string, from: number) {
  let end = Math.min(text.length, from + OPPORTUNITY_TEXT_LIMIT);
  if (end < text.length) {
    const lineEnd = text.lastIndexOf("\n", end - 1) + 1;
    if (lineEnd > from) end = lineEnd;
    else if (/[\uD800-\uDBFF]/u.test(text[end - 1]!)) end--;
  }
  return end;
}

async function resolvePage(capture: Capture, analyzer: OpportunityAnalyzer | undefined,
  from: number, signal?: AbortSignal): Promise<Page> {
  const version = capture.version;
  const metadata = candidateSource(capture);
  const table = opportunityTable(version.content);
  const total = table ? table.rows.length : version.content.length;
  if (from && from >= total) throw new InvalidOpportunityCursor();
  const possiblyTruncated = capture.captureMethod === "provider-extracted" &&
    [16_000, 24_000].includes(version.content.length);
  if (table) {
    const rows = table.rows.slice(from, from + OPPORTUNITY_MENTION_LIMIT);
    const through = from + rows.length;
    const mentions = rows.flatMap(row => groundTableRow(row, version, metadata) ?? []);
    return {
      mentions, limitReached: through < total, unanchoredCount: 0,
      coverage:{unit:"rows", from, through, total, skipped: rows.length - mentions.length,
        possiblyTruncated: possiblyTruncated || table.incompleteTail},
    };
  }
  if (!analyzer) throw new Error("No configured model");
  const end = pageEnd(version.content, from);
  const window = {...version, content:version.content.slice(from, end)};
  const draft = await analyzer(window, signal);
  signal?.throwIfAborted();
  const grounded = groundOpportunityMentions(version, metadata, draft, from, end);
  // A saturated page resumes after the last anchored title, not the end of
  // the prompt. This can revisit prose but never skips the rest of that page.
  const through = grounded.limitReached && grounded.mentions.length ?
    Math.max(...grounded.mentions.map(m=>m.title.end)) : end;
  return {...grounded, coverage:{unit:"characters", from, through, total, skipped:0, possiblyTruncated}};
}

export async function resolveOpportunities(captures:Capture[], analyzer?:OpportunityAnalyzer, signal?:AbortSignal, cursor = 0) {
  const results: OpportunityResolution["sources"] = new Array(captures.length);
  const mentions: OpportunityMention[][] = new Array(captures.length);
  let next = 0;
  async function worker() {
    while (next < captures.length) {
      signal?.throwIfAborted();
      const index = next++, capture = captures[index]!;
      if (!verifiesCapture(capture)) throw new Error("Invalid public snapshot");
      const source = candidateSource(capture);
      try {
        const page = await resolvePage(capture, analyzer, cursor, signal);
        const {coverage, limitReached, unanchoredCount} = page;
        mentions[index] = page.mentions;
        results[index] = {source, coverage, limitReached, unanchoredCount, mentionCount:page.mentions.length,
          textCoverage:coverage.through < coverage.total || coverage.unit === "rows" ? "partial" : "full",
          state:page.mentions.length ? "complete" : "no-mentions"};
      } catch (error) {
        // A provider timeout can also be an AbortError. A user cancellation
        // ends the batch, a failed provider request affects only its source.
        if (error instanceof InvalidOpportunityCursor || signal?.aborted) throw error;
        mentions[index] = [];
        results[index] = {source,textCoverage:"partial",state:"failed",failure:analyzer ? "analysis-failed" : "model-unconfigured",mentionCount:0,unanchoredCount:0,limitReached:false};
      }
    }
  }
  await Promise.all([worker(),worker()]);
  signal?.throwIfAborted();
  return OpportunityResolution.parse({
    versionIds:captures.map(c=>c.version.id),sources:results,proposals:groupOpportunityMentions(mentions.flat()),
  });
}
