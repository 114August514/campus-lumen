import { z } from "zod";
import { CandidateSource, type CandidateComparison } from "./comparison";
import { Evidence, Requirement } from "./domain";
import { aggregateStatus, AssessmentTarget, candidatesFor, Citation, evidenceOf, MatchStatus,
  type AssessmentRun } from "./opportunity-assessment";
import { mentionKey, type OpportunityCheckpoint } from "./opportunities";

const confirmed=Requirement.refine(r=>r.origin==="user");
const Finding=z.object({
  status:MatchStatus,reason:z.string(),evidence:z.array(Evidence).max(5),
});
const Member=z.object({
  source:CandidateSource.refine(s=>new URL(s.url).protocol==="https:"), target:AssessmentTarget.optional(), findings:z.array(Finding).max(12),
  incomplete:z.boolean(),
});
export type BriefMember=z.infer<typeof Member>;
const Choice=z.object({name:z.string(),members:z.array(Member).min(1).max(4)});
export type Choice=z.infer<typeof Choice>;
export const Answer=z.object({
  passages:z.array(z.object({
    text:z.string().trim().min(1).max(1000),
    references:z.array(z.string().min(1).max(24)).min(1).max(8),
  }).strict()).max(8),
  unanswered:z.array(z.string().trim().min(1).max(500)).max(5),
}).strict().refine(a=>a.passages.length+a.unanswered.length>0,"Empty answer");
export type Answer=z.infer<typeof Answer>;

export const Brief=z.object({
  id:z.uuid(),createdAt:z.iso.datetime(),mode:z.enum(["source","opportunity"]),
  goal:z.string().max(8000),requirements:z.array(confirmed).min(1).max(12),
  choices:z.array(Choice).min(1).max(4),
  openQuestions:z.array(z.string()).default([]),completed:z.array(z.int().nonnegative()).default([]),
  note:z.string().max(4000),turns:z.array(z.object({question:z.string().max(1200),answer:Answer})).max(30),
}).refine(b=>b.choices.every(choice=>choice.members.every(m=>
  (!m.target || (b.mode==="opportunity" && m.target.title.sourceVersionId===m.source.versionId)) &&
  (m.findings.length===b.requirements.length || (!m.findings.length && m.incomplete)) &&
  m.findings.every(f=>f.evidence.every(e=>e.sourceVersionId===m.source.versionId && e.end-e.start===e.quote.length)))),
  "Mismatched result or citation");
export type Brief=z.infer<typeof Brief>;
export const statusLabels={met:"可能符合",violated:"可能不符合",unknown:"待核验",conflicting:"存在冲突"};
export const importanceLabels={hard:"硬性条件",soft:"偏好",unresolved:"尚未确定"};

function makeBrief(mode:Brief["mode"],goal:string,requirements:Brief["requirements"],choices:Choice[]) {
  if (!choices.some(c=>c.members.some(m=>m.findings.length))) throw new Error("No assessed candidates");
  return Brief.parse({mode,goal,requirements,choices,id:crypto.randomUUID(),createdAt:new Date().toISOString(),note:"",turns:[]});
}

export function sourceBrief(goal:string,requirements:Brief["requirements"],results:{
  source:CandidateSource; comparison?:CandidateComparison|undefined;
}[]) {
  return makeBrief("source",goal,requirements,results.map(({source,comparison})=>({
    name:source.title||source.url,
    members:[{source,findings:comparison?.assessments??[],incomplete:!comparison ||
      comparison.modelStatus==="unavailable" || comparison.textCoverage==="partial"}],
  })));
}

export function opportunityBrief(goal:string,value:OpportunityCheckpoint,run:AssessmentRun) {
  const choices=candidatesFor(value,run.selected).map(c=>({
    name:c.title,
    members:c.mentions.map(m=>{
      const result=run.results.find(r=>r.key===mentionKey(m))?.assessment;
      return {source:m.source,target:result?.request.target,
        incomplete:!result || result.modelStatus==="unavailable" || result.modelStatus==="partial",
        findings:result?.rows.map(row=>({
          status:row.status,reason:row.reason,
          evidence:row.citations.map(key=>evidenceOf(result.request.target,key)!),
        }))??[]};
    }),
  }));
  return makeBrief("opportunity",goal,run.requirements,choices);
}

export function choiceStatus(choice:Choice,index:number) {
  return aggregateStatus(choice.members.map(m=>m.findings[index]?.status));
}

export function nextSteps(brief:Brief) {
  const steps=brief.openQuestions.map(q=>"先确认自己的需求 · "+q);
  for (const choice of brief.choices) {
    if (choice.members.some(m=>m.incomplete)) steps.push("补全「"+choice.name+"」尚未读完或未评估的资料。");
    brief.requirements.forEach((r,i)=>{
      const status=choiceStatus(choice,i);
      if (status==="met") return;
      const action=status==="conflicting"?"对照各来源确认差异":status==="violated"?"先核对限制和例外":"向发布方核实";
      steps.push("「"+choice.name+"」"+action+" · "+r.description);
    });
  }
  if (!steps.length) steps.push("打开原始通知，核对当前是否开放、办理方式和截止时间。");
  return steps;
}

const sourceContext=z.object({mode:z.literal("source"),versionId:CandidateSource.shape.versionId,
  excerpts:z.array(Evidence).min(1).max(36)}).strict();
const namedContext=z.object({mode:z.literal("opportunity"),target:AssessmentTarget}).strict();
const Context=z.object({number:z.int().min(1).max(16),data:z.discriminatedUnion("mode",[sourceContext,namedContext])}).strict();
export type Context=z.infer<typeof Context>;
export const BriefQuestion=z.object({
  question:z.string().trim().min(1).max(1200),
  contexts:z.array(Context).min(1).max(16),
}).strict().refine(q=>new Set(q.contexts.map(c=>c.number)).size===q.contexts.length &&
  new Set(q.contexts.map(c=>c.data.mode)).size===1,"Mixed or repeated context");
export type BriefQuestion=z.infer<typeof BriefQuestion>;

// References are stable within this brief, including after filtering for a question.
export function passages({number,data}:Context) {
  const entries=data.mode==="source" ? data.excerpts.map(e=>({field:"excerpt",evidence:e})) :
    Citation.options.flatMap(key=>{
      const e=evidenceOf(data.target,key);
      return e ? [{field:key,evidence:e}] : [];
    });
  return entries.map((entry,i)=>({...entry,id:number+"."+(i+1)}));
}
export function briefSources(brief:Brief) {
  return brief.choices.flatMap(choice=>choice.members.map(member=>({member,name:choice.name}))).map(({member,name},i)=>{
    const number=i+1;
    const excerpts=[...new Map(member.findings.flatMap(f=>f.evidence).map(e=>[e.start+"-"+e.end,e])).values()];
    const context:Context|undefined=member.target ? {number,data:{mode:"opportunity",target:member.target}} :
      brief.mode==="source" && excerpts.length ? {number,data:{mode:"source",versionId:member.source.versionId,excerpts}} : undefined;
    return {member,name,number,context,quotes:context?passages(context):[]};
  });
}
export type BriefSource=ReturnType<typeof briefSources>[number];

export function referenceId(source:BriefSource,e:Evidence) {
  return source.quotes.find(q=>q.evidence.start===e.start && q.evidence.end===e.end && q.evidence.quote===e.quote)?.id;
}
export function validAnswer(answer:Answer,contexts:Context[]) {
  const ids=new Set(contexts.flatMap(passages).map(p=>p.id));
  return answer.passages.every(p=>new Set(p.references).size===p.references.length && p.references.every(id=>ids.has(id)));
}
export const MAX_QUESTION_CHARS=24000;
export const briefSize=(contexts:Context[])=>contexts.flatMap(passages).reduce((sum,p)=>sum+p.evidence.quote.length,0);
