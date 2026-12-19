import { describe, expect, test } from "bun:test";
import { localFileRoutes } from "../src/server/project-files";

describe("localFileRoutes model consent gate", () => {
  const sampleFile = {
    title: "notice.md",
    format: "md" as const,
    status: "complete" as const,
    text: "本项目面向大二本科生，提供免费宿舍与每月2000元津贴。",
    versionId: "a".repeat(64),
    acquiredAt: "2026-12-19T00:00:00.000Z",
  };

  test("never invokes external researcher unless useModel is explicitly true", async () => {
    let modelCalls = 0;
    const app = localFileRoutes(undefined, async () => {
      modelCalls++;
      return {
        passages: [{ text: "提供免费宿舍。", citations: [{ document: "D1", quote: "提供免费宿舍", start: 11 }] }],
        unanswered: [],
      };
    });

    // Without useModel -> must NOT call researcher (falls through to local parser, which is undefined -> 422).
    const noConsent = await app.request("/read", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ files: [sampleFile], question: "有没有免费宿舍？" }),
    });
    expect(modelCalls).toBe(0);
    expect(noConsent.status).toBe(422);

    // With explicit useModel: true -> calls researcher and anchors strictly.
    const withConsent = await app.request("/read", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ files: [sampleFile], question: "有没有免费宿舍？", useModel: true }),
    });
    expect(modelCalls).toBe(1);
    expect(withConsent.status).toBe(200);
    const body = await withConsent.json() as { reading?: { format?: string; answer?: { passages?: unknown[] } } };
    expect(body.reading?.format).toBe("answer");
    expect(body.reading?.answer?.passages?.length).toBe(1);
  });
});
