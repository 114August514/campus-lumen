import { z } from "zod";

export const ReadingFormat = z.enum(["answer", "digest", "checklist", "comparison"]);
export type ReadingFormat = z.infer<typeof ReadingFormat>;
export const readingTitles = {
  answer: "问题答复",
  digest: "资料要点",
  checklist: "操作清单",
  comparison: "对照表",
} as const;
