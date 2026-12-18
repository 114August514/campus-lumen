import { z } from "zod";
import { Evidence, Requirement, type SourceVersion, verifiesEvidence } from "./domain";

const versionId = z.string().regex(/^[a-f0-9]{64}$/u);
const status = z.enum(["met", "violated", "unknown", "conflicting"]);
export const ComparisonRequest = z.object({
  versionId,
  requirements: z.array(Requirement.refine(r => r.origin === "user" && r.description.length <= 500)).min(1).max(12),
}).strict().refine(r => new Set(r.requirements.map(x => x.id)).size === r.requirements.length, "Duplicate requirement id");
export type ComparisonRequest = z.infer<typeof ComparisonRequest>;

export const AssessmentDrafts = z.object({ assessments: z.array(z.object({
  requirementId: z.string().min(1).max(200),
  status,
  reason: z.string().trim().min(1).max(500),
  quotes: z.array(z.string().min(1).max(800)).max(3),
})).max(12) });
const AssessmentRow = z.object({
  requirement: Requirement,
  status,
  reason: z.string(),
  evidence: z.array(Evidence),
});
export const CandidateSource = z.object({
  versionId, title: z.string(), url: z.string().url(), acquiredAt: z.iso.datetime({offset:true}),
});
export type CandidateSource = z.infer<typeof CandidateSource>;
export const ComparisonWarning = z.object({
  code: z.enum(["historical-period", "eligibility-scope"]),
  requirementId: z.string().min(1),
  message: z.string().trim().min(1).max(500),
  evidence: z.array(Evidence).min(1).max(3),
});
export type ComparisonWarning = z.infer<typeof ComparisonWarning>;
export const CandidateComparison = z.object({
  source: CandidateSource,
  textCoverage: z.enum(["full", "partial"]),
  assessments: z.array(AssessmentRow),
  warnings: z.array(ComparisonWarning).default([]),
  modelStatus: z.enum(["complete", "unavailable"]).default("complete"),
});
export type CandidateComparison = z.infer<typeof CandidateComparison>;
export const ComparisonSources = z.object({ sources: z.array(CandidateSource) });

function evidenceAt(source: SourceVersion, match: RegExpExecArray): Evidence {
  return Evidence.parse({
    sourceVersionId: source.id,
    start: match.index,
    end: match.index + match[0].length,
    quote: match[0],
  });
}

function firstMatches(source: SourceVersion, patterns: RegExp[], limit = 3): Evidence[] {
  const found: Evidence[] = [];
  for (const pattern of patterns) {
    const match = pattern.exec(source.content);
    if (!match) continue;
    const evidence = evidenceAt(source, match);
    if (!found.some(item => item.start === evidence.start && item.end === evidence.end)) found.push(evidence);
    if (found.length >= limit) break;
  }
  return found;
}

/** Only an unambiguous target can trigger a deterministic mismatch.
 * Alternatives (e.g. Summer 2026 or 2027) need interpretation as a whole. */
export function summerYears(description: string): string[] {
  const match = description.match(/\b(20\d{2})\s*年?\s*(?:暑期|暑假|夏季)|(?:暑期|暑假|夏季)\s*(20\d{2})\s*年?|\bsummer(?:\s+(?:research|program|programme|internship))?\s+(20\d{2})\b|\b(20\d{2})\s+summer(?:\s+(?:research|program|programme|internship))?\b/iu);
  return match ? [...new Set(description.match(/(?<!\d)20\d{2}(?!\d)/gu))] : [];
}

export function targetYear(description: string): string | null {
  const years=summerYears(description);
  return years.length===1 ? years[0]! : null;
}

export function isLocalUndergraduate(description: string) {
  return /(?:中国大陆|大陆|中国籍|中科大|中国科学技术大学|本校|国内).{0,32}(?:本科生|本科|大二|在读)|(?:本科生|本科|大二|在读).{0,32}(?:中国大陆|大陆|中国籍|中科大|中国科学技术大学|本校|国内)/iu.test(description);
}

/** Deterministic high-signal guardrails. These flag explicit temporal/scope conflicts;
 * they do not establish source authority or infer facts from missing information.
 */
export function detectComparisonWarnings(
  source: SourceVersion,
  requirements: ComparisonRequest["requirements"],
  processedCharacters = source.content.length,
): ComparisonWarning[] {
  const visible = source.content.slice(0, processedCharacters);
  const boundedSource = { ...source, content: visible };
  const warnings: ComparisonWarning[] = [];
  const yearPatterns = [
    /\b20\d{2}\s*年?\s*(?:暑期|暑假|夏季)(?:\s*(?:科研|研究|实践|项目|计划|招募))?/giu,
    /(?:暑期|暑假|夏季)\s*20\d{2}\s*年?/giu,
    /\bsummer(?:\s+(?:research|program|programme|internship))?\s+20\d{2}\b/giu,
    /\b20\d{2}\s+summer(?:\s+(?:research|program|programme|internship))?\b/giu,
  ];
  for (const requirement of requirements) {
    if (requirement.importance === "unresolved") continue;
    const year = targetYear(requirement.description);
    if (year) {
      const matches: RegExpExecArray[] = [];
      for (const pattern of yearPatterns) {
        pattern.lastIndex = 0;
        for (let match = pattern.exec(visible); match; match = pattern.exec(visible)) {
          if (!matches.some(item => item.index === match!.index)) matches.push(match);
        }
      }
      const eventYears = [...new Set(matches.map(match => match[0].match(/20\d{2}/u)?.[0]).filter(Boolean))];
      const mismatches = matches.filter(match => match[0].match(/20\d{2}/u)?.[0] !== year);
      if (mismatches.length && !eventYears.includes(year)) {
        const uniqueMismatches = mismatches.filter((match,index,all)=>all.findIndex(item=>item[0]===match[0])===index);
        const evidence = uniqueMismatches.slice(0, 2).map(match => evidenceAt(boundedSource, match));
        warnings.push({
          code: "historical-period",
          requirementId: requirement.id,
          message: `来源明确指向 ${eventYears.join("、")} 年暑期，与目标 ${year} 年不一致。这是往期信息，可作流程参考，但不能当作目标年份的招募机会。`,
          evidence,
        });
      }
    }

    if (isLocalUndergraduate(requirement.description)) {
      const patterns = [
        /international\s+(?:participants?|students?|visitors?|applicants?)/giu,
        /passport(?:\s+(?:data\s+page|page|copy))?/giu,
        /visa(?:\s+application)?/giu,
        /incoming(?:\s+(?:students?|visitors?))?/giu,
        /国际(?:学生|来访者|申请人)/gu,
        /护照/gu,
        /签证/gu,
      ];
      const evidence = firstMatches(boundedSource, patterns, 3);
      const hasInternational = evidence.some(item => /international|国际/u.test(item.quote));
      const hasPassport = evidence.some(item => /passport|护照/iu.test(item.quote));
      const hasVisa = evidence.some(item => /visa|签证/iu.test(item.quote));
      const hasIncoming = evidence.some(item => /incoming/iu.test(item.quote));
      if (evidence.length && ((hasInternational && (hasPassport || hasVisa || hasIncoming)) || (hasPassport && hasVisa))) {
        warnings.push({
          code: "eligibility-scope",
          requirementId: requirement.id,
          message: "来源提及国际来访者、护照或签证等身份/入境前提，不能据此认定中国大陆或本校在读本科生符合资格。请向主办方核实适用对象。",
          evidence,
        });
      }
    }
  }
  return warnings;
}

/** Match proposals are not verified claims. Deterministic risk guardrails take precedence;
 * all other missing or ungrounded judgments remain unknown.
 */
export function groundAssessments(
  source: SourceVersion,
  requirements: ComparisonRequest["requirements"],
  value: unknown,
  processedCharacters: number,
  warnings: ComparisonWarning[] = detectComparisonWarnings(source, requirements, processedCharacters),
) {
  const drafts = AssessmentDrafts.parse(value).assessments;
  const visible = source.content.slice(0, processedCharacters);
  return requirements.map(requirement => {
    const unknown = (reason: string, evidence: Evidence[] = []) => ({ requirement, status: "unknown" as const, reason, evidence });
    if (requirement.importance === "unresolved") return unknown("用户尚未确定此条件，不作符合性判断。");
    const risk = warnings.find(item => item.requirementId === requirement.id);
    if (risk?.code === "historical-period") return {
      requirement, status: "violated" as const, reason: risk.message, evidence: risk.evidence,
    };
    if (risk?.code === "eligibility-scope") return unknown(risk.message, risk.evidence);
    const matches = drafts.filter(d => d.requirementId === requirement.id);
    if (matches.length !== 1) return unknown("模型未提供唯一评估。");
    const draft = matches[0]!;
    if (draft.status === "unknown") return unknown("现有资料不足以判断；需要进一步核验。");
    const evidence = [...new Set(draft.quotes)].flatMap(quote => {
      const start = visible.indexOf(quote);
      if (start < 0) return [];
      const span = { sourceVersionId: source.id, start, end: start + quote.length, quote };
      return verifiesEvidence(span, source) ? [span] : [];
    });
    if (!evidence.length || evidence.length !== new Set(draft.quotes).size || (draft.status === "conflicting" && evidence.length < 2))
      return unknown("未能定位完整的原文依据；保留未知。");
    return { requirement, status: draft.status, reason: draft.reason, evidence };
  });
}
