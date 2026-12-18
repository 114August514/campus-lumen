import { verifiesCapture, type Capture } from "../acquisition";
import { Answer, briefSize, MAX_QUESTION_CHARS, passages, validAnswer, type BriefQuestion } from "../brief";
import { verifiesEvidence } from "../domain";
import type { BriefInput, BriefResponder } from "../ai/brief";
import { COMPARISON_TEXT_LIMIT } from "../ai/comparison";
import { verifiesTarget } from "./opportunity-assessment";
import type { ScopeReceipts } from "./scope-receipts";

export class InvalidBriefEvidence extends Error {}
export class InvalidBriefReference extends Error {}

export async function askBrief(request:BriefQuestion,read:(id:string)=>Promise<Capture|null|undefined>,
  receipts:ScopeReceipts,respond:BriefResponder,signal?:AbortSignal) {
  if (briefSize(request.contexts)>MAX_QUESTION_CHARS) throw new InvalidBriefEvidence();
  const sources:BriefInput["sources"]=[];
  const loaded=new Map<string,Capture>();
  for (const context of request.contexts) {
    signal?.throwIfAborted();
    const {data}=context;
    const id=data.mode==="source" ? data.versionId : data.target.title.sourceVersionId;
    const capture=loaded.get(id)??await read(id);
    if (!capture || !verifiesCapture(capture) || capture.version.id!==id) throw new InvalidBriefEvidence();
    loaded.set(id,capture);
    if (data.mode==="opportunity") {
      if (!verifiesTarget(capture,data.target) ||
        (data.target.scope.origin==="prose" && !await receipts.has(data.target))) throw new InvalidBriefEvidence();
    } else if (!data.excerpts.every(e=>e.quote.length<=800 && e.end<=COMPARISON_TEXT_LIMIT &&
        verifiesEvidence(e,capture.version))) throw new InvalidBriefEvidence();
    sources.push({
      name:data.mode==="source" ? capture.source.title : data.target.title.quote,
      passages:passages(context).map(({id,field,evidence})=>({id,field,quote:evidence.quote})),
    });
  }
  signal?.throwIfAborted();
  const answer=Answer.parse(await respond({question:request.question,sources},signal));
  signal?.throwIfAborted();
  if (!validAnswer(answer,request.contexts)) throw new InvalidBriefReference();
  return answer;
}
