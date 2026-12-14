import Link from "next/link";
import { ArrowRight, Bookmark, BookOpen, Leaf, Search } from "lucide-react";
import type { BlogListing, PublicBlogPost } from "@/lib/blog-types";
import { bn } from "@/lib/catalog";
import { BlogNewsletter } from "./blog-reader";

export function BlogArt({ post }: { post: PublicBlogPost }) {
  if (post.cover) return <img src={post.cover.url} alt={post.cover.alt} loading="lazy" />;
  if (post.sample) return <img className={`blog-sample-art blog-sample-${post.category.slug}`} src="/images/bookshop-hero.png" alt="" loading="lazy" />;
  return <div className="blog-art" aria-hidden="true"><BookOpen strokeWidth={1} /><span>নূর পাঠশালা</span></div>;
}

export function BlogPostMeta({ post }: { post: PublicBlogPost }) {
  return <p className="blog-card-meta">{post.publishedAt && <time dateTime={post.publishedAt}>{new Date(post.publishedAt).toLocaleDateString("bn-BD", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</time>}<span aria-hidden="true">·</span><span>{bn(post.readingMinutes)} মিনিটের পাঠ</span></p>;
}

export function BlogPostCard({ post, featured = false }: { post: PublicBlogPost; featured?: boolean }) {
  return <article className={featured ? "blog-featured" : "blog-card"}>
    <Link className="blog-card-image" href={`/blog/${post.slug}`} aria-label={`${post.title} পড়ুন`}><BlogArt post={post} /></Link>
    <div className="blog-card-content">
      <div className="blog-post-labels"><Link href={`/blog/category/${post.category.slug}`}>{post.category.name}</Link>{post.sample && <span>নমুনা লেখা</span>}</div>
      <h2><Link href={`/blog/${post.slug}`}>{post.title}</Link></h2><p className="blog-card-excerpt">{post.excerpt}</p>
      <BlogPostMeta post={post} />
      <Link href={`/blog/${post.slug}`} className="blog-read-more">লেখাটি পড়ুন <ArrowRight size={15} /></Link>
    </div>
  </article>;
}

export function BlogCompactPosts({ posts, empty = "এখনও কোনো লেখা প্রকাশ হয়নি।" }: { posts: PublicBlogPost[]; empty?: string }) {
  return <div className="blog-compact-list">{posts.length ? posts.map((post) => <article key={post.id} className="blog-compact-post">
    <Link href={`/blog/${post.slug}`} className="blog-compact-image" aria-label={`${post.title} পড়ুন`}><BlogArt post={post} /></Link>
    <div><h3><Link href={`/blog/${post.slug}`}>{post.title}</Link></h3><BlogPostMeta post={post} /></div>
  </article>) : <p className="blog-empty-note">{empty}</p>}</div>;
}

export function BlogReadingNote() {
  return <section className="blog-reading-note"><div className="blog-note-eyebrow"><span>পাঠের একটি কথা</span><Leaf size={23} strokeWidth={1.4} /></div><h2>মন দিয়ে পড়ুন।<br />উৎসের খোঁজ রাখুন।</h2><p>কোনো উদ্ধৃতি শেয়ার করার আগে মূল উৎস ও তার প্রেক্ষাপট যাচাই করে নিন।</p><small>নূর পাঠশালার সম্পাদকীয় স্মরণিকা</small></section>;
}

export function BlogSearchForm({ data, query = "", category = "", tag = "", author = "", compact = false }: { data?: BlogListing; query?: string; category?: string; tag?: string; author?: string; compact?: boolean }) {
  return <form className={compact ? "blog-sidebar-search" : "blog-search"} method="get" action="/blog" role="search" aria-label="ব্লগে অনুসন্ধান">
    <div className="blog-search-input"><Search size={18} aria-hidden="true" /><input aria-label="ব্লগ খুঁজুন" name="q" type="search" maxLength={200} defaultValue={query} placeholder="লেখা বা বিষয় দিয়ে খুঁজুন…" /></div>
    {!compact && data && <div className="blog-search-filters"><select name="category" aria-label="ব্লগের বিভাগ" defaultValue={category}><option value="">সব বিভাগ</option>{data.categories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}</select><select name="tag" aria-label="ট্যাগ" defaultValue={tag}><option value="">সব ট্যাগ</option>{data.tags.map((tag) => <option key={tag}>{tag}</option>)}</select></div>}
    {author && <input type="hidden" name="author" value={author} />}<button type="submit">খুঁজুন <ArrowRight size={14} /></button>
  </form>;
}

export function BlogList({ data, query = "", category = "", tag = "", author = "", title }: { data: BlogListing; query?: string; category?: string; tag?: string; author?: string; title?: string }) {
  const link = (page: number) => { const params = new URLSearchParams(); if (query) params.set("q", query); if (category) params.set("category", category); if (tag) params.set("tag", tag); if (author) params.set("author", author); if (page > 1) params.set("page", String(page)); return `/blog${params.size ? `?${params}` : ""}`; };
  const currentAuthor = author ? data.authors.find((item) => item.id === author) : null;
  const landing = !query && !category && !tag && !author && data.page === 1;
  const featured = data.featured || data.posts[0];
  const library = landing ? data.posts.filter((post) => post.id !== featured?.id) : data.posts;
  return <div className="container blog-home">
    <div className="blog-intro-grid"><header className="blog-heading"><span className="blog-eyebrow">জ্ঞান, পাঠ ও ভাবনার একটি ঠিকানা</span><h1>{title || (landing ? "আসসালামু আলাইকুম ওয়া রাহমাতুল্লাহ।" : "লেখার সংগ্রহ")}</h1><p>{currentAuthor ? currentAuthor.bio : "বইয়ের পাতায় জানার আনন্দ। পড়ুন, ভাবুন আর সুন্দর একটি পাঠাভ্যাস গড়ে তুলুন।"}</p><div className="blog-ornament" aria-hidden="true"><span />✦<span /></div></header>
      <section className="blog-discovery" aria-label="লেখা খুঁজে নিন"><div className="blog-section-heading"><h2>আপনার পরের পাঠ</h2><Link href="/blog/bookmarks"><Bookmark size={15} /> আমার বুকমার্ক</Link></div><BlogSearchForm data={data} query={query} category={category} tag={tag} author={author} /><nav className="blog-categories" aria-label="ব্লগের বিষয়"><Link href="/blog" aria-current={landing ? "page" : undefined}>সব লেখা</Link>{data.categories.map((item) => <Link href={`/blog/category/${item.slug}`} key={item.id} aria-current={category === item.slug ? "page" : undefined}>{item.name}</Link>)}</nav></section>
    </div>
    {landing && featured && <div className="blog-editorial-grid"><section className="blog-featured-section"><div className="blog-section-heading"><h2>{data.featured ? "নির্বাচিত লেখা" : "সর্বশেষ লেখা"}</h2><span className="blog-editor-pick">{data.featured ? "সম্পাদকের বাছাই" : "নতুন প্রকাশ"}</span></div><BlogPostCard post={featured} featured /></section><section className="blog-recent-section"><div className="blog-section-heading"><h2>সাম্প্রতিক লেখা</h2><a href="#article-library">সব লেখা <ArrowRight size={14} /></a></div><BlogCompactPosts posts={data.posts.slice(0, 4)} /></section></div>}
    {landing && featured ? <div className="blog-editorial-grid blog-secondary-grid"><section id="article-library"><div className="blog-section-heading"><h2>আরও পড়ুন</h2><span>{bn(data.total)}টি প্রকাশিত লেখা</span></div><BlogCompactPosts posts={library} empty="আরও লেখা প্রকাশ হলে এখানে দেখা যাবে।" /></section><section><div className="blog-section-heading"><h2>পাঠের সঙ্গী</h2><Link href="/books">বইয়ের ভুবন <ArrowRight size={14} /></Link></div><BlogReadingNote /></section></div> : <section id="article-library"><div className="blog-section-heading"><h2>{query ? `“${query}” এর ফলাফল` : "লেখার সংগ্রহ"}</h2><span>{bn(data.total)}টি লেখা</span></div>{data.posts.length ? <div className="blog-grid">{data.posts.map((post) => <BlogPostCard key={post.id} post={post} />)}</div> : <div className="panel empty-state"><BookOpen size={35} /><p>এই খোঁজে কোনো লেখা পাওয়া যায়নি।</p><Link href="/blog">সব লেখা দেখুন <ArrowRight size={14} /></Link></div>}</section>}
    {data.pages > 1 && <nav className="blog-pagination" aria-label="ব্লগের পৃষ্ঠা">{data.page > 1 && <Link href={link(data.page - 1)}>← আগের পৃষ্ঠা</Link>}<span>পৃষ্ঠা {bn(data.page)} / {bn(data.pages)}</span>{data.page < data.pages && <Link href={link(data.page + 1)}>পরের পৃষ্ঠা →</Link>}</nav>}
    <BlogNewsletter />
  </div>;
}
