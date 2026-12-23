import { GuideRequest, type Guide } from "../domain/workflows";
import { type ChannelAccess } from "./channels";
import type { Investigate } from "./services/investigation";
import { type CampusProvider } from "./campus";
import { type Researcher } from "../domain/research";
import type { BriefResponder, BriefAuthor } from "../ai/brief";
import { type ScopeReceipts } from "./scope-receipts";
import type { OpportunityAssessor } from "../ai/opportunity-assessment";
import { type OpportunityAssessment } from "../domain/opportunity-assessment";
import type { OpportunityAnalyzer } from "../ai/opportunities";
import { type CandidateComparison } from "../domain/comparison";
import type { CandidateAnalyzer } from "../ai/comparison";
import type { IntentProposal as IntentProposalValue } from "../domain/requirements";
import { type SearchProvider } from "../search/types";
import type { ContentProvider } from "../search/content-types";
import { type SearchPlanner } from "./services/search-discovery";
import type { FileSourceStore, SourceStore } from "./source-store";
import { type SourceAnalyzer } from "./services/source-analysis";
export type AppDependencies = {
  channels?: ChannelAccess;
  campus?: CampusProvider;
  fileProject?: string;
  investigate?: Investigate;
  searchProvider?: SearchProvider;
  searchPlanner?: SearchPlanner;
  contentProvider?: ContentProvider;
  sourceStore?: SourceStore;
  comparisonSources?: Pick<FileSourceStore, "list" | "get">;
  candidateAnalyzer?: CandidateAnalyzer;
  briefResponder?: BriefResponder;
  briefAuthor?: BriefAuthor;
  researcher?: Researcher;
  // Trusted, already grounded local replay inputs. These never come from requests.
  previous?: { source?: CandidateComparison; opportunity?: OpportunityAssessment };
  scopeReceipts?: ScopeReceipts;
  opportunityAssessor?: OpportunityAssessor;
  opportunityAnalyzer?: OpportunityAnalyzer;
  localSources?: Pick<FileSourceStore, "list" | "get">;
  sourceAnalyzer?: SourceAnalyzer;
  guide?: (input: GuideRequest, signal: AbortSignal) => Promise<Guide>;
  intentAnalyzer?: (
    text: string,
    signal?: AbortSignal,
    direct?: boolean,
  ) => Promise<IntentProposalValue>;
};
