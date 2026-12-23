import { localChannels } from "./channels";
import { localCampus } from "./campus";
import { createApp } from "./app";
import { exaSearchProviderFromEnv } from "../search/exa-provider";
import { exaContentProviderFromEnv } from "../search/exa-content-provider";
import { configuredModel } from "../ai/provider";
import { FileSourceStore } from "./source-store";
import { workspaceServices } from "./runtime";
const searchProvider = process.env.EXA_API_KEY?.trim() ? exaSearchProviderFromEnv() : undefined;
const contentProvider = process.env.EXA_API_KEY?.trim() ? exaContentProviderFromEnv() : undefined;
const sourceStore = new FileSourceStore(process.env.CAMPUS_LUMEN_SOURCE_STORE);

let model;
try {
  model = configuredModel().model;
} catch {
  /* local mode supports operation without a model */
}
const { CAMPUS_LUMEN_KNOW_PROJECT: project, CAMPUS_LUMEN_CAMPUS_STORE: campusRoot } = process.env;
const local = ["127.0.0.1", "localhost", "::1"].includes(process.env.HOST ?? "127.0.0.1");
const channels =
  local &&
  localChannels(process.env.CAMPUS_LUMEN_REACH_HOME, process.env.CAMPUS_LUMEN_LOCAL_ORIGIN);
const services = workspaceServices(
  model,
  searchProvider,
  contentProvider,
  sourceStore,
  "data/captures/opportunity-scopes",
  channels ? channels.reader : undefined,
);
const app = createApp({
  ...(channels ? { channels } : {}),
  ...(local && project ? { fileProject: project } : {}),
  ...(local && project && campusRoot ? { campus: localCampus(project, campusRoot) } : {}),
  ...services,
  ...(process.env.CAMPUS_LUMEN_PUBLIC_SNAPSHOTS
    ? { localSources: new FileSourceStore(process.env.CAMPUS_LUMEN_PUBLIC_SNAPSHOTS) }
    : {}),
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
console.info(
  "Search planner: " +
    (services.searchPlanner
      ? "enabled"
      : "direct-query fallback (opt in with CAMPUS_LUMEN_SEARCH_PLANNER=1)"),
);
console.info("Content provider: " + (contentProvider?.name ?? "not configured"));
console.info("Model provider: " + (services.sourceAnalyzer ? "configured" : "not configured"));
