"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, ArrowUpRight, BookOpen, Sparkles } from "lucide-react";
import { Suspense, type ReactNode } from "react";
import { HomeDataProvider, useHomeData } from "./home-data";
import { useStore } from "./store-provider";
import { BookCard } from "./book-card";
import { Collections } from "./collections";
import { CategoryIcon } from "./category-icon";
import { HomeBlogArticles, HomeBookFinder, HomeBudget, HomeFaq, HomeGiftSets, HomeReaderReviews, HomeRecentBooks, HomeWeeklyBook } from "./home-discovery";
import { defaultHomeSettings, orderedHomeSections, type HomeSectionId, type HomeSettings } from "@/lib/home-settings";
import { availableQuantity, salePrice } from "@/lib/availability";
import { categories, categoryName } from "@/lib/catalog";
import { suggestedBooks } from "@/lib/home-discovery";
import styles from "./home-landing.module.css";

const shelves = [{ id: "featured", label: "নির্বাচিত বই", href: "/books?featured=true" }, { id: "new", label: "নতুন সংযোজন", href: "/books?sort=newest" }, { id: "offers", label: "ছাড়ের বই", href: "/books?discount=true" }, { id: "bestsellers", label: "বেশি বিক্রি", href: "/books" }] as const;
function BookTabs() {
  const store = useStore(), resource = useHomeData(), params = useSearchParams(), router = useRouter();
  const category = params.get("category") || "all", query = (params.get("q") || "").trim().toLowerCase();
  const tab = shelves.find((shelf) => shelf.id === params.get("shelf")) || shelves[0];
  function change(key: string, value: string) { const next = new URLSearchParams(params.toString()); next.set(key, value); router.push(`/?${next}`, { scroll: false }); }
  const products = store.products.filter((book) => (category === "all" || book.category === category) && (!query || `${book.title} ${book.author} ${book.publisher} ${book.translator || ""} ${book.isbn || ""} ${(book.tags || []).join(" ")}`.toLowerCase().includes(query)));
  const books = tab.id === "new" ? products.slice().reverse() : tab.id === "offers" ? products.filter((book) => availableQuantity(book) > 0 && book.originalPrice > salePrice(book)).sort((a, b) => salePrice(a) / a.originalPrice - salePrice(b) / b.originalPrice) : tab.id === "bestsellers" ? (resource.data?.bestsellers || []).flatMap((entry) => products.find((book) => book.id === entry.productId) || []) : products.filter((book) => book.featured);
  const allHref = new URL(tab.href, "https://local.invalid"); if (category !== "all") allHref.searchParams.set("category", category); if (query) allHref.searchParams.set("q", query);
  return <section className="catalog-section container home-catalog" id="books">
    <div className="category-row" aria-label="বইয়ের বিভাগ">{categories.map((item) => <button key={item.id} className={`category-pill ${category === item.id ? "active" : ""}`} aria-pressed={category === item.id} onClick={() => change("category", item.id)}><CategoryIcon name={item.icon} /><span>{item.label}</span></button>)}</div>
    <div className="section-heading"><div><span className="eyebrow">ভালো বইয়ের সাথে সুন্দর পথচলা</span><h2>{query ? `“${params.get("q")}” এর ফলাফল` : "আপনার পরের প্রিয় বই"}<i /></h2></div><Link className="text-link" href={`${allHref.pathname}${allHref.search}`}>সব দেখুন <ArrowRight size={16} /></Link></div>
    <div role="tablist" aria-label="বইয়ের সংগ্রহ" className={styles.tabs}>{shelves.map((shelf, index) => <button key={shelf.id} id={`shelf-${shelf.id}`} role="tab" aria-selected={tab.id === shelf.id} aria-controls="home-book-panel" tabIndex={tab.id === shelf.id ? 0 : -1} onClick={() => change("shelf", shelf.id)} onKeyDown={(event) => { let next = index; if (event.key === "ArrowRight") next = (index + 1) % shelves.length; else if (event.key === "ArrowLeft") next = (index + shelves.length - 1) % shelves.length; else if (event.key === "Home") next = 0; else if (event.key === "End") next = shelves.length - 1; else return; event.preventDefault(); change("shelf", shelves[next].id); event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus(); }}>{shelf.label}</button>)}</div>
    <div role="tabpanel" id="home-book-panel" aria-labelledby={`shelf-${tab.id}`} tabIndex={0} className={styles.tabPanel}>{tab.id === "bestsellers" && <p className={styles.note}>ডেলিভারি সম্পন্ন প্রকৃত অর্ডার থেকে, প্রাপ্ত রিটার্ন বাদ দিয়ে। নমুনা অর্ডার ধরা হয় না।</p>}{store.error || (tab.id === "bestsellers" && resource.error) ? <div className="empty-state" role="status"><p>বইয়ের তথ্য লোড হয়নি।</p><button className="button" onClick={() => { void store.refresh(); resource.retry(); }}>আবার চেষ্টা করুন</button></div> : store.loading || (tab.id === "bestsellers" && resource.loading) ? <p role="status">বই লোড হচ্ছে…</p> : books.length ? <div className="book-grid">{books.slice(0, 5).map((book) => <BookCard key={book.id} product={book} />)}</div> : <div className="empty-state"><BookOpen /><h3>{tab.id === "bestsellers" ? "পাঠকের পছন্দের তালিকা তৈরি হচ্ছে" : "এই সংগ্রহে এখন কোনো বই পাওয়া যায়নি"}</h3><p>{tab.id === "bestsellers" ? "প্রকৃত বিক্রির তথ্য জমলে এখানে বই দেখাবে।" : "অন্য বিভাগ বা ট্যাব বেছে দেখুন।"}</p><Link href="/books" className="text-link">সব বই দেখুন</Link></div>}</div>
  </section>;
}
function Suggestions() {
  const { products, recentlyViewed, loading, ready } = useStore();
  const { books, category } = suggestedBooks(products, recentlyViewed);
  return <section className={`container ${styles.suggestions}`} id="suggested-books"><div className="section-heading"><div><span className="eyebrow">পাঠের পথ আরও এগিয়ে যাক</span><h2>{category ? "আপনার দেখা বিষয়ে আরও বই" : "নির্বাচিত আরও কিছু বই"}</h2></div><Link className="text-link" href={category ? `/books?category=${encodeURIComponent(category)}` : "/books?featured=true"}>সব দেখুন <ArrowRight size={16} /></Link></div><p className={styles.note}>{category ? `আপনি সম্প্রতি ${categoryName(category)} বিষয়ের বই দেখেছেন, তাই একই বিষয়ের আরও কিছু প্রাপ্য বই দেখাচ্ছি।` : "এখন আপনার দেখা বিষয়ের প্রস্তাব নেই। দোকানের নির্বাচিত প্রাপ্য বইগুলো দেখুন।"} দেখা বইয়ের ইতিহাস শুধু এই ব্রাউজারে থাকে।</p>{loading || !ready ? <p role="status">বই লোড হচ্ছে…</p> : books.length ? <div className="book-grid">{books.map((book) => <BookCard key={book.id} product={book} />)}</div> : <p>নতুন প্রাপ্য বই যুক্ত হলে এখানে দেখাবে।</p>}</section>;
}
function Landing({ initialSettings }: { initialSettings?: HomeSettings }) {
  const { data } = useHomeData();
  const settings = data?.settings || initialSettings || defaultHomeSettings();
  const { hero } = settings;
  const finderEnabled = settings.sections.some((section) => section.id === "finder" && section.enabled);
  const sections: Record<HomeSectionId, ReactNode> = {
    books: <Suspense><BookTabs /></Suspense>, guide: <section className="container shopping-guide"><div><BookOpen size={24} /><strong>বইটি আগে একটু পড়ুন</strong><p>অনুমোদিত প্রিভিউ থাকলে ভেতরের পাতা দেখে বেছে নিন।</p></div><div><ArrowRight size={24} /><strong>সহজে অর্ডার করুন</strong><p>অ্যাকাউন্ট ছাড়াও ডেলিভারির তথ্য দিয়ে অর্ডার করা যায়।</p></div><div><Sparkles size={24} /><strong>নিজের সংগ্রহ গড়ুন</strong><p>পছন্দের বইগুলো ইচ্ছের তালিকায় রেখে পরে খুঁজে নিন।</p></div></section>,
    finder: <HomeBookFinder />, budget: <HomeBudget />, weekly: <HomeWeeklyBook />, collections: <Collections home />,
    children: <section className="reading-banner container"><div className="reading-mark"><Sparkles size={27} /></div><div><span className="eyebrow">ছোটদের জন্য, ভালোবাসায় বাছাই করা</span><h2>ছোট্ট পাঠকের বড় হওয়ার সঙ্গী</h2><p>সহজ ভাষা আর সুন্দর গল্পে শুরু হোক বইয়ের সঙ্গে বন্ধুত্ব।</p></div><Link href="/books?category=children" className="button button-outline">শিশুদের বই দেখুন <ArrowUpRight size={18} /></Link><div className="banner-pattern" aria-hidden="true">✧</div></section>,
    gifts: <HomeGiftSets />, reviews: <HomeReaderReviews />, blog: <HomeBlogArticles />, recent: <HomeRecentBooks />, suggestions: <Suggestions />, faq: <HomeFaq />,
  };
  return <>{orderedHomeSections(settings).filter(({ enabled }) => enabled).map(({ id }) => (
    id === "hero" ? <section key={id} className="hero" data-home-section={id}>
      <Image className="hero-photo" src={hero.imageId ? `/api/home/media/${hero.imageId}` : "/images/bookshop-hero.png"} unoptimized={!!hero.imageId} alt={hero.imageAlt} fill priority sizes="100vw" quality={90} />
      <div className="hero-shade" />
      <div className="container hero-inner"><div className="hero-copy">
        <span className="hero-kicker"><i /> {hero.kicker}</span>
        <h1>{hero.title}<br /><em>{hero.emphasis}</em></h1>
        <p>{hero.description}</p>
        <div className={styles.heroActions}>
          <Link className="button hero-button" href="/books">বই দেখুন <ArrowRight size={21} /></Link>
          <Link className={styles.finderLink} href={finderEnabled ? "#book-finder" : "/books"}>আমার জন্য বই খুঁজুন <BookOpen size={19} /></Link>
        </div>
        <div className="hero-footnote"><BookOpen size={15} /><span>আপনার পাঠের যাত্রা শুরু হোক এখানেই</span></div>
      </div></div>
    </section> : <div key={id} className={styles.sectionWrapper} data-home-section={id}>{sections[id]}</div>
  ))}</>;
}
export function HomeLanding({ initialSettings }: { initialSettings?: HomeSettings }) {
  return <HomeDataProvider><Landing initialSettings={initialSettings} /></HomeDataProvider>;
}
