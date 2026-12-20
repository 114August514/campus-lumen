import { Brief, briefType, briefSources, choiceStatus, importanceLabels, nextSteps, readingProcessingLabel, referenceId, statusLabels, synthesisInputs, validSynthesis, validAnswer } from "./brief";

const LIBRARY="campus-lumen.saved-briefs.v1";
type StoragePort=Pick<Storage,"getItem"|"setItem">;

export function loadBriefs(storage:StoragePort) {
  const saved=Brief.array().parse(JSON.parse(storage.getItem(LIBRARY)??"[]"));
  for (const brief of saved) {
    const contexts=briefSources(brief).flatMap(s=>s.context?[s.context]:[]);
    if (brief.synthesis) {
      const request=synthesisInputs(brief,brief.goal);
      if (!request.success || !validSynthesis(brief.synthesis,request.data)) throw new Error("Invalid saved analysis");
    }
    if (brief.reading && !validAnswer(brief.reading.answer,contexts)) throw new Error("Invalid saved answer");
    if (!brief.turns.every(t=>validAnswer(t.answer,contexts))) throw new Error("Invalid saved citations");
  }
  return saved;
}

export function saveBrief(brief:Brief,storage:StoragePort) {
  const data=Brief.parse(brief);
  const next=[data,...loadBriefs(storage).filter(b=>b.id!==data.id)];
  storage.setItem(LIBRARY,JSON.stringify(next));
  return next;
}
export function removeBrief(id:string,storage:StoragePort) {
  const next=loadBriefs(storage).filter(b=>b.id!==id);
  storage.setItem(LIBRARY,JSON.stringify(next));
  return next;
}

// Model text and source content are plain text, never raw Markdown or HTML.
function plain(value:string) {
  return value.replaceAll("\\","\\\\").replace(/[<>\[\]_*#~|`]/gu,"\\$&").replace(/\s+/gu," ").trim();
}

export function briefMarkdown(brief:Brief) {
  const sources=briefSources(brief);
  const lines=["# "+briefType(brief),"",plain(brief.goal)||"我的选择",""];
  if (brief.reading) {
    const {answer,format,campus}=brief.reading;
    if(brief.investigation){
      const plan=brief.investigation;
      lines.push("## 研究范围","");
      if(plan.startUrl)lines.push("- 指定起点 "+plain(plan.startUrl));
      lines.push(...plan.queries.map((q,i)=>"- "+(i===2&&plan.literature?"Crossref 题录":"Exa")+" · "+plain(q)),"","## 综合结论","");
    }
    if(campus)lines.push("USTC-Know V2 快照 · "+campus.snapshot,"");
    lines.push(readingProcessingLabel(brief,sources.length),"");
    for (const [i,p] of answer.passages.entries()) {
      const prefix=format==="checklist"?"- ["+(brief.completed.includes(i)?"x":" ")+"] ":format==="digest"?"- ":"";
      lines.push(prefix+plain(p.text)+" "+p.references.map(id=>"["+id+"]").join(" "),"");
    }
    if (brief.openQuestions.length || answer.unanswered.length) {
      lines.push("## 还需核实","",...[...brief.openQuestions,...answer.unanswered].map(q=>"- "+plain(q)),"");
    }
  } else {
    lines.push((brief.mode==="source"?"资料级比较":"机会级评估")+" · "+brief.createdAt.slice(0,10),
      "以下判断来自评估时的资料，仅供核对。未知条件无法证明符合或不符合。","");
  }
  const report=brief.synthesis;
  const refs=(values:string[])=>values.map(id=>"["+id.slice(1)+"]").join(" ");
  if (report) {
    lines.push("## 决策摘要","",plain(report.summary.text)+" "+refs(report.summary.refs),"","## 横向比较","",
      "| 比较维度 | "+brief.choices.map(c=>plain(c.name)).join(" | ")+" |",
      "| --- | "+"--- | ".repeat(brief.choices.length));
    for (const row of report.table) lines.push("| "+plain(row.label)+" | "+row.cells.map(c=>
      c?plain(c.text)+" "+refs(c.refs):"待核验").join(" | ")+" |");
    lines.push("","## 优先行动","");
    report.actions.forEach((a,i)=>lines.push("- ["+(brief.completed.includes(i)?"x":" ")+"] "+plain(a.text)+" "+refs(a.refs)));
    if (report.searches.length) lines.push("","## 建议补查","");
    for (const item of report.searches) lines.push("- "+plain(item.question)+"　可检索「"+plain(item.query)+"」");
  }
  if (brief.note.trim()) lines.push("",brief.reading?"## 我的笔记":"## 我的决定与下一步","",plain(brief.note));
  if (!brief.reading) lines.push("","## 逐项比较");
  for (const [i,r] of brief.requirements.entries()) {
    lines.push("","### "+plain(r.description)+"（"+importanceLabels[r.importance]+"）","");
    for (const c of brief.choices) {
      lines.push("- **"+plain(c.name)+"** · "+statusLabels[choiceStatus(c,i)]);
      for (const m of c.members) {
        const s=sources.find(s=>s.member===m)!;
        const f=m.findings[i];
        const refs=f?.evidence.map(e=>"["+referenceId(s,e)+"]").join(" ")??"";
        lines.push("  - 来源 "+s.number+" · "+(f ? plain(f.reason) : "未完成，待重试")+" "+refs);
      }
    }
  }
  if (!report && !brief.reading) lines.push("","## 核查与行动","",...nextSteps(brief).map((step,i)=>
    "- ["+(brief.completed.includes(i)?"x":" ")+"] "+plain(step)));
  for (const turn of brief.turns) {
    lines.push("","## 追问 · "+plain(turn.question),"");
    for (const p of turn.answer.passages) lines.push("- "+plain(p.text)+" "+p.references.map(id=>"["+id+"]").join(" "));
    for (const q of turn.answer.unanswered) lines.push("- 待核实 · "+plain(q));
  }
  lines.push("","## 资料和原文","");
  for (const s of sources) {
    const source=s.member.source;
    const meta=brief.reading?.campus?.documents[s.number-1];
    if(meta)lines.push(plain(meta.publisher)+" · "+(meta.publishedAt??"发布日期未知")+" · "+meta.documentId,"");
    const fileOriginLabel = brief.reading?.processing==="local-only"
      ? "本机导入文件（仅在本机处理，未发送给外部模型）"
      : brief.reading?.processing==="model-assisted"
        ? "本机导入文件（本次已授权发送给外部模型整理）"
        : brief.reading?.processing==="model-fallback-local"
          ? "本机导入文件（已尝试发送给外部模型，失败后回退本机摘录）"
          : brief.reading?.processing==="model-timeout-fallback-local"
            ? "本机导入文件（外部模型超时，无法确认上游是否已接收，已回退本机摘录）"
            : "本机导入文件（历史记录未标注处理链路，无法确认是否曾调用外部模型）";
    lines.push("### "+s.number+". "+plain(source.title),"",brief.reading?.files?fileOriginLabel:"<"+new URL(source.url).href+">","",
      "获取时间 "+source.acquiredAt+" · 版本 "+source.versionId,"");
    if (s.member.incomplete) lines.push(brief.reading?.files?"该文件仅解析部分内容。":brief.reading?"仅读取了这份资料的前 16,000 个字符。":"这份资料的处理尚未完成。","");
    for (const q of s.quotes) lines.push("- ["+q.id+"] "+plain(q.evidence.quote)+"（原文 "+q.evidence.start+"–"+q.evidence.end+"）");
    lines.push("");
  }
  return lines.join("\n");
}

export function downloadBrief(brief:Brief) {
  const url=URL.createObjectURL(new Blob([briefMarkdown(brief)],{type:"text/markdown;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url;
  link.download="Campus-Lumen-"+briefType(brief)+"-"+brief.createdAt.slice(0,10)+".md";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
