import { channelRoutes } from "./channels";
import { localFileRoutes } from "./project-files";
import { campusRoutes } from "./campus";
import { scopeReceipts } from "./scope-receipts";
import { Hono } from "hono";
import type { AppDependencies } from "./dependencies";
import { comparisonRoutes } from "./routes/comparison";
import { briefRoutes } from "./routes/brief";
import { opportunityRoutes } from "./routes/opportunity";
import { researchRoutes } from "./routes/research";
import { searchRoutes } from "./routes/search";
import { sourceRoutes } from "./routes/source";

export function createApp(dependencies: AppDependencies = {}) {
  const app = new Hono();
  if (dependencies.channels)
    app.route(
      "/api/channels",
      channelRoutes(dependencies.channels, dependencies.sourceStore, dependencies.researcher),
    );
  app.route("/api/files", localFileRoutes(dependencies.fileProject, dependencies.researcher));
  app.route("/api/campus", campusRoutes(dependencies.campus, dependencies.researcher));
  app.get("/api/health", (context) =>
    context.json({
      status: "ok" as const,
      ...(dependencies.channels
        ? {
            sourceAccess: true,
            browserAccess: !!dependencies.channels.browser,
            linkAvailable: !!dependencies.channels.reader,
            renderAvailable: !!(dependencies.channels.render || dependencies.channels.reader),
            personalAccess: !!dependencies.channels.reach,
          }
        : {}),
      ...(dependencies.fileProject ? { fileImport: true } : {}),
      ...(dependencies.campus ? { campusAvailable: true } : {}),
      searchProvider: dependencies.searchProvider?.name ?? null,
      searchPlannerConfigured: Boolean(dependencies.searchPlanner),
      contentProvider: dependencies.contentProvider?.name ?? null,
      modelConfigured: Boolean(dependencies.sourceAnalyzer),
      sourceStoreConfigured: Boolean(dependencies.sourceStore),
    }),
  );

  // A receipt issued during resolution must be recognised during assessment and brief verification.
  const receipts = dependencies.scopeReceipts ?? scopeReceipts();
  const getSnapshot = async (id: string) =>
    (await dependencies.localSources?.get(id)) ??
    (await dependencies.comparisonSources?.get(id)) ??
    (await dependencies.sourceStore?.get(id));
  app.route("/api", comparisonRoutes(dependencies));
  app.route("/api", briefRoutes(dependencies, getSnapshot, receipts));
  app.route("/api", opportunityRoutes(dependencies, getSnapshot, receipts));
  app.route("/api", researchRoutes(dependencies));
  app.route("/api", searchRoutes(dependencies));
  app.route("/api", sourceRoutes(dependencies));
  return app;
}
