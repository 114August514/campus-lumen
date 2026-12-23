import { z } from "zod";
import { apiFetch } from "../session";
import { ReadingFormat, readingTitles, type Brief } from "./brief";

// This exact, editable example is the entire extraction input. A goal can
// contain an appended profile. Keep personal context and source excerpts out.
export function workflowExample(brief: Brief) {
  const { reading, investigation } = brief;
  const dimensions = reading?.comparison?.table ?? brief.synthesis?.table;
  return [
    reading?.title || brief.goal.split("\n")[0]?.slice(0, 1500),
    ...(investigation?.queries.map(
      (query, i) =>
        "第 " +
        (i + 1) +
        " 轮" +
        (i === 2 && investigation.literature ? "题录核查" : "检索") +
        "：" +
        query,
    ) ?? []),
    dimensions?.length ? "比较维度：" + dimensions.map((row) => row.label).join("、") : "",
    reading ? "成果形式：" + readingTitles[reading.format] : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export const Method = z.object({
  name: z.string().trim().min(1).max(80),
  steps: z.string().trim().min(1).max(1200),
  sources: z.string().trim().max(400),
});
export const Workflow = Method.extend({
  id: z.uuid(),
  rounds: z.int().min(1).max(3),
  format: ReadingFormat,
}).strict();
export type Workflow = z.infer<typeof Workflow>;
export function instructions(w: Workflow) {
  return [w.steps, w.sources && "来源偏好：" + w.sources].filter(Boolean).join("\n");
}

export const GuideRequest = z.strictObject({
  text: z.string().trim().min(1).max(8000),
  mode: z.enum(["clarify", "extract"]),
  turns: z
    .array(z.strictObject({ question: z.string().max(400), answer: z.string().max(1000) }))
    .max(16),
});
export type GuideRequest = z.infer<typeof GuideRequest>;
export const Guide = z.object({
  summary: z.string().trim().min(1).max(2500),
  facts: z.array(z.string().max(300)).max(6),
  unknowns: z.array(z.string().max(300)).max(6),
  questions: z
    .array(z.object({ text: z.string().trim().min(1).max(400), hint: z.string().max(300) }))
    .max(2),
  method: Method,
});
export type Guide = z.infer<typeof Guide>;
export async function requestGuide(input: GuideRequest, signal: AbortSignal) {
  const res = await apiFetch("/api/guide", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(GuideRequest.parse(input)),
    signal,
  });
  if (!res.ok)
    throw new Error(
      res.status === 429
        ? "额度不足或有研究正在进行，仍可直接编辑。"
        : "暂时无法生成建议，你可以直接编辑。",
    );
  return Guide.parse(await res.json());
}
