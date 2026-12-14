import { z } from "zod";

export const blogId = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
export const blogSlug = z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(2).max(100).refine((slug) => !["bookmarks", "newsletter", "category", "author"].includes(slug), "এই ঠিকানাটি সংরক্ষিত / This slug is reserved");
export const blogPostSchema = z.object({
  title: z.string().trim().min(3).max(180), slug: blogSlug, excerpt: z.string().trim().min(20).max(500),
  body: z.string().trim().min(30).max(80000), authorId: blogId, categoryId: blogId,
  tags: z.array(z.string().trim().min(1).max(40)).max(12).transform((tags) => [...new Set(tags)]),
  relatedBookIds: z.array(blogId).max(12).transform((ids) => [...new Set(ids)]), coverId: blogId.optional(), ogImageId: blogId.optional(),
  status: z.enum(["draft", "scheduled", "published", "archived"]), featured: z.boolean(), sample: z.boolean(), commentsEnabled: z.boolean(), notifySubscribers: z.boolean(),
  seoTitle: z.string().trim().max(180), seoDescription: z.string().trim().max(500), publishedAt: z.iso.datetime().optional(),
  revision: z.number().int().min(1).optional(),
});
export const blogCategorySchema = z.object({ name: z.string().trim().min(2).max(80), slug: blogSlug, description: z.string().trim().max(500) });
export const blogAuthorSchema = z.object({ name: z.string().trim().min(2).max(100), bio: z.string().trim().max(1000) });
export const blogListSchema = z.object({ q: z.string().max(200).default(""), category: z.string().max(100).default(""), tag: z.string().max(40).default(""), author: blogId.optional(), page: z.coerce.number().int().min(1).max(10000).default(1), saved: z.string().max(20000).optional() });
export const blogCommentSchema = z.object({ text: z.string().trim().min(10).max(2500) });
export const blogSubscribeSchema = z.object({ email: z.email().trim().toLowerCase().max(254), consent: z.literal(true) });

export function safeBlogLink(href: string) {
  if (href.startsWith("/") && !href.startsWith("//") && !/[\\\u0000-\u001f]/.test(href)) return href;
  try { const url = new URL(href); if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) return url.href; } catch { /* Render unsafe links as plain text. */ }
  return "";
}
export const blogImageIds = (body: string) => [...body.matchAll(/!\[[^\]]*\]\(\/api\/blog\/media\/([a-zA-Z0-9_-]+)(?:\s+"[^"]*")?\)/g)].map((match) => match[1]);

export function blogToc(body: string) {
  let fenced = false;
  return body.split("\n").flatMap((line, index) => {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; return []; }
    const heading = !fenced && /^(#{1,3})\s+(.+)$/.exec(line);
    return heading ? [{ id: `section-${index + 1}`, level: heading[1].length, text: heading[2].replace(/[*_`#]/g, "").trim() }] : [];
  });
}
