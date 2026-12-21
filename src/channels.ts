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
    excerpt:z.string().max(2400).optional(),error:z.string().optional(),
  })).max(3),
  checkedAt:z.iso.datetime(),site:z.string(),
});
export type PersonalResults=z.infer<typeof personalResults>;
