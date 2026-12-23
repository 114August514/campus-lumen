import { z } from "zod";

// Also applied by the anonymous worker. DNS and address checks run at the connection boundary.
export function publicLink(value: string) {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.port || u.username || u.password || value.length > 2048)
      return;
    if (
      !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname) ||
      /\.(?:local|localhost|internal|invalid|test|onion|lan|home|arpa)$/i.test(u.hostname)
    )
      return;
    for (const key of u.searchParams.keys())
      if (
        /token|cookie|session|signature|password|auth|secret|credential|(?:^|_)key$|^sig$|^code$/i.test(
          key,
        )
      )
        return;
    u.hash = "";
    return u.href;
  } catch {
    return;
  }
}
export const PublicLink = z
  .string()
  .trim()
  .transform((s, ctx) => {
    const url = publicLink(s);
    if (!url) {
      ctx.addIssue({ code: "custom", message: "请使用不含登录信息的公开 HTTPS 网址" });
      return z.NEVER;
    }
    return url;
  });
export const PageRead = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    title: z.string().max(250),
    text: z.string().min(80).max(120000),
    rendered: z.boolean(),
  }),
  z.object({ status: z.enum(["login", "blocked", "unavailable"]) }),
]);
export type PageRead = z.infer<typeof PageRead>;
export type PublicReader = (url: string, signal: AbortSignal) => Promise<PageRead>;
