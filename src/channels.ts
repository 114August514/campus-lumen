import {PublicLink} from "./public-link";
import {z} from "zod";
import sites from "../data/personal-platforms.json" with {type:"json"};
import renderedPages from "../data/rendered-pages.json" with {type:"json"};
import staticPages from "../data/static-pages.json" with {type:"json"};
import {catalogSource} from "./search/research-catalog";

export const directPages=[...staticPages,...renderedPages].map(url=>({
  ...catalogSource(url)!,render:renderedPages.includes(url),
}));
export const personalSites=sites;
export const personalQuery=z.strictObject({
  approved:z.literal(true),site:z.string(),detail:z.boolean(),
  query:z.string().trim().min(2).max(120).refine(q=>!q.startsWith("-")&&!/[\u0000-\u001f]/.test(q)),
}).refine(q=>sites.some(site=>site.id===q.site&&(!q.detail||!!site.detail)));
export type PersonalQuery=z.infer<typeof personalQuery>;
export const personalResults=z.object({
  items:z.array(z.object({
    title:z.string().min(1).max(180),date:z.string().max(60),url:z.string().nullable(),
    reviewId:z.uuid().optional(),allowExternalModel:z.boolean().optional(),
    excerpt:z.string().max(2400).optional(),error:z.string().optional(),
  })).max(3),
  checkedAt:z.iso.datetime(),site:z.string(),
});
export type PersonalResults=z.infer<typeof personalResults>;

export const personalAnalysis=z.strictObject({
  reviewId:z.uuid(),useModel:z.literal(true),permissionConfirmed:z.literal(true),
  original:z.string().min(1).max(2400),excerpt:z.string().trim().min(1).max(2400),
  question:z.string().trim().min(2).max(300),
}).refine(v=>v.original.includes(v.excerpt));

export function personalSiteFor(url:string){
  const host=new URL(url).hostname;
  return personalSites.find(s=>s.verified&&s.detail&&s.domains.some(d=>host===d||host.endsWith("."+d)));
}
export const personalLink=z.strictObject({
  approved:z.literal(true),site:z.string(),url:PublicLink,detail:z.literal(true),login:z.boolean(),
}).refine(v=>personalSiteFor(v.url)?.id===v.site&&!new URL(v.url).search);
