import { verifiesCapture, type Capture } from "../../domain/acquisition";
import type { OpportunityAnalyzer } from "../../ai/opportunities";
import { candidateSource } from "./comparison";
import { groundTableRow, opportunityTable } from "../../domain/opportunity-table";
import {
  groundOpportunityMentions,
  groupOpportunityMentions,
  OPPORTUNITY_MENTION_LIMIT,
  OPPORTUNITY_TEXT_LIMIT,
  OpportunityResolution,
  type OpportunityMention,
} from "../../domain/opportunities";
import type { Coverage } from "../../domain/opportunity-evidence";

type Page = {
  mentions: OpportunityMention[];
  coverage: Coverage;
  limitReached: boolean;
  unanchoredCount: number;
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

/** With no reliable anchor a full proposal batch says nothing about
 * the remaining suffix. Expose a smaller continuation and account for
 * the unresolved prefix, without starting another model request. */
function splitWindow(text: string, from: number, end: number) {
  const middle = from + Math.floor((end - from) / 2);
  const line = text.lastIndexOf("\n", middle) + 1;
  if (line > from && line < end) return line;
  const code = text.charCodeAt(middle);
  const boundary = code >= 0xdc00 && code <= 0xdfff ? middle + 1 : middle;
  return Math.min(end, Math.max(from + 1, boundary));
}

async function resolvePage(
  capture: Capture,
  analyzer: OpportunityAnalyzer | undefined,
  from: number,
  signal?: AbortSignal,
): Promise<Page> {
  const version = capture.version;
  const metadata = candidateSource(capture);
  const table = opportunityTable(version.content);
  const total = table ? table.rows.length : version.content.length;
  if (from && from >= total) throw new InvalidOpportunityCursor();
  const possiblyTruncated =
    capture.captureMethod === "provider-extracted" &&
    [16_000, 24_000].includes(version.content.length);
  if (table) {
    const rows = table.rows.slice(from, from + OPPORTUNITY_MENTION_LIMIT);
    const through = from + rows.length;
    const mentions = rows.flatMap((row) => groundTableRow(row, version, metadata) ?? []);
    return {
      mentions,
      limitReached: through < total,
      unanchoredCount: 0,
      coverage: {
        unit: "rows",
        from,
        through,
        total,
        skipped: rows.length - mentions.length,
        possiblyTruncated: possiblyTruncated || table.incompleteTail,
      },
    };
  }
  if (!analyzer) throw new Error("No configured model");
  const end = pageEnd(version.content, from);
  const window = { ...version, content: version.content.slice(from, end) };
  const draft = await analyzer(window, signal);
  signal?.throwIfAborted();
  const grounded = groundOpportunityMentions(version, metadata, draft, from, end);
  const unresolved = grounded.limitReached && !grounded.mentions.length;
  const through = !grounded.limitReached
    ? end
    : unresolved
      ? splitWindow(version.content, from, end)
      : Math.max(...grounded.mentions.map((m) => m.title.end));
  return {
    ...grounded,
    coverage: {
      unit: "characters",
      from,
      through,
      total,
      skipped: unresolved ? through - from : 0,
      possiblyTruncated,
    },
  };
}

export async function resolveOpportunities(
  captures: Capture[],
  analyzer?: OpportunityAnalyzer,
  signal?: AbortSignal,
  cursor = 0,
) {
  // Workers write to the input index, so completion order never changes source identity.
  const results: OpportunityResolution["sources"] = [];
  const mentions: OpportunityMention[][] = [];
  let next = 0;
  async function worker() {
    while (next < captures.length) {
      signal?.throwIfAborted();
      const index = next++,
        capture = captures[index]!;
      if (!verifiesCapture(capture)) throw new Error("Invalid public snapshot");
      const source = candidateSource(capture);
      try {
        const page = await resolvePage(capture, analyzer, cursor, signal);
        const { coverage, limitReached, unanchoredCount } = page;
        mentions[index] = page.mentions;
        results[index] = {
          source,
          coverage,
          limitReached,
          unanchoredCount,
          mentionCount: page.mentions.length,
          textCoverage:
            coverage.through < coverage.total || coverage.skipped > 0 || coverage.unit === "rows"
              ? "partial"
              : "full",
          state: page.mentions.length ? "complete" : "no-mentions",
        };
      } catch (error) {
        // A provider timeout can also be an AbortError. A user cancellation
        // ends the batch, a failed provider request affects only its source.
        if (error instanceof InvalidOpportunityCursor || signal?.aborted) throw error;
        mentions[index] = [];
        results[index] = {
          source,
          textCoverage: "partial",
          state: "failed",
          failure: analyzer ? "analysis-failed" : "model-unconfigured",
          mentionCount: 0,
          unanchoredCount: 0,
          limitReached: false,
        };
      }
    }
  }
  await Promise.all([worker(), worker()]);
  signal?.throwIfAborted();
  return OpportunityResolution.parse({
    versionIds: captures.map((c) => c.version.id),
    sources: results,
    proposals: groupOpportunityMentions(mentions.flat()),
  });
}
