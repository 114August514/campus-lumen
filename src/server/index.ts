import {localChannels} from "./channels";
import {investigator,type Investigate} from "./investigation";
import {localCampus} from "./campus";
import { readDocuments } from "../ai/research";
import type { Researcher } from "../research";
import { answerBrief, authorBrief, type BriefResponder, type BriefAuthor } from "../ai/brief";
import { scopeReceipts } from "./scope-receipts";
import { proposeScopedMatches, type OpportunityAssessor } from "../ai/opportunity-assessment";
import { proposeOpportunities, type OpportunityAnalyzer } from "../ai/opportunities";
import { createApp } from "./app";
import { exaSearchProviderFromEnv } from "../search/exa-provider";
import { exaContentProviderFromEnv } from "../search/exa-content-provider";
import { configuredModel } from "../ai/provider";
import { assessCandidate, type CandidateAnalyzer } from "../ai/comparison";
import { proposeIntent } from "../ai/requirements";
import { planSearchQueries } from "../ai/search-planning";
import type { IntentProposal } from "../requirements";
import type { SearchPlanner } from "./search-discovery";
import { extractClaimProposals } from "../ai/extraction";
import { FileSourceStore } from "./source-store";
import type { SourceAnalyzer } from "./source-analysis";

const searchProvider = process.env.EXA_API_KEY?.trim()
  ? exaSearchProviderFromEnv()
  : undefined;
const contentProvider = process.env.EXA_API_KEY?.trim()
  ? exaContentProviderFromEnv()
  : undefined;
const sourceStore = new FileSourceStore(process.env.CAMPUS_LUMEN_SOURCE_STORE);

let researcher:Researcher|undefined;
let investigate:Investigate|undefined;
let briefAuthor:BriefAuthor|undefined;
let briefResponder: BriefResponder | undefined;
let candidateAnalyzer: CandidateAnalyzer | undefined;
let opportunityAssessor: OpportunityAssessor | undefined;
let opportunityAnalyzer: OpportunityAnalyzer | undefined;
let sourceAnalyzer: SourceAnalyzer | undefined;
let intentAnalyzer: ((text: string, signal?: AbortSignal) => Promise<IntentProposal>) | undefined;
let searchPlanner: SearchPlanner | undefined;
try {
  const { model } = configuredModel();
  researcher=(input,signal)=>readDocuments(model,input,signal);
  if(searchProvider && contentProvider) investigate=investigator({
    model,search:searchProvider,content:contentProvider,store:sourceStore,read:researcher,
  });
  briefAuthor=(input,signal)=>authorBrief(model,input,signal);
  briefResponder=(input,signal)=>answerBrief(model,input,signal);
  candidateAnalyzer = (source, requirements, signal) => assessCandidate(model, source, requirements, signal);
  opportunityAssessor = (input,signal) => proposeScopedMatches(model,input,signal);
  opportunityAnalyzer = (source,signal) => proposeOpportunities(model,source,signal);
  intentAnalyzer = (text, signal) => proposeIntent(model, text, signal);
  if (process.env.CAMPUS_LUMEN_SEARCH_PLANNER === "1")
    searchPlanner = (input, signal) => planSearchQueries(model, input, signal);
  sourceAnalyzer = (source, subjectId, signal, confirmedRequirements) =>
    extractClaimProposals({ model, source, subjectId, ...(signal ? { signal } : {}), ...(confirmedRequirements ? { confirmedRequirements } : {}) });
} catch {
  // The API remains available for health checks and search without a model configured.
}

const {CAMPUS_LUMEN_KNOW_PROJECT:project,CAMPUS_LUMEN_CAMPUS_STORE:campusRoot}=process.env;
const local=["127.0.0.1","localhost","::1"].includes(process.env.HOST??"127.0.0.1");
const channels=local&&localChannels(process.env.CAMPUS_LUMEN_REACH_HOME,process.env.CAMPUS_LUMEN_LOCAL_ORIGIN);
const app = createApp({
  ...(channels?{channels}:{}),
  ...(local && project?{fileProject:project}:{}),
  ...(local && project && campusRoot ? {campus:localCampus(project,campusRoot)} : {}),
  scopeReceipts: scopeReceipts("data/captures/opportunity-scopes"),
  ...(searchProvider ? { searchProvider } : {}),
  ...(searchPlanner ? { searchPlanner } : {}),
  ...(contentProvider ? { contentProvider } : {}),
  sourceStore,
  comparisonSources: sourceStore,
  ...(investigate ? {investigate}:{}),
  ...(researcher ? {researcher} : {}),
  ...(briefAuthor ? {briefAuthor} : {}),
  ...(briefResponder ? {briefResponder} : {}),
  ...(candidateAnalyzer ? { candidateAnalyzer } : {}),
  ...(opportunityAssessor ? { opportunityAssessor } : {}),
  ...(opportunityAnalyzer ? { opportunityAnalyzer } : {}),
  ...(process.env.CAMPUS_LUMEN_PUBLIC_SNAPSHOTS ? { localSources: new FileSourceStore(process.env.CAMPUS_LUMEN_PUBLIC_SNAPSHOTS) } : {}),
  ...(sourceAnalyzer ? { sourceAnalyzer } : {}),
  ...(intentAnalyzer ? { intentAnalyzer } : {}),
});
const port = Number(process.env.PORT ?? 3001);
const hostname = process.env.HOST ?? "127.0.0.1";

Bun.serve({
  hostname,
  port,
  // Five sources can take three 60-second waves plus retrieval.
  idleTimeout: 240,
  fetch: app.fetch,
});

console.info("Campus Lumen API listening on " + hostname + ":" + port);
console.info("Search provider: " + (searchProvider?.name ?? "not configured"));
console.info("Search planner: " + (searchPlanner ? "enabled" : "direct-query fallback (opt in with CAMPUS_LUMEN_SEARCH_PLANNER=1)"));
console.info("Content provider: " + (contentProvider?.name ?? "not configured"));
console.info("Model provider: " + (sourceAnalyzer ? "configured" : "not configured"));
