import { SOURCE_BATCH_LIMIT } from "./source-batch";
import { z } from "zod";

export const FileFormat = z.enum(["pdf", "docx", "xlsx", "pptx", "txt", "md", "csv"]);
export const ProjectFile = z
  .object({
    title: z.string().min(1).max(250),
    format: FileFormat,
    status: z.enum(["complete", "partial"]),
    text: z.string().min(1).max(240000),
    versionId: z.string().regex(/^[a-f0-9]{64}$/),
    acquiredAt: z.iso.datetime(),
  })
  .strict();
export type ProjectFile = z.infer<typeof ProjectFile>;
export const FileQuestion = z
  .object({
    question: z.string().trim().min(1).max(300),
    files: ProjectFile.array().min(1).max(SOURCE_BATCH_LIMIT),
    useModel: z.boolean().optional(),
  })
  .strict()
  .refine((r) => new Set(r.files.map((f) => f.versionId)).size === r.files.length);
export const fileKey = (id: string) => "campus-lumen.files.v1." + id;
export const fileModelKey = (id: string) => "campus-lumen.files-model.v1." + id;
export function localFiles(id: string) {
  return ProjectFile.array().parse(JSON.parse(localStorage.getItem(fileKey(id)) ?? "[]"));
}
export const fileOrigin = (versionId: string) => "urn:campus-lumen:local:" + versionId;
