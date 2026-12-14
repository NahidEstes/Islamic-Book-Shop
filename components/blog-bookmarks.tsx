"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { BlogListing } from "@/lib/blog-types";
import { api } from "@/lib/api";
import { savedBlogIds } from "./blog-reader";
import { BlogPostCard } from "./blog-list";

export function BlogBookmarks() {
  const [data, setData] = useState<BlogListing | null>(null), [error, setError] = useState(""), [page, setPage] = useState(1);
  useEffect(() => { let active = true; setData(null); setError(""); const saved = savedBlogIds().join(","); void api<BlogListing>(`/blog/posts?saved=${encodeURIComponent(saved)}&page=${page}`).then((data) => { if (active) setData(data); }).catch((error: Error) => { if (active) setError(error.message); }); return () => { active = false; }; }, [page]);
  return <div className="container blog-home"><header className="blog-heading"><div><span className="eyebrow">পরে পড়ার জন্য</span><h1>আমার বুকমার্ক</h1><p>এই ব্রাউজারে রাখা লেখাগুলো। সাইটের ডেটা মুছলে বুকমার্কও মুছে যাবে।</p></div><Link href="/blog">সব লেখা →</Link></header>{error && <p role="alert">{error}</p>}{!data && !error && <p>লোড হচ্ছে…</p>}{data && <>{data.posts.length ? <div className="blog-grid">{data.posts.map((post) => <BlogPostCard key={post.id} post={post} />)}</div> : <p className="panel">এখনও কোনো প্রকাশিত লেখা বুকমার্ক করা নেই।</p>}{data.pages > 1 && <nav className="blog-pagination" aria-label="বুকমার্কের পৃষ্ঠা"><button className="button button-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>← আগের পৃষ্ঠা</button><span>{page} / {data.pages}</span><button className="button button-outline" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>পরের পৃষ্ঠা →</button></nav>}</>}</div>;
}
