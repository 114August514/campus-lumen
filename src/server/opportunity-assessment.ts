import type { ScopeReceipts } from "./scope-receipts";
import { verifiesCapture, type Capture } from "../acquisition";
import { verifiesEvidence } from "../domain";
import type { OpportunityAssessor, AssessmentInput } from "../ai/opportunity-assessment";
import { isLocalUndergraduate, summerYears, targetYear } from "../comparison";
import { OPPORTUNITY_TEXT_LIMIT } from "../opportunities";
import { groundTableRow, opportunityTable } from "../opportunity-table";
import { lineBounds, PROSE_FIELD_LIMIT } from "../opportunity-evidence";
import { candidateSource } from "./comparison";
import { Citation, distinctCitations, evidenceOf, OpportunityAssessment, DraftEnvelope, ScopedDraft, validCitations,
  type AssessmentTarget, type OpportunityAssessmentRequest, type ScopedRow } from "../opportunity-assessment";

export class InvalidAssessmentScope extends Error {}
export class MissingAssessor extends Error {}

/** Rebuild structured rows from the server's snapshot. A client cannot
 * bypass row isolation by relabelling a table as reviewed prose. */
export function verifiesTarget(capture: Capture, target: AssessmentTarget) {
  const {version} = capture;
  const {scope, title} = target;
  if (!verifiesCapture(capture) || !verifiesEvidence(title,version)) return false;
  const table = opportunityTable(version.content);
  if (table) {
    const row = table.rows.find(r=>r.start===scope.start);
    const member = row && groundTableRow(row,version,candidateSource(capture));
    if (!member?.scope || member.scope.rejectedCount || member.kind!==target.kind || scope.origin!=="table-row" ||
        scope.end!==member.scope.end || scope.rejectedCount!==0) return false;
    const original = {...member,scope:member.scope,proseReviewed:false};
    return Citation.options.every(key=>{
      const a = evidenceOf(target,key), b = evidenceOf(original,key);
      return !a || !b ? a===b : a.start===b.start && a.end===b.end && a.quote===b.quote && a.sourceVersionId===b.sourceVersionId;
    });
  }
  if (scope.origin!=="prose" || !target.proseReviewed || title.quote.length>240 ||
      scope.end-scope.start>OPPORTUNITY_TEXT_LIMIT) return false;
  const fields = Object.values(scope.fields);
  if (!fields.every(e=>e.quote.length<=PROSE_FIELD_LIMIT && verifiesEvidence(e,version))) return false;
  if (target.kind==="position") {
    const line = lineBounds(version.content,title,0,version.content.length);
    if (title.quote.includes("\n") || scope.start<line.start || scope.end>line.end) return false;
  }
  return scope.start===Math.min(title.start,...fields.map(e=>e.start)) &&
    scope.end===Math.max(title.end,...fields.map(e=>e.end));
}

function excerpts(target: AssessmentTarget): AssessmentInput["evidence"] {
  const evidence: AssessmentInput["evidence"] = {};
  for (const key of Citation.options) {
    const span = evidenceOf(target,key);
    if (span) evidence[key]=span.quote;
  }
  return evidence;
}

type Condition = OpportunityAssessmentRequest["requirements"][number];
function riskFor(condition:Condition, evidence:AssessmentInput["evidence"]): ScopedRow | undefined {
  const requirementId = condition.id;
  const year = targetYear(condition.description);
  if (year) {
    const timeKeys = ["title","timing"] as const;
    const ambiguous = timeKeys.filter(key=>new Set(evidence[key]?.match(/20\d{2}/gu)).size>1);
    if (ambiguous.length) return {requirementId,status:"unknown",basis:"guardrail",citations:ambiguous,
      reason:"同一引文含多个年份，需核实哪一年适用于该机会。"};
    const keys = timeKeys.filter(key=>/20\d{2}/u.test(evidence[key]??""));
    const years = keys.map(key=>evidence[key]!.match(/20\d{2}/u)![0]);
    if (new Set(years).size>1) {
      return {requirementId,status:"conflicting",basis:"guardrail",citations:keys,
        reason:"机会名称和参与时间中的年份不一致，需核实期次。"};
    }
    if (keys.some(key=>targetYear(evidence[key]!)) && !years.includes(year)) {
      return {requirementId,status:"violated",basis:"guardrail",citations:keys,
        reason:"机会名称或参与时间明确指向其他年份的暑期，不能作为目标年份的招募依据。"};
    }
    if (![evidence.title,evidence.timing].some(text=>text?.includes(year))) {
      return {requirementId,status:"unknown",basis:"guardrail",citations:[],
        reason:"名称和参与时间没有明确目标年份。申请时间不能代替参与时间。"};
    }
  }
  if (isLocalUndergraduate(condition.description)) {
    const keys = (["eligibility","prerequisites","documents","title"] as const).filter(key=>
      /international (?:participants?|students?|visitors?)|passport|visa|国际学生|护照|签证/iu.test(evidence[key]??""));
    if (keys.length) return {requirementId,status:"unknown",basis:"guardrail",citations:keys,
      reason:"引文涉及来访身份或入境材料，本校或境内学生的适用资格需另行核实。"};
  }
}

// A request for an advertised preference differs from a user's own
// preference. Check the relevant clause, not unrelated "must"/"only" text.
// These are limited language guards, not a general entailment test.
const missingInformation = /(?:未|没有|并无|缺少|无)(?:明确|直接|具体|提供|任何|明确的)*(?:要求|限制|禁止|允许|准许|规定|涉及|记载|给出|写明|说明|提及|标明|注明|显示|列出|提到|指出|体现|证据|表明|包含)|not (?:stated|mentioned|specified|provided)|no (?:evidence|mention|information)/iu;
const preference = /优先|倾向|偏好|\bprefer(?:s|red|ence|ential)?\b|\bpriority\b/iu;
const subjects = [
  /计算机|电脑科学|\b(?:computer science|computing|cs)\b/iu,
  /物理|\bphysics\b/iu,
  /光学|\boptics\b/iu,
  /数学|\bmath(?:s|ematics)?\b/iu,
];
function unsupportedPreference(condition:Condition, draft:ScopedDraft, quotes:string[]) {
  const text=condition.description;
  if (!preference.test(text) || (condition.importance==="soft" && !/明确|明文|背景|专业|explicit|background/iu.test(text))) return false;
  const relevant=subjects.filter(pattern=>pattern.test(text));
  // For an unrecognised subject, require a direct textual anchor. Never
  // let an empty list of subject checks validate any preference at all.
  const terms=text.toLowerCase()
    .replace(/申请条件|明确|写明|说明|明文|优先|倾向|偏好|背景|专业|学科|学生|explicit(?:ly)?|prefer(?:s|red|ence|ential)?|priority|background|major|students?/giu," ")
    .match(/[\p{L}\p{N}]{2,}/gu)?.filter(term=>!/^(?:the|an|is|are|to|for|of|in|be|as|with|and|or)$/u.test(term))??[];
  return !quotes.some(quote=>quote.split(/[。；;.!?！？\n]/u).some(clause=>{
    if (!preference.test(clause)) return false;
    if (relevant.length ? !relevant.every(pattern=>pattern.test(clause)) :
        !terms.length || !terms.every(term=>clause.toLowerCase().includes(term))) return false;
    const denied=/不(?:会|享有|予以)?(?:优先|偏好)|无优先|not preferred|no preference|no priority/iu.test(clause);
    return denied===(draft.status==="violated");
  }));
}

function groundRow(request:OpportunityAssessmentRequest, condition:Condition,
  drafts:ScopedDraft[], risk?:ScopedRow):ScopedRow {
  if (risk) return {...risk,citations:distinctCitations(request.target,risk.citations)};
  const requirementId = condition.id;
  const unknown = (reason:string):ScopedRow=>({requirementId,status:"unknown",reason,citations:[],basis:"unknown"});
  const matches = drafts.filter(d=>d.requirementId===requirementId);
  const draft = matches[0];
  if (!draft || matches.length!==1 || !validCitations(request.target,draft))
    return unknown("缺少唯一、可定位的评估依据，需核实。");
  const eligibility = draft.citations.filter(k=>k==="eligibility" || k==="prerequisites").map(key=>evidenceOf(request.target,key)!.quote);
  if (draft.status==="met" || draft.status==="violated") {
    const quotes=draft.citations.map(key=>evidenceOf(request.target,key)!.quote);
    if (missingInformation.test(draft.reason) ||
        unsupportedPreference(condition,draft,quotes)) {
      return {requirementId,status:"unknown",basis:"guardrail",citations:draft.citations,
        reason:"引文没有明确说明该条件是否适用。未提及不等于不符合。"};
    }
    const years=summerYears(condition.description);
    if (years.length && !draft.citations.some(key=>(key==="title" || key==="timing") &&
        (years.length===1 ? evidenceOf(request.target,key)!.quote.includes(years[0]!) : /20\d{2}/u.test(evidenceOf(request.target,key)!.quote))))
      return unknown("未引用明确期次，申请截止时间不能证明参与时间。");
    if (isLocalUndergraduate(condition.description) &&
        !eligibility.some(text=>/(?:中科大|中国科学技术大学|本校|境内|中国大陆|中国籍|国内).{0,24}(?:本科|学生|在读)|(?:USTC|mainland|domestic|local)\s+(?:undergraduates?|students?)/iu.test(text)))
      return {...unknown("一般学生资格无法说明本校或境内学生是否适用。"),basis:"guardrail"};
  }
  return {...draft,basis:"model"};
}


export async function assessOpportunity(capture:Capture, request:OpportunityAssessmentRequest,
  assessor?:OpportunityAssessor, signal?:AbortSignal, receipts?:ScopeReceipts): Promise<OpportunityAssessment> {
  signal?.throwIfAborted();
  if (!verifiesTarget(capture,request.target) ||
    (request.target.scope.origin==="prose" && !await receipts?.has(request.target))) throw new InvalidAssessmentScope();
  const evidence = excerpts(request.target);
  const risks = request.requirements.map(c=>riskFor(c,evidence));
  if (!assessor && !risks.some(Boolean)) throw new MissingAssessor();
  let drafts:ScopedDraft[]=[];
  const requirements = request.requirements.filter((_,i)=>!risks[i]);
  let modelStatus:OpportunityAssessment["modelStatus"]=requirements.length ? "complete" : "not-needed";
  if (requirements.length) {
    try {
      if (!assessor) throw new MissingAssessor();
      const output = await assessor({requirements,evidence}, signal);
      signal?.throwIfAborted();
      const items=DraftEnvelope.parse(output).assessments;
      for (const condition of requirements) {
        const matching=items.filter(item=>item && typeof item==="object" && "requirementId" in item &&
          item.requirementId===condition.id);
        const parsed=ScopedDraft.safeParse(matching[0]);
        if (matching.length===1 && parsed.success) drafts.push(parsed.data);
      }
    } catch (error) {
      if (signal?.aborted) throw error;
      modelStatus="unavailable";
    }
  }
  const rows = request.requirements.map((condition,i)=>groundRow(request,condition,drafts,risks[i]));
  if (modelStatus==="complete" && rows.some(r=>r.basis==="unknown")) modelStatus="partial";
  return OpportunityAssessment.parse({request,modelStatus,rows});
}
