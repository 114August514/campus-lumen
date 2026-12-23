import personalPlatforms from "../../data/personal-platforms.json" with { type: "json" };
import { PublicLink } from "./public-link";
import { z } from "zod";
import { CandidateSource } from "./comparison";
import { Brief, ReadingFormat } from "./brief";

// Personal channels have a separate user-approved, local-only workflow.
export const personalDomains = Array.from(
  new Set([
    "xhslink.com",
    "b23.tv",
    "qun.qq.com",
    "qm.qq.com",
    ...personalPlatforms.flatMap((s) => s.domains),
  ]),
);
export function publicHost(hostname: string) {
  const name = hostname.replace(/\.$/, "");
  return !personalDomains.some((host) => name === host || name.endsWith("." + host));
}

const query = z.string().trim().min(2).max(300);
export const Plan = z
  .object({
    goal: z.string().trim().min(2).max(4000),
    queries: z.array(query).min(1).max(3),
    format: ReadingFormat.optional(),
    startUrl: PublicLink.refine((url) => publicHost(new URL(url).hostname)).optional(),
    literature: z.boolean().optional(),
    pages: z.union([z.literal(1), z.literal(2)]),
  })
  .strict()
  .refine((p) => (!p.literature || p.queries.length === 3) && (!p.startUrl || p.pages === 2));
export type Plan = z.infer<typeof Plan>;
export const Pass = z
  .object({
    provider: z.enum(["exa", "crossref"]).optional(),
    query,
    focus: z.string().max(400),
    gap: z.string().max(500),
    found: z.int().nonnegative(),
    waiting: PublicLink.array().max(2).optional(),
    pages: CandidateSource.array().max(2),
    cost: z.number().nullable(),
    skipped: z.int().nonnegative(),
  })
  .strict();
export type Pass = z.infer<typeof Pass>;

export const Investigation = z.object({
  plan: Plan,
  completed: Pass.array().max(3),
  amendment: z.string().max(1000),
});
export type Investigation = z.infer<typeof Investigation>;
export const AuthorizedInvestigation = Investigation.extend({ approved: z.literal(true) })
  .strict()
  .refine(
    (v) =>
      v.completed.every(
        (r, i) =>
          r.query === v.plan.queries[i] &&
          r.pages.length <= v.plan.pages &&
          (r.provider ?? "exa") === (v.plan.literature && i === 2 ? "crossref" : "exa"),
      ) &&
      new Set(v.completed.flatMap((r) => r.pages.map((p) => p.versionId))).size ===
        v.completed.reduce((sum, r) => sum + r.pages.length, 0),
  );
export const ResearchUpdate = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("progress"), label: z.string() }),
  z.object({ kind: z.literal("pass"), pass: Pass }),
  z.object({ kind: z.literal("result"), result: Brief }),
  z.object({ kind: z.literal("error"), message: z.string() }),
]);
export type ResearchUpdate = z.infer<typeof ResearchUpdate>;
