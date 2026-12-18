import { z } from "zod";
import { CandidateSource } from "./comparison";
import { Brief } from "./brief";

const query=z.string().trim().min(2).max(300);
export const Plan=z.object({
  goal:z.string().trim().min(2).max(4000),queries:z.tuple([query,query]),
  pages:z.union([z.literal(1),z.literal(2)]),
}).strict();
export type Plan=z.infer<typeof Plan>;
export const Pass=z.object({
  query,focus:z.string().max(400),gap:z.string().max(500),found:z.int().nonnegative(),
  pages:CandidateSource.array().max(2),cost:z.number().nullable(),skipped:z.int().nonnegative(),
}).strict();
export type Pass=z.infer<typeof Pass>;

export const Investigation=z.object({
  plan:Plan,completed:Pass.array().max(2),amendment:z.string().max(1000),
});
export type Investigation=z.infer<typeof Investigation>;
export const AuthorizedInvestigation=Investigation.extend({approved:z.literal(true)}).strict()
  .refine(v=>v.completed.every((r,i)=>r.query===v.plan.queries[i] && r.pages.length<=v.plan.pages) &&
    new Set(v.completed.flatMap(r=>r.pages.map(p=>p.versionId))).size===v.completed.reduce((sum,r)=>sum+r.pages.length,0));
export const ResearchUpdate=z.discriminatedUnion("kind",[
  z.object({kind:z.literal("progress"),label:z.string()}),
  z.object({kind:z.literal("pass"),pass:Pass}),
  z.object({kind:z.literal("result"),result:Brief}),
  z.object({kind:z.literal("error"),message:z.string()}),
]);
export type ResearchUpdate=z.infer<typeof ResearchUpdate>;
