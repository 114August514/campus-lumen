import { PublicLink } from "./public-link";
import { COMPARISON_TEXT_LIMIT } from "./source-batch";
import { z } from "zod";
import sites from "../../data/personal-platforms.json" with { type: "json" };
import renderedPages from "../../data/rendered-pages.json" with { type: "json" };
import staticPages from "../../data/static-pages.json" with { type: "json" };
import { catalogSource } from "../search/research-catalog";

export const directPages = [...staticPages, ...renderedPages].map((url) => ({
  ...catalogSource(url)!,
  render: renderedPages.includes(url),
}));
export const personalSites = sites;
const session = {
  site: z.string().refine((id) => sites.some((s) => s.id === id)),
  session: z.uuid(),
};
export const browserSite = "local-browser";
export const closePersonal = z.strictObject({
  ...session,
  site: z.union([session.site, z.literal(browserSite)]),
});
export const siteRequest = z.strictObject({
  session: z.uuid(),
  approved: z.literal(true),
  url: PublicLink,
  action: z.enum(["open", "read", "return"]),
  secureDns: z.boolean().optional(),
});
export type SiteRequest = z.infer<typeof siteRequest>;
const approved = { ...session, approved: z.literal(true) };
export const personalQuery = z.strictObject({
  ...approved,
  // Pass a single plain search term to the local CLI. Exclude flag prefixes and ASCII control characters.
  query: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .refine((q) => !q.startsWith("-") && !Array.from(q).some((ch) => ch.charCodeAt(0) < 32)),
});
export const personalAction = z.union([
  personalQuery,
  z.strictObject({ ...approved, action: z.literal("more") }),
  z.strictObject({ ...approved, action: z.literal("read"), itemId: z.uuid() }),
]);
export type PersonalQuery = z.infer<typeof personalAction>;
export const personalResults = z.object({
  items: z.array(
    z.object({
      title: z.string().min(1),
      date: z.string(),
      url: z.string().nullable(),
      itemId: z.uuid().optional(),
      reviewId: z.uuid().optional(),
      allowExternalModel: z.boolean().optional(),
      selected: z.boolean().optional(),
      summary: z.string().optional(),
      excerpt: z.string().optional(),
      error: z.string().optional(),
    }),
  ),
  more: z.enum(["page", "expand", "end", "unsupported"]).optional(),
  checkedAt: z.iso.datetime(),
  site: z.string(),
});
export type PersonalResults = z.infer<typeof personalResults>;

export const PERSONAL_MODEL_LIMIT = COMPARISON_TEXT_LIMIT;
export const personalAnalysis = z
  .strictObject({
    reviewId: z.uuid(),
    useModel: z.literal(true),
    permissionConfirmed: z.literal(true),
    original: z.string().min(1),
    excerpt: z.string().trim().min(1).max(PERSONAL_MODEL_LIMIT),
    question: z.string().trim().min(2).max(300),
  })
  .refine((v) => v.original.includes(v.excerpt));

export function personalSiteFor(url: string) {
  const host = new URL(url).hostname;
  return personalSites.find(
    (s) => s.verified && s.detail && s.domains.some((d) => host === d || host.endsWith("." + d)),
  );
}
export const personalLink = z
  .strictObject({
    approved: z.literal(true),
    site: z.string(),
    url: PublicLink,
    detail: z.literal(true),
    login: z.boolean(),
  })
  .refine((v) => personalSiteFor(v.url)?.id === v.site && !new URL(v.url).search);
