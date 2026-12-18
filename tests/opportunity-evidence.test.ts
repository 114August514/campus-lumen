import { test, expect } from "bun:test";
import { createSourceVersionFromText } from "../src/acquisition";
import { verifiesEvidence } from "../src/domain";
import { appendOpportunityPage, deriveOpportunityCandidates, mentionKey, OpportunityCheckpoint, OpportunityResolution } from "../src/opportunities";
import { createApp } from "../src/server/app";
import { resolveOpportunities } from "../src/server/opportunities";

const save = (name:string,text:string) => createSourceVersionFromText({url:"https://example.org/"+name,title:name,kind:"notice"}, text);
const header = "| No. | Host Professor | Research Field | Internship Project | Requirements | Period |\n| --- | --- | --- | --- | --- | --- |";
const row = (n:number) => "| "+n+" | Mentor "+n+" | Biology | Project "+n+" | "+(n%2 ? "CS preferred":"")+" | Summer 2027 |";
const position = (titleQuote:string, fields:Record<string,string> = {}) =>
  ({kind:"position",titleQuote,organizerQuote:null,periodQuote:null,fields});
const all = (r:OpportunityResolution) => r.proposals.flatMap(p=>p.mentions);

test("structured rows have exact local spans even with repeated text, blank cells, UTF-16 and malformed rows", async ()=>{
  const source = save("table",["𠮷 2024 招募",header,row(1),row(2),"2 / 6",header,row(3),row(4).slice(0,-12)].join("\n"));
  let calls = 0;
  const page = await resolveOpportunities([source],async()=>{calls++;});
  expect(calls).toBe(0);
  expect(page.sources[0]?.coverage).toEqual({unit:"rows",from:0,through:4,total:4,skipped:1,possiblyTruncated:true});
  expect(all(page)).toHaveLength(3);
  for (const [i,m] of all(page).entries()) {
    const scope = m.scope!;
    expect(source.version.content.slice(scope.start,scope.end)).toBe(row(i+1));
    expect(scope.fields.supervisor?.quote).toBe("Mentor "+(i+1));
    expect(scope.fields.eligibility?.quote).toBe(i===1 ? undefined : "CS preferred");
    expect(scope.fields.timing?.quote).toBe("Summer 2027");
    expect([m.title,...Object.values(scope.fields)].every(e=>e.start>=scope.start && e.end<=scope.end && verifiesEvidence(e,source.version))).toBe(true);
  }
});

test("duplicate job names, placeholder cells and invalid column counts do not merge or borrow facts",async()=>{
  const c=save("jobs","| 岗位名称 | 导师 | 申请条件 |\n| :--- | --- | ---: |\n| 课题 | 甲 | Python |\n| 课题 | 乙 | — |\n| 课题 | 错列 | 额外 | C++ |");
  const result=await resolveOpportunities([c]);
  expect(result.proposals).toHaveLength(2);
  expect(all(result)[1]?.scope?.fields).toEqual({supervisor:expect.objectContaining({quote:"乙"})});
  expect(result.sources[0]?.coverage?.skipped).toBe(1);
});

test("continuations use the selected immutable version only and retain checkpoint coverage",async()=>{
  const c=save("table",[header,...Array.from({length:25},(_,i)=>row(i+1))].join("\n"));
  const app=createApp({comparisonSources:{list:async()=>[c],get:async id=>id===c.version.id?c:null}});
  const request=(cursor?:number,versionIds=[c.version.id])=>app.request("/api/opportunities/resolve",{
    method:"POST",body:JSON.stringify({cursor,versionIds}),headers:{"content-type":"application/json"},
  });
  expect((await request(1,[c.version.id,"a".repeat(64)])).status).toBe(400);
  expect((await request(25)).status).toBe(400);
  expect((await request(-1)).status).toBe(400);
  const first=OpportunityResolution.parse(await (await request()).json());
  const second=OpportunityResolution.parse(await (await request(12)).json());
  const last=OpportunityResolution.parse(await (await request(24)).json());
  const state=OpportunityCheckpoint.parse(JSON.parse(JSON.stringify(appendOpportunityPage({resolution:first,reviews:{}},second))));
  expect(()=>appendOpportunityPage(state,second)).toThrow();
  expect(()=>appendOpportunityPage({resolution:first,reviews:{}},last)).toThrow();
  const completed=appendOpportunityPage(state,last);
  expect(completed.resolution.sources[0]?.coverage?.through).toBe(25);
  expect(all(completed.resolution).map(m=>m.title.quote)).toEqual(Array.from({length:25},(_,i)=>"Project "+(i+1)));
});

test("prose proposals reject invented, ambiguous and adjacent fields, including shared lines",async()=>{
  const a=save("prose","Project A: Alpha. Alpha.\nProject B: Beta. Biology.");
  const b=save("same-line","Project A: Alpha. Project B: Beta.");
  const r=await resolveOpportunities([a,b],async()=>({opportunities:[
    position("Project A",{supervisor:"Beta",eligibility:"made up",topic:"Alpha"}),
    position("Project B",{supervisor:"Beta",topic:"Biology"}),
  ]}));
  expect(all(r).filter(m=>m.title.quote==="Project A").every(m=>m.scope?.rejectedCount===3)).toBe(true);
  expect(all(r).find(m=>m.source.versionId===a.version.id && m.title.quote==="Project B")?.scope?.fields.supervisor?.quote).toBe("Beta");
  expect(all(r).filter(m=>m.source.versionId===b.version.id).every(m=>m.scope?.rejectedCount)).toBe(true);
  const forged=structuredClone(r);
  all(forged)[0]!.scope!.fields.topic=all(forged)[3]!.title;
  expect(OpportunityResolution.safeParse(forged).success).toBe(false);
});

test("bounded prose windows and the mention cap both allow forward progress at absolute offsets",async()=>{
  const names=Array.from({length:13},(_,i)=>"Position #"+(100+i));
  const c=save("cap",names.join("\n"));
  const first=await resolveOpportunities([c],async()=>({opportunities:names.slice(0,12).map(n=>position(n))}));
  const through=first.sources[0]!.coverage!.through;
  expect(through).toBeLessThan(c.version.content.length);
  const more=await resolveOpportunities([c],async v=>{
    expect(v.content).toBe("\nPosition #112");
    return {opportunities:[position("Position #112")]};
  },undefined,through);
  expect(all(appendOpportunityPage({resolution:first,reviews:{}},more).resolution)).toHaveLength(13);
  const long=save("long","a".repeat(15999)+"𠮷\nLate role: August");
  const a=await resolveOpportunities([long],async()=>({opportunities:[]}));
  const b=await resolveOpportunities([long],async v=>{
    expect(v.content).toStartWith("𠮷");
    return {opportunities:[position("Late role",{timing:"August"})]};
  },undefined,a.sources[0]?.coverage?.through);
  expect(all(b)[0]?.scope?.fields.timing?.start).toBe(long.version.content.indexOf("August"));
});

test("manual aliases are reversible, disjoint, cross-source and never override contradictory cycles",async()=>{
  const c=[save("one",[header,row(1),row(2)].join("\n")),save("two",[header,row(3)].join("\n")),
    save("three",[header,row(4).replace("2027","2026")].join("\n"))];
  const resolution=await resolveOpportunities(c);
  const [a,b,d,e]=[1,2,3,4].map(n=>mentionKey(all(resolution).find(m=>m.title.quote==="Project "+n)!));
  const group=(aliases:unknown)=>OpportunityCheckpoint.parse({resolution,reviews:{},aliases});
  expect(()=>group([[a,b]])).toThrow();
  expect(()=>group([[a,e]])).toThrow();
  expect(()=>group([[a,d],[b,d]])).toThrow();
  expect(()=>group([[a,"missing"]])).toThrow();
  const state=group([[a,d]]);
  const candidates=deriveOpportunityCandidates(state);
  expect(candidates).toHaveLength(3);
  expect(candidates[0]?.mentions.map(m=>m.scope?.fields.supervisor?.quote).sort()).toEqual(["Mentor 1","Mentor 3"]);
  expect(deriveOpportunityCandidates({...state,aliases:[]})).toHaveLength(4);
});

test("aborting prose extraction discards late results and stops the queue",async()=>{
  const controller=new AbortController();
  let calls=0;
  const run=resolveOpportunities([1,2,3].map(n=>save(String(n),"Project")),async()=>{
    calls++;controller.abort();return {opportunities:[position("Project")]};
  },controller.signal);
  await expect(run).rejects.toThrow();
  expect(calls).toBe(1);
});

test("repeated headings work without a new delimiter and unrelated tables reset the schema",async()=>{
  const heading="| 岗位 | 导师 |";
  const c=save("mixed",[heading,"| --- | --- |","| A | Jia |",heading,"| B | Yi |",
    "| 日期 | 活动 |","| --- | --- |","| 6月1日 | 报到 |","",heading,"| C | Bing |","",
    "| 姓名 | 城市 |","| --- | --- |","| 名 | 城 |"].join("\n"));
  const r=await resolveOpportunities([c]);
  expect(all(r).map(m=>m.title.quote)).toEqual(["A","B","C"]);
  expect(r.sources[0]?.coverage?.total).toBe(3);
});

test("repeated titles need disambiguation and adjacent identity cannot create a suggested match",async()=>{
  const a=save("repeat","AI 助理 甲\nAI 助理 乙");
  const drafts=["甲","乙"].map(supervisor=>position("AI 助理",{supervisor}));
  const r=await resolveOpportunities([a],async()=>({opportunities:drafts}));
  expect(all(r).map(m=>m.scope?.fields.supervisor?.quote)).toEqual(["甲","乙"]);
  const ambiguous=await resolveOpportunities([a],async()=>({opportunities:[position("AI 助理")]}));
  expect(ambiguous.sources[0]?.unanchoredCount).toBe(1);
  const b=save("bleed","A 甲\nB 乙 西湖 2026");
  const isolated=await resolveOpportunities([b],async()=>({opportunities:[
    {...position("A"),organizerQuote:"西湖",periodQuote:"2026"},position("B"),
  ]}));
  expect(all(isolated)[0]).toMatchObject({organizer:null,period:null});
});

test("aliases never override explicit different seasons in one year",async()=>{
  const captures=["春","秋"].map(season=>save(encodeURIComponent(season),[header,row(1).replace("Summer 2027","2027年"+season)].join("\n")));
  const resolution=await resolveOpportunities(captures);
  expect(OpportunityCheckpoint.safeParse({resolution,reviews:{},aliases:[all(resolution).map(mentionKey)]}).success).toBe(false);
});

test("all-unanchored intermediate pages remain observable and allow later pages",async()=>{
  const c=save("long","A".repeat(32000)+"Last");
  const read=(from:number,title:string)=>resolveOpportunities([c],async()=>({opportunities:[position(title)]}),undefined,from);
  const first=await read(0,"missing");
  const next=appendOpportunityPage({resolution:first,reviews:{}},await read(16000,"missing"));
  const last=appendOpportunityPage(next,await read(32000,"Last"));
  expect(last.resolution.sources[0]).toMatchObject({mentionCount:1,unanchoredCount:2,state:"complete"});
  expect(all(last.resolution)[0]?.title.start).toBe(32000);
});

test("missing model is explicit and never discards independently readable tables",async()=>{
  const a=save("plain","Plain text");
  const b=save("table",header+"\n"+row(1));
  const app=createApp({comparisonSources:{list:async()=>[a,b],get:async id=>id===a.version.id?a:b}});
  const request=(versionIds:string[])=>app.request("/api/opportunities/resolve",{
    method:"POST",body:JSON.stringify({versionIds}),headers:{"content-type":"application/json"},
  });
  expect((await request([a.version.id])).status).toBe(503);
  const mixed=OpportunityResolution.parse(await (await request([a.version.id,b.version.id])).json());
  expect(mixed.sources[0]?.failure).toBe("model-unconfigured");
  expect(mixed.sources[1]?.mentionCount).toBe(1);
});
