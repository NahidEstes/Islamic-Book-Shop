import type { MetadataRoute } from "next";
import { blogListing, blogOrigin } from "@/lib/blog-server";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = blogOrigin(); const result: MetadataRoute.Sitemap = [{ url: `${origin}/blog`, changeFrequency: "weekly", priority: .7 }];
  let page = 1;
  do { const data = (await blogListing(`?page=${page}`)).data; if (!data) break;
    for (const post of data.posts) result.push({ url: `${origin}/blog/${post.slug}`, lastModified: post.updatedAt, changeFrequency: "monthly", priority: .6 });
    if (page >= data.pages) break; page++;
  } while (page <= 10000);
  return result;
}
