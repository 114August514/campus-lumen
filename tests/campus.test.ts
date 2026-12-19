import { expect,test } from "bun:test";
import { createHash } from "node:crypto";
import { Brief,briefSources } from "../src/brief";
import { briefMarkdown } from "../src/brief-file";
import { createApp } from "../src/server/app";
import { CampusProvider } from "../src/server/campus";
import type { Capture } from "../src/acquisition";

const query="办理方式";
const snapshot="4".repeat(64);
const quote="办理方式见办事窗口。";
const body="📝 校园示例\n"+quote;
const url="https://example.ustc.edu.cn/fixture.html";
const item={document_id:"f".repeat(16),canonical_url:url,title:"测试说明",source_name:"合成资料",
  collected_at:"2026-12-18T09:00:00+00:00",published_date:"2026-09-01",format:"html",
  body_sha256:createHash("sha256").update(body).digest("hex"),body};
const start=Array.from(body.slice(0,body.indexOf(quote))).length;
const evidence={document_id:item.document_id,body_sha256:item.body_sha256,start,end:start+Array.from(quote).length,quote};
const selection={query,snapshot,urls:[url]};

function fixture(change:Record<string,unknown>={}) {
  const versions=new Map<string,Capture>();
  const campus=new CampusProvider(async job=>({
    snapshot,count:1,total:1,items:[job.action==="search"?item:{...item,evidence:[evidence],...change}],
  }),{
    get:async id=>versions.get(id)??null,
    save:async c=>{versions.set(c.version.id,c);return {created:true};},
  });
  let calls=0;
  const app=createApp({campus,
    searchProvider:{name:"external",search:async()=>{calls++;throw new Error("unexpected search");}},
    researcher:async()=>{calls++;throw new Error("unexpected model");},
    briefResponder:async()=>{calls++;throw new Error("unexpected model");},
  });
  const post=(route:string,data:unknown)=>app.request("/api/"+route,{method:"POST",
    headers:{"content-type":"application/json"},body:JSON.stringify(data)});
  return {app,versions,post,calls:()=>calls};
}

test("campus reads pin the corpus, translate code-point offsets and stay out of the model library",async()=>{
  const {app,versions,post,calls}=fixture();
  const list=await (await post("campus/search",{query})).json() as {snapshot:string;results:unknown[]};
  expect(list.snapshot).toBe(snapshot);
  expect(JSON.stringify(list.results)).not.toContain(quote);
  const result=Brief.parse(await (await post("campus/read",selection)).json());
  const source=briefSources(result)[0]!;
  const ref=source.quotes[0]!.evidence;
  expect(ref.start).toBe(body.indexOf(quote));
  expect(body.slice(ref.start,ref.end)).toBe(quote);
  expect(versions.size).toBe(1);
  expect(briefMarkdown(result)).toContain(snapshot);
  expect(briefMarkdown(result)).toContain("2026-09-01");
  expect(await (await app.request("/api/campus/versions/"+ref.sourceVersionId)).json()).toEqual({versionId:ref.sourceVersionId,content:body});
  expect((await app.request("/api/sources/local/"+ref.sourceVersionId)).status).toBe(404);
  expect(await (await app.request("/api/comparison/sources")).json()).toEqual({sources:[]});
  expect((await post("brief/read",{question:query,versionIds:[ref.sourceVersionId],format:"answer"})).status).toBe(422);
  expect((await post("brief/ask",{question:query,contexts:[source.context]})).status).toBe(422);
  expect(calls()).toBe(0);
});

test("changed, misattributed, arbitrary or stale material is rejected without a partial write",async()=>{
  for(const change of [{body:"改动"},{canonical_url:"https://example.org/"},{evidence:[{...evidence,start:start+1}]},
    {evidence:[{...evidence,document_id:"b".repeat(16)}]},{evidence:[{...evidence,body_sha256:"8".repeat(64)}]}]){
    const f=fixture(change);
    expect((await f.post("campus/read",selection)).status).toBe(409);
    expect(f.versions.size).toBe(0);
    expect(f.calls()).toBe(0);
  }
  const {post,versions}=fixture();
  expect((await post("campus/read",{...selection,snapshot:"1".repeat(64)})).status).toBe(409);
  for(const urls of [[],[url,url],["https://example.org/"],[url+"?token=fixture"],["http://localhost/"]]){
    expect((await post("campus/read",{...selection,urls})).status).toBe(400);
  }
  expect((await post("campus/search",{query,confirmedRequirements:[]})).status).toBe(400);
  expect(versions.size).toBe(0);
});

test("a missing campus provider does not trigger a web fallback, and a silent document stays unknown",async()=>{
  const app=createApp();
  expect((await app.request("/api/campus/search",{method:"POST",body:JSON.stringify({query})})).status).toBe(503);
  const {post,calls}=fixture({evidence:[]});
  const b=Brief.parse(await (await post("campus/read",selection)).json());
  expect(b.reading!.answer.passages).toHaveLength(0);
  expect(b.reading!.answer.unanswered[0]).toContain("未找到");
  expect(calls()).toBe(0);
  const partial=fixture({coverage:"partial"});
  const pb=Brief.parse(await (await partial.post("campus/read",selection)).json());
  expect(pb.reading!.answer.passages).toHaveLength(1);
  expect(pb.reading!.answer.unanswered[0]).toContain("部分相关原句");
});

test("campus corpus with allowExternalModel=false never invokes external model even if useModel=true is sent",async()=>{
  const versions=new Map<string,Capture>();
  const campus=new CampusProvider(async job=>({
    snapshot,count:1,total:1,allowExternalModel:false,items:[job.action==="search"?item:{...item,evidence:[evidence]}],
  }),{
    get:async id=>versions.get(id)??null,
    save:async c=>{versions.set(c.version.id,c);return {created:true};},
  });
  let modelCalls=0;
  const app=createApp({campus,researcher:async()=>{
    modelCalls++;
    return {passages:[{text:"不应被调用。",citations:[{document:"D1",quote}]}],unanswered:[]};
  }});
  const searchRes=await (await app.request("/api/campus/search",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({query})})).json() as {allowExternalModel?:boolean};
  expect(searchRes.allowExternalModel).toBe(false);

  const readRes=await app.request("/api/campus/read",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({...selection,useModel:true})});
  expect(readRes.status).toBe(200);
  const brief=Brief.parse(await readRes.json());
  expect(modelCalls).toBe(0);
  expect(brief.reading!.format).toBe("digest");
  expect(brief.reading!.processing).toBe("local-only");
  expect(briefMarkdown(brief)).toContain("仅在本机处理，未调用外部模型");
});

test("campus read uses configured model only when both corpus and user authorize it, and records fallback/timeout truthfully",async()=>{
  const versions=new Map<string,Capture>();
  const campus=new CampusProvider(async job=>({
    snapshot,count:1,total:1,allowExternalModel:true,items:[job.action==="search"?item:{...item,evidence:[evidence]}],
  }),{
    get:async id=>versions.get(id)??null,
    save:async c=>{versions.set(c.version.id,c);return {created:true};},
  });
  let modelCalls=0;
  const app=createApp({campus,researcher:async()=>{
    modelCalls++;
    return {passages:[{text:"可以直接前往办事窗口办理。",citations:[{document:"D1",quote}]}],unanswered:[]};
  }});
  const r=await app.request("/api/campus/read",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({...selection,useModel:true})});
  expect(r.status).toBe(200);
  const brief=Brief.parse(await r.json());
  expect(modelCalls).toBe(1);
  expect(brief.reading!.format).toBe("answer");
  expect(brief.reading!.processing).toBe("model-assisted");
  expect(brief.reading!.answer.passages[0]!.text).toContain("办事窗口");
  expect(briefMarkdown(brief)).toContain("已授权并由模型依据");
  expect(briefMarkdown(brief)).not.toContain("未调用外部模型");

  const failing=createApp({campus,researcher:async()=>{throw new Error("model down");}});
  const r2=await failing.request("/api/campus/read",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({...selection,useModel:true})});
  expect(r2.status).toBe(200);
  const fallback=Brief.parse(await r2.json());
  expect(fallback.reading!.format).toBe("digest");
  expect(fallback.reading!.processing).toBe("model-fallback-local");
  expect(fallback.reading!.answer.passages[0]!.text).toBe(quote);
  expect(briefMarkdown(fallback)).toContain("失败后已回退至本机原文摘录");
  expect(briefMarkdown(fallback)).not.toContain("仅在本机处理");

  const timeoutErr=new Error("timed out");
  timeoutErr.name="TimeoutError";
  const timedOut=createApp({campus,researcher:async()=>{throw timeoutErr;}});
  const r3=await timedOut.request("/api/campus/read",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({...selection,useModel:true})});
  expect(r3.status).toBe(200);
  const timeoutBrief=Brief.parse(await r3.json());
  expect(timeoutBrief.reading!.processing).toBe("model-timeout-fallback-local");
  expect(briefMarkdown(timeoutBrief)).toContain("无法确认上游是否已接收");
});
