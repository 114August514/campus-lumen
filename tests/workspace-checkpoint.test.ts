import { createSourceVersionFromText } from "../src/acquisition";
import { mentionKey, resolutionMentions } from "../src/opportunities";
import { resolveOpportunities } from "../src/server/opportunities";
import { expect, test } from "bun:test";
import { createCheckpoint, restoreCheckpoint } from "../src/workspace-checkpoint";
import type { Requirement } from "../src/domain";

const condition: Requirement = {id:"r",description:"允许个人参加",importance:"hard",origin:"user"};
const source = {versionId:"a".repeat(64),title:"公开来源",url:"https://example.org/notice",acquiredAt:"2026-12-17T00:00:00Z"};
const second = {...source,versionId:"b".repeat(64)};
const requirement = {text:"找活动",proposal:null,confirmed:[condition],manual:"",answers:{}};
const comparison = {sources:[source,second],selected:[source.versionId,second.versionId],evaluatedRequirements:[condition],results:[
  {source,state:"done" as const,comparison:{source,textCoverage:"full" as const,warnings:[],modelStatus:"complete" as const,assessments:[{requirement:condition,status:"unknown" as const,reason:"待查证",evidence:[]}]}},
  {source:second,state:"pending" as const}
]};
test("checkpoint preserves completed assessments and treats outstanding requests as interrupted",()=>{
  const saved=createCheckpoint(requirement,comparison,"2026-12-17T00:00:00Z");
  expect(saved.comparison.results.map(r=>r.state)).toEqual(["done","cancelled"]);
  expect(saved.comparison.results[0]?.comparison).toEqual(comparison.results[0]?.comparison);
  expect(restoreCheckpoint(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  expect(comparison.results[1]?.state).toBe("pending");
});
test("checkpoint rejects unsupported formats, inferred confirmed conditions, and mismatched assessment criteria",()=>{
  const saved=createCheckpoint(requirement,comparison);
  expect(()=>restoreCheckpoint({...saved,format:"future-version"})).toThrow();
  expect(()=>createCheckpoint({...requirement,confirmed:[{...condition,origin:"inferred",importance:"unresolved"}]},comparison)).toThrow();
  expect(()=>createCheckpoint(requirement,{...comparison,evaluatedRequirements:[{...condition,description:"different"}]})).toThrow();
  expect(()=>restoreCheckpoint({...saved,comparison:{...saved.comparison,results:[{source,state:"done"}]}})).toThrow();
});

test("restoring formerly valid aliases separates conflicting editions without losing unrelated work",async()=>{
  const captures=["2026年暑期","2027年暑期","另一个项目"].map((title,i)=>createSourceVersionFromText(
    {url:"https://example.org/groups/"+i,title,kind:"notice"},"| 岗位 | 导师 |\n| --- | --- |\n| "+title+" | Mentor |"));
  const resolution=await resolveOpportunities(captures);
  const keys=captures.map(c=>mentionKey(resolutionMentions(resolution).find(m=>m.source.versionId===c.version.id)!));
  const aliases=[keys.slice(0,2)];
  const selected=[aliases[0]!.join("|"),keys[2]!];
  const raw={...createCheckpoint(requirement,comparison),comparison:{...comparison,opportunity:{resolution,reviews:{},aliases},
    opportunityAssessment:{selected,run:{selected,requirements:[condition],results:keys.map(key=>({key,state:"pending"}))}}}};
  const saved=restoreCheckpoint(raw);
  expect(saved.requirement.text).toBe(requirement.text);
  expect(saved.opportunityReviewChanged).toBe(true);
  expect(saved.comparison.opportunity?.aliases).toEqual([]);
  expect(saved.comparison.opportunityAssessment?.selected).toEqual([keys[2]!]);
  expect(saved.comparison.opportunityAssessment?.run?.results).toEqual([{key:keys[2]!,state:"interrupted"}]);
  expect(raw.comparison.opportunity.aliases[0]).toHaveLength(2);
  const invalid=structuredClone(raw);
  invalid.comparison.opportunity.aliases[0]![1]="missing";
  expect(()=>restoreCheckpoint(invalid)).toThrow();
});
