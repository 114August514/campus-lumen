import { z } from "zod";
import { Evidence, type SourceVersion, verifiesEvidence } from "./domain";

export const fieldLabels = {
  supervisor: "导师", topic: "研究方向或任务", eligibility: "申请条件", prerequisites: "先修或身份要求", documents: "申请材料",
  timing: "参与时间", deadline: "申请时间", location: "地点", capacity: "名额", cost: "费用与资助",
} as const;
export const Field = z.enum(Object.keys(fieldLabels) as (keyof typeof fieldLabels)[]);
export type Field = z.infer<typeof Field>;
export const FieldQuotes = z.partialRecord(Field, z.string().trim().min(1).max(800).nullable());

export const OpportunityScope = z.object({
  origin: z.enum(["table-row", "prose"]),
  start: z.int().nonnegative(),
  end: z.int().positive(),
  fields: z.partialRecord(Field, Evidence),
  rejectedCount: z.int().nonnegative(),
}).strict().refine(s => s.start < s.end, "Empty scope");
export type OpportunityScope = z.infer<typeof OpportunityScope>;

export const Coverage = z.object({
  unit: z.enum(["rows", "characters"]),
  from: z.int().nonnegative(),
  through: z.int().nonnegative(),
  total: z.int().nonnegative(),
  skipped: z.int().nonnegative(),
  possiblyTruncated: z.boolean(),
}).strict().refine(c => c.from <= c.through && c.through <= c.total, "Invalid coverage");
export type Coverage = z.infer<typeof Coverage>;

export function insideScope(e: Evidence, scope: OpportunityScope, versionId: string) {
  return e.sourceVersionId === versionId && e.start >= scope.start && e.end <= scope.end &&
    e.end - e.start === e.quote.length;
}

/** Coordinates always refer to the immutable snapshot, including on later pages. */
export function anchor(source: SourceVersion, quote: string | null, start: number, end: number, unique = false): Evidence | null {
  if (!quote) return null;
  const index = source.content.indexOf(quote, start);
  if (index < start || index + quote.length > end) return null;
  const next = unique ? source.content.indexOf(quote, index + 1) : -1;
  if (next >= 0 && next + quote.length <= end) return null;
  const span = { sourceVersionId: source.id, start: index, end: index + quote.length, quote };
  return verifiesEvidence(span, source) ? span : null;
}

/** No implicit text between excerpts belongs to the opportunity. Only the
 * title and named spans can ever be assessed, after explicit prose review. */
export function proseScope(
  source: SourceVersion, title: Evidence, bounds: {start: number; end: number},
  quotes: z.infer<typeof FieldQuotes>, sharedLine: boolean,
): OpportunityScope {
  const fields: OpportunityScope["fields"] = {};
  let rejectedCount = 0;
  for (const key of Field.options) {
    const quote = quotes[key];
    if (!quote) continue;
    const evidence = !sharedLine && anchor(source, quote, bounds.start, bounds.end, true);
    if (evidence) fields[key] = evidence;
    else rejectedCount++;
  }
  const spans = [title, ...Object.values(fields)];
  return {
    origin: "prose", start: Math.min(...spans.map(e => e.start)), end: Math.max(...spans.map(e => e.end)),
    fields, rejectedCount,
  };
}

export function lineBounds(text: string, title: Evidence, from: number, through: number) {
  const next = text.indexOf("\n", title.end);
  return {start: Math.max(from, text.lastIndexOf("\n", title.start - 1) + 1),
    end: next < 0 ? through : Math.min(through, next)};
}
