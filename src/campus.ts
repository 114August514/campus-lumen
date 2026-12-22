import { SOURCE_BATCH_LIMIT } from "./source-batch";
import { z } from "zod";

const id=z.string().regex(/^[a-f0-9]{64}$/);
export const CampusUrl=z.string().url().refine(value=>{
  const u=new URL(value);
  return u.protocol==="https:" && u.hostname.endsWith(".ustc.edu.cn") &&
    !u.username && !u.password && !u.port && !u.search && !u.hash;
});
export const CAMPUS_PAGE_SIZE=10;
const selectedUrls=z.array(CampusUrl).min(1).max(SOURCE_BATCH_LIMIT).refine(urls=>new Set(urls).size===urls.length);
export const CampusSearch=z.object({
  query:z.string().trim().max(300),limit:z.int().min(1).max(CAMPUS_PAGE_SIZE).default(CAMPUS_PAGE_SIZE),
  selected:selectedUrls.optional(),
  offset:z.int().nonnegative().default(0),snapshot:id.optional(),
}).strict().refine(v=>v.selected?!!v.snapshot&&!v.offset:!v.offset||!!v.snapshot);
export const CampusRead=z.object({
  query:z.string().trim().min(1).max(300),snapshot:id,urls:selectedUrls,
  useModel:z.boolean().optional(),
}).strict();
export const CampusResult=z.object({
  snapshot:id,count:z.int().positive(),total:z.int().nonnegative().nullable(),nextOffset:z.int().positive().optional(),
  allowExternalModel:z.boolean().optional(),
  results:z.array(z.object({title:z.string(),url:CampusUrl,publishedAt:z.string().nullable(),
    author:z.string(),providerResultId:z.string(),allowExternalModel:z.boolean().optional()})).max(CAMPUS_PAGE_SIZE),
});
export type CampusResult=z.infer<typeof CampusResult>;
export const CampusProvenance=z.object({
  snapshot:id,
  documents:z.array(z.object({documentId:z.string(),publisher:z.string(),
    publishedAt:z.string().nullable(),format:z.string()})).min(1).max(SOURCE_BATCH_LIMIT),
});
