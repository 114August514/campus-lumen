import type { PublicReader } from "../domain/public-link";
import { guide } from "../ai/guide";
import type { LanguageModel } from "ai";
import type { SearchProvider } from "../search/types";
import type { ContentProvider } from "../search/content-types";
import type { FileSourceStore } from "./source-store";
import type { AppDependencies } from "./dependencies";
import { investigator, type Investigate } from "./services/investigation";
import { readDocuments } from "../ai/research";
import type { Researcher } from "../domain/research";
import { answerBrief, authorBrief, type BriefResponder, type BriefAuthor } from "../ai/brief";
import { scopeReceipts } from "./scope-receipts";
import { proposeScopedMatches, type OpportunityAssessor } from "../ai/opportunity-assessment";
import { proposeOpportunities, type OpportunityAnalyzer } from "../ai/opportunities";
import { assessCandidate, type CandidateAnalyzer } from "../ai/comparison";
import { proposeIntent } from "../ai/requirements";
import { planSearchQueries } from "../ai/search-planning";
import type { SearchPlanner } from "./services/search-discovery";
import { extractClaimProposals } from "../ai/extraction";
import type { SourceAnalyzer } from "./services/source-analysis";

export function workspaceServices(
  model: LanguageModel | undefined,
  searchProvider: SearchProvider | undefined,
  contentProvider: ContentProvider | undefined,
  sourceStore: FileSourceStore,
  receiptDir: string,
  reader?: PublicReader,
  startReader?: PublicReader,
): AppDependencies {
  let researcher: Researcher | undefined;
  let investigate: Investigate | undefined;
  let briefAuthor: BriefAuthor | undefined;
  let briefResponder: BriefResponder | undefined;
  let candidateAnalyzer: CandidateAnalyzer | undefined;
  let opportunityAssessor: OpportunityAssessor | undefined;
  let opportunityAnalyzer: OpportunityAnalyzer | undefined;
  let sourceAnalyzer: SourceAnalyzer | undefined;
  let intentAnalyzer: AppDependencies["intentAnalyzer"];
  let searchPlanner: SearchPlanner | undefined;
  if (model) {
    researcher = (input, signal) => readDocuments(model, input, signal);
    if (searchProvider && contentProvider)
      investigate = investigator({
        model,
        reader,
        startReader,
        search: searchProvider,
        content: contentProvider,
        store: sourceStore,
        read: researcher,
      });
    briefAuthor = (input, signal) => authorBrief(model, input, signal);
    briefResponder = (input, signal) => answerBrief(model, input, signal);
    candidateAnalyzer = (source, requirements, signal) =>
      assessCandidate(model, source, requirements, signal);
    opportunityAssessor = (input, signal) => proposeScopedMatches(model, input, signal);
    opportunityAnalyzer = (source, signal) => proposeOpportunities(model, source, signal);
    intentAnalyzer = (text, signal, direct) => proposeIntent(model, text, signal, direct);
    if (process.env.CAMPUS_LUMEN_SEARCH_PLANNER === "1")
      searchPlanner = (input, signal) => planSearchQueries(model, input, signal);
    sourceAnalyzer = (source, subjectId, signal, confirmedRequirements) =>
      extractClaimProposals({
        model,
        source,
        subjectId,
        ...(signal ? { signal } : {}),
        ...(confirmedRequirements ? { confirmedRequirements } : {}),
      });
  }
  return {
    ...(model ? { guide: (input, signal) => guide(model, input, signal) } : {}),
    scopeReceipts: scopeReceipts(receiptDir),
    ...(searchProvider ? { searchProvider } : {}),
    ...(searchPlanner ? { searchPlanner } : {}),
    ...(contentProvider ? { contentProvider } : {}),
    sourceStore,
    comparisonSources: sourceStore,
    ...(investigate ? { investigate } : {}),
    ...(researcher ? { researcher } : {}),
    ...(briefAuthor ? { briefAuthor } : {}),
    ...(briefResponder ? { briefResponder } : {}),
    ...(candidateAnalyzer ? { candidateAnalyzer } : {}),
    ...(opportunityAssessor ? { opportunityAssessor } : {}),
    ...(opportunityAnalyzer ? { opportunityAnalyzer } : {}),
    ...(sourceAnalyzer ? { sourceAnalyzer } : {}),
    ...(intentAnalyzer ? { intentAnalyzer } : {}),
  };
}
