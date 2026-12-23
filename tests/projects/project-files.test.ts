import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { Brief, readingProcessingLabel } from "../../src/domain/brief";
import { briefMarkdown } from "../../src/domain/brief-file";
import { localFileRoutes } from "../../src/server/project-files";

describe("localFileRoutes consent, fingerprint, and processing status", () => {
  const sampleText = "本项目面向大二本科生，提供免费宿舍与每月2000元津贴。";
  const sampleFile = {
    title: "notice.md",
    format: "md" as const,
    status: "complete" as const,
    text: sampleText,
    versionId: createHash("sha256").update(sampleText, "utf8").digest("hex"),
    acquiredAt: "2026-12-19T00:00:00.000Z",
  };

  test("rejects mismatched content fingerprint before calling any external model", async () => {
    let modelCalls = 0;
    const app = localFileRoutes(undefined, async () => {
      modelCalls++;
      return { passages: [], unanswered: ["should not run"] };
    });

    const tampered = { ...sampleFile, text: sampleText + "（篡改内容）" };
    const response = await app.request("/read", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ files: [tampered], question: "有没有免费宿舍？", useModel: true }),
    });
    expect(response.status).toBe(422);
    expect(modelCalls).toBe(0);
  });

  test("never invokes external researcher unless useModel is explicitly true, and records truthful processing states", async () => {
    let modelCalls = 0;
    const app = localFileRoutes(undefined, async () => {
      modelCalls++;
      return {
        passages: [
          {
            text: "提供免费宿舍。",
            citations: [{ document: "D1", quote: "提供免费宿舍", start: 11 }],
          },
        ],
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

    // With explicit useModel: true and valid SHA-256 -> calls researcher and marks model-assisted.
    const withConsent = await app.request("/read", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ files: [sampleFile], question: "有没有免费宿舍？", useModel: true }),
    });
    expect(modelCalls).toBe(1);
    expect(withConsent.status).toBe(200);
    const brief = Brief.parse(await withConsent.json());
    expect(brief.reading?.format).toBe("answer");
    expect(brief.reading?.processing).toBe("model-assisted");
    expect(brief.reading?.answer.passages.length).toBe(1);
    const md = briefMarkdown(brief);
    expect(md).toContain("模型整理");
    expect(md).not.toContain("原文摘录，未发送给模型");
    expect(md).not.toContain("未发送给模型");

    // Verify truthful labels for fallback, timeout fallback, and legacy records without processing field.
    const fallbackBrief: Brief = {
      ...brief,
      reading: { ...brief.reading!, format: "digest", processing: "model-fallback-local" },
    };
    expect(readingProcessingLabel(fallbackBrief, 1)).toContain("模型分析失败，以下为原文摘录");
    expect(briefMarkdown(fallbackBrief)).not.toContain("未发送给模型");

    const timeoutBrief: Brief = {
      ...brief,
      reading: { ...brief.reading!, format: "digest", processing: "model-timeout-fallback-local" },
    };
    expect(readingProcessingLabel(timeoutBrief, 1)).toContain("无法确认模型是否收到资料");
    expect(briefMarkdown(timeoutBrief)).toContain("无法确认模型是否收到资料");

    const legacyBrief: Brief = {
      ...brief,
      reading: { format: "digest", files: true, answer: brief.reading!.answer },
    };
    expect(readingProcessingLabel(legacyBrief, 1)).toContain("无法确认是否曾发送给模型");
    expect(briefMarkdown(legacyBrief)).not.toContain("原文摘录，未发送给模型");
    expect(briefMarkdown(legacyBrief)).not.toContain("未发送给模型");
  });
});
