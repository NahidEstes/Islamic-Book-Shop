import "server-only";
import { cache } from "react";
import type { BlogDetail, BlogListing } from "./blog-types";

export const blogOrigin = () => (process.env.PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
export const blogIndexable = () => process.env.SITE_INDEXING === "true";
export async function blogServerGet<T>(path: string): Promise<{ data: T; status: number } | { data: null; status: number }> {
  try {
    const base = process.env.API_INTERNAL_URL || "http://127.0.0.1:4000";
    const response = await fetch(`${base}/api/blog${path}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    return response.ok ? { data: await response.json() as T, status: response.status } : { data: null, status: response.status };
  } catch { return { data: null, status: 503 }; }
}
export const blogListing = cache((query = "") => blogServerGet<BlogListing>(`/posts${query}`));
export const blogDetail = cache((slug: string) => blogServerGet<BlogDetail | { redirect: string }>(`/posts/${encodeURIComponent(slug)}`));
