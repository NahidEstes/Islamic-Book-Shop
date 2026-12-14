import type { Metadata } from "next";
import { BlogList } from "@/components/blog-list";
import { blogIndexable, blogListing, blogOrigin } from "@/lib/blog-server";

export const dynamic = "force-dynamic";
type Query = { q?: string; category?: string; tag?: string; author?: string; page?: string };
export async function generateMetadata({ searchParams }: { searchParams: Promise<Query> }): Promise<Metadata> {
  const query = await searchParams;
  return { title: "ব্লগ · নূর পাঠশালা", description: "বইয়ের পরিচিতি, পাঠাভ্যাস ও পরিবারের সঙ্গে শেখার গল্প।", alternates: { canonical: `${blogOrigin()}/blog` }, robots: { index: blogIndexable() && !Object.values(query).some(Boolean), follow: true } };
}
export default async function BlogPage({ searchParams }: { searchParams: Promise<Query> }) {
  const input = await searchParams; const params = new URLSearchParams();
  for (const key of ["q", "category", "tag", "author", "page"] as const) if (typeof input[key] === "string") params.set(key, input[key]!);
  const result = await blogListing(params.size ? `?${params}` : "");
  if (!result.data) return <div className="container blog-home"><h1>ব্লগ</h1><p role="alert">{result.status === 400 ? "ফিল্টার বা পৃষ্ঠার নম্বর সঠিক নয়।" : "ব্লগ এখন লোড হচ্ছে না। সার্ভার চালু আছে কি না দেখুন এবং পরে চেষ্টা করুন।"}</p><a href="/blog">আবার চেষ্টা করুন</a></div>;
  return <BlogList data={result.data} query={input.q} category={input.category} tag={input.tag} author={input.author} />;
}
