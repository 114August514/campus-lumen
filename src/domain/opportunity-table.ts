import type { SourceVersion, Evidence } from "./evidence";
import type { Field, OpportunityScope } from "./opportunity-evidence";
import type { CandidateSource } from "./comparison";
import type { OpportunityMention } from "./opportunities";

type Column = Field | "title" | "organizer";
const headings: Record<Column, RegExp> = {
  title:
    /^(?:internship project|project title|position(?: title)?|job title|岗位(?:名称)?|实习项目|课题名称)$/iu,
  organizer: /^(?:school|organization|department|学院|单位|主办方)$/iu,
  supervisor: /^(?:host professor|supervisor|mentor|导师(?:姓名)?|指导老师)$/iu,
  topic: /^(?:research field|research area|topic|研究方向|方向|岗位职责)$/iu,
  eligibility: /^(?:requirements?|eligibility|qualifications|申请条件|岗位要求|要求)$/iu,
  prerequisites: /^(?:prerequisites|先修条件|身份要求)$/iu,
  documents: /^(?:documents|application materials|申请材料)$/iu,
  timing: /^(?:(?:internship |project )?period|dates|实习时间|参与时间|时间)$/iu,
  deadline: /^(?:application deadline|deadline|申请截止时间|截止日期|报名时间)$/iu,
  location: /^(?:campus|location|地点|校区)$/iu,
  capacity: /^(?:number of interns|vacancies|名额|人数)$/iu,
  cost: /^(?:fees?|funding|stipend|费用|资助)$/iu,
};

type Line = { start: number; text: string };
type Row = Line & { columns: (Column | undefined)[] };
// Normalise only for recognising a repeated schema. Data cells and offsets
// always refer to the unmodified line from the snapshot.
function headingKey(line: string) {
  return line
    .slice(1, -1)
    .split("|")
    .map((h) => h.trim().replace(/\s+/gu, " ").toLowerCase())
    .join("|");
}

function header(key: string) {
  const cells = key.split("|");
  const names = Object.keys(headings) as Column[];
  const columns = cells.map((cell) => names.find((name) => headings[name].test(cell)));
  const known = columns.filter(Boolean);
  if (!columns.includes("title") || known.length < 2 || known.length !== new Set(known).size)
    return;
  return columns;
}

/** Only explicit pipe tables with a known opportunity heading and delimiter
 * qualify. A physical row is atomic, even when it lists several subtopics. */
export function opportunityTable(content: string) {
  const rows: Row[] = [];
  let columns: Row["columns"] | undefined;
  let recognized = false;
  let incompleteTail = false;
  const last = content.trimEnd().length;
  const lines = content.split("\n");
  const knownHeaders = new Map<string, Row["columns"]>();
  let offset = 0;
  for (const [index, line] of lines.entries()) {
    const text = line.trim();
    const start = offset + line.indexOf(text);
    offset += line.length + 1;
    if (!text.startsWith("|")) {
      columns = undefined;
      continue;
    }
    const delimiter = /^(\|\s*:?-{3,}:?\s*)+\|$/u;
    const next = lines[index + 1]?.trim() ?? "";
    const key = text.endsWith("|") ? headingKey(text) : "";
    if (delimiter.test(next)) {
      // A following table always starts a new schema, even without a blank line.
      columns = key && text.split("|").length === next.split("|").length ? header(key) : undefined;
      if (columns) {
        knownHeaders.set(key, columns);
        recognized = true;
      }
      continue;
    }
    if (delimiter.test(text)) continue;
    if (knownHeaders.has(key)) {
      columns = knownHeaders.get(key);
      continue;
    }
    if (!columns) continue;
    rows.push({ start, text, columns });
    if (start + text.length === last && !text.endsWith("|")) incompleteTail = true;
  }
  return recognized ? { rows, incompleteTail } : null;
}

// Require an entire count expression, not a numeric prefix from a title.
export function validCapacity(value: string) {
  return /^(?:(?:up to|at most|about|约|最多)\s*)?(?:\d+(?:\s*[-–—~至]\s*\d+)?|[一二两三四五六七八九十百]+|若干|不限|one|two|three|four|five|six|seven|eight|nine|ten|unlimited)(?:\s*(?:人|位|名|名学生|interns?|students?|positions?|places?))?$/iu.test(
    value,
  );
}

export function heldTableRow(member: OpportunityMention) {
  return member.scope?.origin === "table-row" && member.scope.rejectedCount > 0;
}

export function groundTableRow(
  row: Row,
  source: SourceVersion,
  metadata: CandidateSource,
): OpportunityMention | null {
  if (!row.text.endsWith("|") || row.text.includes("\\|")) return null;
  const cells = row.text.slice(1, -1).split("|");
  if (cells.length !== row.columns.length) return null;
  let offset = row.start + 1;
  let title: Evidence | null = null;
  let organizer: Evidence | null = null;
  const fields: OpportunityScope["fields"] = {};
  let rejectedCount = 0;
  for (const [index, cell] of cells.entries()) {
    const column = row.columns[index];
    const quote = cell.trim();
    const start = offset + cell.indexOf(quote);
    offset += cell.length + 1;
    if (!column || !quote || /^(?:[-—–]+|n\/?a|tbd|待定|暂无|未知)$/iu.test(quote)) continue;
    if (quote.length > 2048) return null;
    // PDF extractors can shift part of a project title into the count
    // column while leaving the number of cells unchanged. Do not repair it
    // by inference or pass the suspicious row into assessment.
    if (column === "capacity" && !validCapacity(quote)) {
      rejectedCount++;
      continue;
    }
    const span = { sourceVersionId: source.id, start, end: start + quote.length, quote };
    if (column === "title") title = span;
    else if (column === "organizer") organizer = span;
    else fields[column] = span;
  }
  if (!title) return null;
  return {
    source: metadata,
    kind: "position",
    title,
    organizer,
    period: fields.timing ?? null,
    scope: {
      origin: "table-row",
      start: row.start,
      end: row.start + row.text.length,
      fields,
      rejectedCount,
    },
  };
}
