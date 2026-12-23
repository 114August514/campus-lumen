import { verifiesCapture, type Capture } from "../../domain/acquisition";
import {
  Synthesis,
  validSynthesis,
  type SynthesisRequest,
  Answer,
  briefSize,
  MAX_QUESTION_CHARS,
  passages,
  validAnswer,
  type BriefQuestion,
} from "../../domain/brief";
import { verifiesEvidence } from "../../domain/evidence";
import type { BriefInput, BriefResponder, BriefAuthor } from "../../ai/brief";
import { COMPARISON_TEXT_LIMIT } from "../../ai/comparison";
import { verifiesTarget } from "./opportunity-assessment";
import type { ScopeReceipts } from "../scope-receipts";

export class InvalidBriefEvidence extends Error {}
export class InvalidBriefReference extends Error {}

export type ReadSnapshot = (id: string) => Promise<Capture | null | undefined>;
async function verifiedSources(
  request: Pick<BriefQuestion, "contexts">,
  read: ReadSnapshot,
  receipts: ScopeReceipts,
  signal?: AbortSignal,
) {
  if (briefSize(request.contexts) > MAX_QUESTION_CHARS) throw new InvalidBriefEvidence();
  const sources: BriefInput["sources"] = [];
  const loaded = new Map<string, Capture>();
  for (const context of request.contexts) {
    signal?.throwIfAborted();
    const { data } = context;
    const id = data.mode === "source" ? data.versionId : data.target.title.sourceVersionId;
    const capture = loaded.get(id) ?? (await read(id));
    if (!capture || !verifiesCapture(capture) || capture.version.id !== id)
      throw new InvalidBriefEvidence();
    loaded.set(id, capture);
    if (data.mode === "opportunity") {
      if (
        !verifiesTarget(capture, data.target) ||
        (data.target.scope.origin === "prose" && !(await receipts.has(data.target)))
      )
        throw new InvalidBriefEvidence();
    } else if (
      !data.excerpts.every(
        (e) =>
          e.quote.length <= 800 &&
          e.end <= COMPARISON_TEXT_LIMIT &&
          verifiesEvidence(e, capture.version),
      )
    )
      throw new InvalidBriefEvidence();
    sources.push({
      name: data.mode === "source" ? capture.source.title : data.target.title.quote,
      sourceTitle: capture.source.title,
      origin: new URL(capture.version.origin).hostname,
      acquiredAt: capture.version.acquiredAt,
      passages: passages(context).map(({ id, field, evidence }) => ({
        id,
        field,
        quote: evidence.quote,
      })),
    });
  }
  signal?.throwIfAborted();
  return sources;
}

export async function askBrief(
  request: BriefQuestion,
  read: ReadSnapshot,
  receipts: ScopeReceipts,
  respond: BriefResponder,
  signal?: AbortSignal,
) {
  const sources = await verifiedSources(request, read, receipts, signal);
  const answer = Answer.parse(
    await respond(
      {
        question: request.question,
        ...(request.history?.length ? { history: request.history } : {}),
        sources,
      },
      signal,
    ),
  );
  signal?.throwIfAborted();
  if (!validAnswer(answer, request.contexts)) throw new InvalidBriefReference();
  return answer;
}

export async function synthesizeBrief(
  request: SynthesisRequest,
  read: ReadSnapshot,
  receipts: ScopeReceipts,
  author: BriefAuthor,
  signal?: AbortSignal,
) {
  const sources = await verifiedSources(request, read, receipts, signal);
  const report = Synthesis.parse(
    await author(
      {
        background: request.background,
        criteria: request.requirements.map(({ description, importance }) => ({
          description,
          importance,
        })),
        candidates: request.groups.map((group) =>
          group.map((id) => {
            const source = sources[request.contexts.findIndex((c) => c.number === id)]!;
            return { ...source, passages: source.passages.map((p) => ({ ...p, id: "E" + p.id })) };
          }),
        ),
      },
      signal,
    ),
  );
  signal?.throwIfAborted();
  if (!validSynthesis(report, request)) throw new InvalidBriefReference();
  return report;
}
