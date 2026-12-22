import { verifiesCapture, type Capture } from "../acquisition";
import { COMPARISON_TEXT_LIMIT } from "../ai/comparison";
import { Brief, briefSources, validAnswer } from "../brief";
import { anchor } from "../opportunity-evidence";
import { ReadingDraft, type ReadingRequest, type Researcher } from "../research";
import { InvalidBriefEvidence, InvalidBriefReference } from "./brief";
import { candidateSource } from "./comparison";
import type { Evidence } from "../domain";

export async function researchSources(request:ReadingRequest,read:(id:string)=>Promise<Capture|null|undefined>,
  researcher:Researcher,signal?:AbortSignal,investigation?:Brief['investigation']) {
  signal?.throwIfAborted();
  const loaded=await Promise.allSettled(request.versionIds.map(read));
  const citations:Evidence[][]=loaded.map(()=>[]);
  const available=loaded.flatMap((result,i)=>{
    if (result.status!=="fulfilled" || !result.value || !verifiesCapture(result.value) ||
        result.value.version.id!==request.versionIds[i]) return [];
    const c=result.value;
    return [{capture:c,document:{id:"D"+(i+1),title:c.source.title,acquiredAt:c.version.acquiredAt,
      text:c.version.content.slice(0,COMPARISON_TEXT_LIMIT)},excerpts:citations[i]!}];
  });
  if (!available.length) throw new InvalidBriefEvidence();
  signal?.throwIfAborted();
  const draft=ReadingDraft.parse(await researcher({
    question:request.question,format:request.format,...(request.research?{research:request.research}:{}),documents:available.map(a=>a.document),
  },signal));
  signal?.throwIfAborted();
  const passages=draft.passages.map(p=>{
    const references=p.citations.map(ref=>{
      const i=available.findIndex(a=>a.document.id===ref.document);
      const d=available[i];
      if (!d) throw new InvalidBriefReference();
      const from=ref.start??0;
      const end=ref.start===undefined?d.document.text.length:from+ref.quote.length;
      if (end>d.document.text.length) throw new InvalidBriefReference();
      const span=anchor(d.capture.version,ref.quote,from,end,true);
      if (!span) throw new InvalidBriefReference();
      let j=d.excerpts.findIndex(e=>e.start===span.start && e.end===span.end);
      if (j<0) j=d.excerpts.push(span)-1;
      return (i+1)+"."+(j+1);
    });
    return {...(investigation&&p.kind?{kind:p.kind}:{}),text:p.text,references:[...new Set(references)]};
  });
  const result=Brief.parse({
    id:crypto.randomUUID(),createdAt:new Date().toISOString(),mode:"reading",goal:request.question,
    ...(investigation?{investigation}:{}),
    reading:{format:request.format,processing:"model-assisted",answer:{passages,unanswered:draft.unanswered}},requirements:[],
    choices:available.map(({capture,document,excerpts})=>({
      name:document.title,members:[{source:candidateSource(capture),excerpts,findings:[],
        incomplete:document.text.length<capture.version.content.length}],
    })),
    note:"",turns:[],openQuestions:request.versionIds.filter(id=>!available.some(a=>a.capture.version.id===id))
      .map(id=>"未能读取快照 "+id.slice(0,12)+"，本次未纳入。"),
  });
  const contexts=briefSources(result).flatMap(s=>s.context?[s.context]:[]);
  if (!validAnswer(result.reading!.answer,contexts)) throw new InvalidBriefReference();
  return result;
}
