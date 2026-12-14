import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowRight, CalendarDays, ChevronRight, Clock3, Home, UserRound } from "lucide-react";
import { blogDetail, blogIndexable, blogListing, blogOrigin } from "@/lib/blog-server";
import { blogToc } from "@/lib/blog-validation";
import { BlogMarkdown } from "@/components/blog-markdown";
import { BlogComments, BlogNewsletter, BlogReaderActions } from "@/components/blog-reader";
import { BlogArt, BlogCompactPosts, BlogPostCard, BlogSearchForm } from "@/components/blog-list";
import { BlogShopSpotlight } from "@/components/blog-shop-spotlight";
import { BookCard } from "@/components/book-card";
import { bn } from "@/lib/catalog";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params; const result = await blogDetail(slug);
  if (!result.data || "redirect" in result.data) return { title: "ব্লগ", robots: { index: false } };
  const { post } = result.data; const url = `${blogOrigin()}/blog/${post.slug}`; const image = post.ogImage || post.cover;
  return { title: post.seoTitle || post.title, description: post.seoDescription || post.excerpt, alternates: { canonical: url }, robots: { index: blogIndexable(), follow: true },
    openGraph: { type: "article", title: post.seoTitle || post.title, description: post.seoDescription || post.excerpt, url, publishedTime: post.publishedAt, modifiedTime: post.updatedAt, authors: [post.author.name], ...(image ? { images: [{ url: blogOrigin() + image.url, alt: image.alt }] } : {}) },
    twitter: { card: image ? "summary_large_image" : "summary", title: post.seoTitle || post.title, description: post.seoDescription || post.excerpt, ...(image ? { images: [blogOrigin() + image.url] } : {}) } };
}
export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params; const [result, sidebarResult] = await Promise.all([blogDetail(slug), blogListing()]);
  if (!result.data) { if (result.status === 404) notFound(); return <div className="container blog-home"><h1>লেখাটি লোড হচ্ছে না</h1><p>পরে আবার চেষ্টা করুন।</p><Link href="/blog">ব্লগে ফিরুন</Link></div>; }
  if ("redirect" in result.data) permanentRedirect(`/blog/${result.data.redirect}`);
  const { post, books, relatedPosts } = result.data; const toc = blogToc(post.body);
  const otherPosts = (sidebarResult.data?.posts || relatedPosts).filter((item) => item.id !== post.id);
  const categories = sidebarResult.data?.categories || [post.category];
  const schema = { "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, description: post.excerpt, datePublished: post.publishedAt, dateModified: post.updatedAt, author: { "@type": "Person", name: post.author.name }, mainEntityOfPage: `${blogOrigin()}/blog/${post.slug}`, ...(post.cover ? { image: blogOrigin() + post.cover.url } : {}) };
  return <div className="container blog-article-page">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
    <div className="blog-detail-grid"><div className="blog-detail-main">
      <nav className="blog-breadcrumb" aria-label="অবস্থান"><Link href="/"><Home size={12} /> হোম</Link><ChevronRight size={12} /><Link href="/blog">ব্লগ</Link><ChevronRight size={12} /><Link href={`/blog/category/${post.category.slug}`}>{post.category.name}</Link><ChevronRight size={12} /><span aria-current="page">{post.title}</span></nav>
      <article className="blog-article"><header className="blog-article-heading"><div className="blog-post-labels"><Link href={`/blog/category/${post.category.slug}`}>{post.category.name}</Link>{post.sample && <span>নমুনা লেখা</span>}</div><h1>{post.title}</h1><p>{post.excerpt}</p><div className="blog-meta"><Link href={`/blog/author/${post.author.id}`}><UserRound size={14} /> {post.author.name}</Link><time dateTime={post.publishedAt}><CalendarDays size={14} /> {new Date(post.publishedAt!).toLocaleDateString("bn-BD", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}</time><span><Clock3 size={14} /> {bn(post.readingMinutes)} মিনিটের পাঠ</span></div></header>
        {(post.cover || post.sample) && <figure className="blog-article-cover">{post.cover ? <img src={post.cover.url} alt={post.cover.alt} fetchPriority="high" /> : <BlogArt post={post} />}<figcaption>{post.cover ? <>{post.cover.caption}{post.cover.credit ? ` · ${post.cover.credit}` : ""}</> : "বিন্যাসের নমুনা ছবি · নূর বুকশপ"}</figcaption></figure>}
        {toc.length > 0 && <details className="blog-toc"><summary>এই লেখায় কী আছে</summary><nav aria-label="লেখার সূচিপত্র">{toc.map((heading) => <a key={heading.id} href={`#${heading.id}`} className={heading.level === 3 ? "toc-nested" : ""}>{heading.text}</a>)}</nav></details>}
        <BlogMarkdown body={post.body} /><nav className="blog-tags" aria-label="লেখার ট্যাগ">{post.tags.map((tag) => <Link key={tag} href={`/blog?tag=${encodeURIComponent(tag)}`}>#{tag}</Link>)}</nav><BlogReaderActions id={post.id} title={post.title} />
        <section className="blog-author-card" aria-label="লেখকের পরিচিতি"><div className="blog-author-icon" aria-hidden="true"><UserRound size={24} strokeWidth={1.5} /></div><div><h2>{post.author.name}</h2><p>{post.author.bio}</p><Link href={`/blog/author/${post.author.id}`}>লেখকের অন্য লেখা <ArrowRight size={14} /></Link></div></section>
        <BlogComments slug={post.slug} enabled={post.commentsEnabled} />
      </article>
      {relatedPosts.length > 0 && <section className="blog-related"><div className="blog-section-heading"><h2>সম্পর্কিত লেখা</h2><Link href="/blog">সব লেখা <ArrowRight size={14} /></Link></div><BlogCompactPosts posts={relatedPosts} /></section>}
      {books.length > 0 && <section className="blog-related"><div className="blog-section-heading"><h2>এই পাঠের সঙ্গে বই</h2><Link href="/books">সব বই <ArrowRight size={14} /></Link></div><div className="blog-related-books">{books.map((book) => <BookCard key={book.id} product={book} />)}</div></section>}
    </div><aside className="blog-article-sidebar" aria-label="আরও পড়ার জন্য"><BlogSearchForm compact /><BlogShopSpotlight relatedBooks={books} />
      {otherPosts.length > 0 && <section className="blog-sidebar-panel"><div className="blog-section-heading"><h2>সাম্প্রতিক লেখা</h2><Link href="/blog">সব লেখা <ArrowRight size={13} /></Link></div><BlogCompactPosts posts={otherPosts.slice(0, 3)} /></section>}
      <section className="blog-sidebar-panel"><div className="blog-section-heading"><h2>বিভাগ</h2><Link href="/blog">সব লেখা <ArrowRight size={13} /></Link></div><nav className="blog-sidebar-categories" aria-label="ব্লগের বিভাগ">{categories.map((category) => <Link key={category.id} href={`/blog/category/${category.slug}`} aria-current={category.id === post.category.id ? "page" : undefined}>{category.name}<ChevronRight size={14} /></Link>)}</nav></section>
      {otherPosts[0] && <section className="blog-sidebar-panel blog-suggestion"><h2>এটিও পড়তে পারেন</h2><BlogPostCard post={otherPosts[0]} /></section>}
    </aside></div>
    <BlogNewsletter />
  </div>;
}
