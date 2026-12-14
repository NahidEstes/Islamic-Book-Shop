"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, BadgeCheck, BookOpen, ChevronDown, Compass, Gift, History, Quote, ShoppingCart, Sparkles, Star, Wallet } from "lucide-react";
import { bn, categories, deliveryFee, money } from "@/lib/catalog";
import { availableQuantity, isPreorder, salePrice } from "@/lib/availability";
import { findHomeBooks, giftSet, weeklyBook, type ReaderKind } from "@/lib/home-discovery";
import { BookCard } from "./book-card";
import { BookCover } from "./book-cover";
import { BookPreview } from "./book-preview";
import { useStore } from "./store-provider";
import { useHomeData } from "./home-data";
import styles from "./home-discovery.module.css";

function Heading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return <div className={styles.heading}><div><span className={styles.eyebrow}>{eyebrow}</span><h2>{title}</h2></div>{children}</div>;
}
function Loading({ label }: { label: string }) { return <div className={styles.loading} role="status"><BookOpen size={23} aria-hidden="true" />{label}</div>; }
function HomeError() {
  const { error, retry } = useHomeData();
  return <div className={styles.empty} role="status"><p>{error}</p><button className="text-link" onClick={retry}>আবার চেষ্টা করুন <ArrowRight size={14} /></button></div>;
}

export function HomeBookFinder() {
  const { products, loading, error } = useStore();
  const [reader, setReader] = useState<ReaderKind>("all"), [category, setCategory] = useState("all"), [budget, setBudget] = useState("");
  const [applied, setApplied] = useState<{ reader: ReaderKind; category: string; budget: number | null } | null>(null), [limit, setLimit] = useState(4);
  const results = applied ? findHomeBooks(products, applied.reader, applied.category, applied.budget) : [];
  const subjects = categories.filter((item) => item.id !== "all" && (reader !== "children" || item.id === "children") && (reader !== "adults" || item.id !== "children"));
  function submit(event: FormEvent) { event.preventDefault(); setApplied({ reader, category, budget: budget ? Number(budget) : null }); setLimit(4); }
  return <section className={`container ${styles.section}`} id="book-finder" aria-labelledby="finder-heading">
    <div className={styles.finder}><div className={styles.finderIntro}><span className={styles.iconBadge}><Compass size={25} /></span><span className={styles.eyebrow}>আপনার পছন্দ, আপনার পাঠ</span><h2 id="finder-heading">কোন বই দিয়ে<br />শুরু করবেন?</h2><p>পাঠক, বিষয় আর বাজেট মিলিয়ে নিজের পরের বইটি খুঁজে নিন।</p></div>
      <form onSubmit={submit} className={styles.finderForm}><label><span>১. কার জন্য বই?</span><select value={reader} onChange={(event) => { setReader(event.target.value as ReaderKind); setCategory("all"); }}><option value="all">সব পাঠকের জন্য</option><option value="children">শিশুদের বই</option><option value="adults">বড়দের বই</option></select></label><label><span>২. কোন বিষয়ে পড়বেন?</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">সব বিষয়</option>{subjects.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label><label><span>৩. আপনার বাজেট</span><select value={budget} onChange={(event) => setBudget(event.target.value)}><option value="">যেকোনো বাজেট</option>{[200, 500, 1000].map((amount) => <option value={amount} key={amount}>{money(amount)}-এর মধ্যে</option>)}</select></label><button className="button" type="submit" disabled={loading || !!error}>বই খুঁজে দিন <ArrowRight size={17} /></button><small>বর্তমান দাম ও প্রাপ্যতা অনুযায়ী ফল দেখানো হবে।</small></form>
    </div>{applied && <div className={styles.finderResults}><div className={styles.heading}><h3>আপনার পছন্দে যেসব বই</h3><span role="status">{bn(results.length)}টি বই পাওয়া গেছে</span></div>{results.length ? <><div className={`book-grid ${styles.productGrid}`}>{results.slice(0, limit).map((book) => <BookCard product={book} key={book.id} />)}</div>{results.length > limit && <button className={`button button-outline ${styles.more}`} onClick={() => setLimit((value) => value + 4)}>আরও মিল থাকা বই দেখুন <ArrowRight size={16} /></button>}</> : <div className={styles.empty}><p>এই পছন্দে এখন কোনো প্রাপ্য বই পাওয়া যায়নি। বিষয় বা বাজেট বদলে আবার খুঁজুন।</p><Link href="/books">সব বই দেখুন <ArrowRight size={14} /></Link></div>}</div>}
  </section>;
}

export function HomeBudget() {
  const { products, loading } = useStore();
  return <section className={`container ${styles.section}`} id="budget-books"><Heading eyebrow="ছোট বাজেটেও ভালো পাঠ" title="বাজেট অনুযায়ী বই" /><div className={styles.budgetGrid}>{[{ max: 200, note: "ছোট্ট বাজেটে একটি ভালো বই" }, { max: 500, note: "পছন্দের বিষয়ে একটু গভীরে" }, { max: 1000, note: "নিজের পাঠাগার একটু বড় হোক" }].map(({ max, note }) => <Link href={`/books?max=${max}&availability=available`} key={max} className={styles.budgetCard}><Wallet size={24} strokeWidth={1.5} /><div><span>{money(max)}-এর মধ্যে</span><p>{note}</p><small>{loading ? "বর্তমান বইগুলো দেখুন" : `${bn(products.filter((book) => !isPreorder(book) && availableQuantity(book) > 0 && salePrice(book) <= max).length)}টি প্রাপ্য বই`}</small></div><ArrowRight size={18} /></Link>)}</div></section>;
}

export function HomeWeeklyBook() {
  const { products, loading, error, addToCart } = useStore(); const { data } = useHomeData(); const book = products.find((book) => book.id === data?.settings?.weeklyBookId) || weeklyBook(products);
  return <section className={`container ${styles.section}`} id="weekly-book"><Heading eyebrow="এই সপ্তাহে বইয়ের সঙ্গে সময় কাটুক" title="সপ্তাহের নির্বাচিত বই"><Link className="text-link" href="/books?featured=true">নির্বাচিত বই <ArrowRight size={15} /></Link></Heading>{loading ? <Loading label="এই সপ্তাহের বই লোড হচ্ছে…" /> : error ? <div className={styles.empty}>{error}</div> : book ? <article className={styles.weekly}><Link href={`/books/${book.slug}`} className={styles.weeklyCover} aria-label={`${book.title} বিস্তারিত দেখুন`}><BookCover product={book} /></Link><div className={styles.weeklyCopy}><span className={styles.weeklyBadge}><Sparkles size={14} /> {book.featured ? "নির্বাচিত সংগ্রহ থেকে" : "পাঠের প্রস্তাব"}</span><h3><Link href={`/books/${book.slug}`}>{book.title}</Link></h3><p className={styles.author}>{book.author} · {book.publisher}</p><p>{book.description.length > 260 ? `${book.description.slice(0, 260)}…` : book.description}</p><div className={styles.weeklyPrice}><strong>{money(salePrice(book))}</strong>{book.originalPrice > salePrice(book) && <del>{money(book.originalPrice)}</del>}<span>{isPreorder(book) ? "প্রি-অর্ডার" : availableQuantity(book) ? "স্টকে আছে" : "স্টক শেষ"}</span></div>{book.sample !== false && <small className={styles.sample}>নমুনা সংগ্রহ · প্রকৃত সংগ্রহ যুক্ত হলে তার তথ্য দেখাবে</small>}<div className={styles.actions}><button className="button" disabled={!availableQuantity(book)} onClick={() => addToCart(book.id)}><ShoppingCart size={16} />{isPreorder(book) ? "প্রি-অর্ডার করুন" : "কার্টে যোগ করুন"}</button><Link className="button button-outline" href={`/books/${book.slug}`}>বই সম্পর্কে জানুন <ArrowRight size={16} /></Link></div><BookPreview productId={book.id} title={book.title} available={!!book.previewPermission && !!book.previewAssetIds?.length} /></div></article> : <div className={styles.empty}>প্রাপ্য বই যুক্ত হলে সপ্তাহের নির্বাচন এখানে দেখা যাবে।</div>}</section>;
}

export function HomeBestsellers() {
  const resource = useHomeData(); const { products, loading: catalogLoading } = useStore();
  const books = resource.data?.bestsellers.flatMap((item) => { const book = products.find((book) => book.id === item.productId && book.sample === false); return book ? [{ book, quantity: item.quantity }] : []; }) || [];
  return <section className={`container ${styles.section}`} id="bestsellers"><Heading eyebrow="পাঠকের কেনাকাটার তথ্য থেকে" title="বেশি বিক্রি হওয়া বই" /><p className={styles.sectionNote}>সব সময়ের ডেলিভারি সম্পন্ন প্রকৃত অর্ডার থেকে; প্রাপ্ত রিটার্নের কপি বাদ দিয়ে।</p>{resource.loading || catalogLoading ? <Loading label="বিক্রির তথ্য লোড হচ্ছে…" /> : resource.error ? <HomeError /> : books.length ? <div className={`book-grid ${styles.productGrid}`}>{books.slice(0, 4).map(({ book, quantity }, index) => <div className={styles.rankedBook} key={book.id}><span className={styles.rank}>#{bn(index + 1)} · {bn(quantity)} কপি</span><BookCard product={book} /></div>)}</div> : <div className={styles.empty}><BookOpen size={25} /><div><h3>পাঠকের পছন্দের তালিকা তৈরি হচ্ছে</h3><p>প্রকৃত বিক্রির তথ্য জমলে এখানে বেশি বিক্রি হওয়া বই দেখাবে। নমুনা অর্ডার এই হিসাবে ধরা হয় না।</p></div><Link href="/books">বইয়ের সংগ্রহ দেখুন <ArrowRight size={15} /></Link></div>}</section>;
}

export function HomeGiftSets() {
  const resource = useHomeData(); const { products, loading: catalogLoading, cart, addItems, notify } = useStore();
  return <section className={`container ${styles.section}`} id="gift-sets"><Heading eyebrow="প্রিয়জনকে উপহার দিন পড়ার আনন্দ" title="উপহার দেওয়ার বইয়ের সেট"><Gift size={25} className={styles.headingIcon} /></Heading><p className={styles.sectionNote}>নির্বাচিত সংগ্রহের আলাদা বইগুলো একসঙ্গে কার্টে রাখুন। মোট দাম প্রতিটি বইয়ের বর্তমান মূল্যের যোগফল।</p>{resource.loading || catalogLoading ? <Loading label="বইয়ের সেট লোড হচ্ছে…" /> : resource.error ? <HomeError /> : resource.data?.giftCollections.length ? <div className={styles.giftGrid}>{resource.data.giftCollections.map((collection) => {
    const set = giftSet(collection.productIds, products);
    const hasCapacity = set.books.every((book) => (cart.find((item) => item.productId === book.id)?.quantity || 0) + 1 <= Math.min(availableQuantity(book), 20)) && new Set([...cart.map((item) => item.productId), ...set.books.map((book) => book.id)]).size <= 50;
    return <article className={styles.giftCard} key={collection.id}><div className={styles.giftArt}>{set.books.slice(0, 3).map((book) => <Link key={book.id} href={`/books/${book.slug}`} aria-label={`${book.title} বিস্তারিত দেখুন`}><BookCover product={book} small /></Link>)}<Gift size={21} className={styles.giftMark} aria-hidden="true" /></div><div className={styles.giftCopy}><span className={styles.eyebrow}>{bn(set.books.length)}টি বইয়ের বাছাই করা সেট</span><h3>{collection.title}</h3><p>{collection.description}</p><ul>{set.books.map((book) => <li key={book.id}><Link href={`/books/${book.slug}`}>{book.title}</Link></li>)}</ul><div className={styles.giftTotal}><span>{set.books.length === collection.productIds.length ? "বর্তমান মোট" : "পাওয়া যাচ্ছে এমন বইয়ের মোট"}</span><strong>{money(set.total)}</strong></div>{set.books.some((book) => book.sample !== false) && <small className={styles.sample}>নমুনা বইয়ের সংগ্রহ</small>}<button className="button full-width" disabled={!set.complete || !hasCapacity} onClick={() => { if (!set.complete || !hasCapacity) { notify("সেটের সব বই যোগ করার মতো স্টক বা কার্টের জায়গা নেই"); return; } addItems(set.books.map((book) => ({ productId: book.id, quantity: 1 }))); }}><ShoppingCart size={15} />পুরো সেট কার্টে যোগ করুন</button>{(!set.complete || !hasCapacity) && <small className={styles.setUnavailable}>{set.complete ? "কার্টের বর্তমান পরিমাণে পুরো সেট যোগ করা যাচ্ছে না।" : "পুরো সেট যোগ করতে সব বই সাধারণ স্টকে থাকতে হবে।"}</small>}<Link href={`/collections/${collection.slug}`} className={styles.collectionLink}>সংগ্রহটি দেখুন <ArrowRight size={14} /></Link></div></article>;
  })}</div> : <div className={styles.empty}><Gift size={25} /><p>দুই বা তার বেশি বইয়ের সংগ্রহ প্রকাশ হলে উপহারের সেট এখানে দেখা যাবে।</p><Link href="/collections">সব সংগ্রহ দেখুন <ArrowRight size={14} /></Link></div>}</section>;
}

export function HomeReaderReviews() {
  const resource = useHomeData(); const { products } = useStore();
  return <section className={`container ${styles.section}`} id="reader-reviews"><Heading eyebrow="যারা বই কিনেছেন, তাঁদের কথা" title="পাঠকের অভিজ্ঞতা" />{resource.loading ? <Loading label="পাঠকের মতামত লোড হচ্ছে…" /> : resource.error ? <HomeError /> : resource.data?.reviews.length ? <div className={styles.reviewGrid}>{resource.data.reviews.map((review) => {
    const book = products.find((book) => book.id === review.productId); if (!book) return null;
    return <article className={styles.reviewCard} key={review.id}><Quote size={25} className={styles.quoteIcon} aria-hidden="true" /><div className={styles.stars} aria-label={`৫-এর মধ্যে ${bn(review.rating)} রেটিং`}>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={14} fill={index < review.rating ? "currentColor" : "none"} aria-hidden="true" />)}</div><blockquote>{review.text}</blockquote><div className={styles.reviewAuthor}><strong>{review.displayName}</strong><span><BadgeCheck size={13} />যাচাইকৃত ক্রেতা</span></div><Link href={`/books/${book.slug}`}>{book.title} <ArrowRight size={13} /></Link></article>;
  })}</div> : <div className={styles.empty}><Quote size={25} /><div><h3>প্রথম পাঠকের অভিজ্ঞতার অপেক্ষায়</h3><p>যাচাইকৃত ক্রেতার অনুমোদিত রিভিউ এখানে দেখা যাবে। বই কেনার পর অ্যাকাউন্ট থেকে মতামত দিতে পারবেন।</p></div><Link href="/account">পাঠকের অ্যাকাউন্ট <ArrowRight size={14} /></Link></div>}</section>;
}

export function HomeRecentBooks() {
  const { products, recentlyViewed, clearRecentlyViewed, loading, ready } = useStore();
  const books = recentlyViewed.flatMap((id) => { const book = products.find((book) => book.id === id); return book ? [book] : []; }).slice(0, 4);
  return <section className={`container ${styles.section}`} id="recently-viewed"><Heading eyebrow="যেখানে রেখে গিয়েছিলেন" title="সম্প্রতি দেখা বই">{recentlyViewed.length > 0 && <button className="text-link" onClick={clearRecentlyViewed}>ইতিহাস মুছুন</button>}</Heading><p className={styles.sectionNote}>এই ব্রাউজারে আপনার দেখা বইগুলো। ব্রাউজারের ডেটা মুছলে এই তালিকাও মুছে যাবে।</p>{loading || !ready ? <Loading label="সম্প্রতি দেখা বই লোড হচ্ছে…" /> : books.length ? <div className={`book-grid ${styles.productGrid}`}>{books.map((book) => <BookCard product={book} key={book.id} />)}</div> : <div className={styles.empty}><History size={25} /><p>বইয়ের বিস্তারিত পেজ দেখলে এখানে সহজে ফিরে পাবেন।</p><Link href="/books">বই খুঁজে দেখুন <ArrowRight size={14} /></Link></div>}</section>;
}

export function HomeBlogArticles() {
  const resource = useHomeData();
  return <section className={`container ${styles.section}`} id="home-blog"><Heading eyebrow="বইয়ের পাতার বাইরে" title="ব্লগ থেকে পড়ুন"><Link className="text-link" href="/blog">সব লেখা <ArrowRight size={16} /></Link></Heading>{resource.loading ? <Loading label="ব্লগের লেখা লোড হচ্ছে…" /> : resource.error ? <HomeError /> : resource.data?.articles.length ? <div className={styles.articleGrid}>{resource.data.articles.map((post) => <article className={styles.articleCard} key={post.id}><Link href={`/blog/${post.slug}`} className={styles.articleImage} aria-label={`${post.title} পড়ুন`}><img src={post.cover?.url || "/images/bookshop-hero.png"} alt={post.cover?.alt || ""} loading="lazy" /></Link><div className={styles.articleCopy}><span className={styles.eyebrow}>{post.category.name}{post.sample ? " · নমুনা লেখা" : ""}</span><h3><Link href={`/blog/${post.slug}`}>{post.title}</Link></h3><p>{post.excerpt.length > 125 ? `${post.excerpt.slice(0, 125)}…` : post.excerpt}</p><small>{post.publishedAt && new Date(post.publishedAt).toLocaleDateString("bn-BD", { timeZone: "UTC", day: "numeric", month: "short" })} · {bn(post.readingMinutes)} মিনিটের পাঠ</small><Link href={`/blog/${post.slug}`} className={styles.articleLink}>লেখাটি পড়ুন <ArrowRight size={14} /></Link></div></article>)}</div> : <div className={styles.empty}><BookOpen size={25} /><p>{resource.data?.blogAvailable ? "লেখা প্রকাশ হলে এখানে পড়তে পারবেন।" : "ব্লগের তথ্য এখন পাওয়া যাচ্ছে না।"}</p><Link href="/blog">ব্লগ দেখুন <ArrowRight size={14} /></Link></div>}</section>;
}

export function HomeFaq() {
  const { demo, readOnly } = useStore();
  const questions: { title: string; body: ReactNode }[] = [
    { title: "কীভাবে বই অর্ডার করব?", body: <>পছন্দের বই কার্টে রাখুন, চেকআউটে ঠিকানা ও মোবাইল নম্বর দিন এবং অর্ডার নিশ্চিত করুন। {readOnly ? "এই প্রদর্শনীতে অর্ডার সংরক্ষণ বন্ধ আছে।" : demo ? "বর্তমানে ডেমো মোড চালু; নমুনা অর্ডারে বাস্তবে বই পাঠানো বা অর্থ নেওয়া হয় না।" : "অর্ডার নিশ্চিত হলে পাওয়া নম্বরটি সংরক্ষণ করুন।"}</> },
    { title: "অ্যাকাউন্ট ছাড়াও কেনা যাবে?", body: <>সাধারণ চেকআউটে অতিথি হিসেবে তথ্য দেওয়া যায়। অ্যাকাউন্ট থাকলে অর্ডার ও ঠিকানা পরে সহজে খুঁজে পাবেন। <Link href="/account">পাঠকের অ্যাকাউন্ট দেখুন।</Link></> },
    { title: "ডেলিভারি চার্জ কত?", body: <>বর্তমান চার্জ ঢাকা শহরে {money(deliveryFee("dhaka"))}, ঢাকার বাইরে {money(deliveryFee("outside"))}। চেকআউটে ঠিকানা অনুযায়ী মোট খরচ দেখাবে। <Link href="/info/delivery">ডেলিভারি ও পেমেন্টের বিস্তারিত পড়ুন।</Link></> },
    { title: "ক্যাশ অন ডেলিভারি আছে?", body: <>ক্যাশ অন ডেলিভারির অর্ডার প্রবাহ যুক্ত আছে। অনলাইন পেমেন্ট গেটওয়ে এখনও সংযুক্ত হয়নি। {demo && "ডেমো অর্ডারে কোনো টাকা নেওয়া হয় না।"}</> },
    { title: "কেনার আগে বইয়ের নমুনা পড়তে পারব?", body: <>অনুমোদিত প্রিভিউ থাকা বইয়ের বিস্তারিত পেজে নমুনা পড়ার বোতাম পাবেন। সব বইয়ে প্রিভিউ নাও থাকতে পারে।</> },
    { title: "বই ফেরত দেওয়ার নিয়ম কী?", body: <>স্টোরের চূড়ান্ত রিটার্ন নীতি এখনও প্রস্তুত করা হচ্ছে। অর্ডারের আগে <Link href="/info/returns">রিটার্ন নীতির বর্তমান অবস্থা</Link> ও যোগাযোগের তথ্য দেখে নিন।</> },
    { title: "উপহারের সেটে কি আলাদা ছাড় আছে?", body: <>এখানকার সেট হলো নির্বাচিত সংগ্রহের আলাদা বই। মোট দাম বইগুলোর বর্তমান মূল্যের যোগফল; অতিরিক্ত সেট-ছাড় যোগ করা হয় না।</> },
  ];
  return <section className={`container ${styles.section} ${styles.faqSection}`} id="home-faq"><div className={styles.faqIntro}><span className={styles.eyebrow}>কেনাকাটার আগে জেনে নিন</span><h2>আপনার প্রশ্ন,<br />সহজ উত্তর</h2><p>অর্ডার, ডেলিভারি ও বই বেছে নেওয়া নিয়ে কিছু প্রয়োজনীয় কথা।</p><Link href="/info/contact" className="text-link">যোগাযোগ করুন <ArrowRight size={15} /></Link></div><div className={styles.faqList}>{questions.map((question) => <details key={question.title}><summary>{question.title}<ChevronDown size={16} aria-hidden="true" /></summary><p>{question.body}</p></details>)}</div></section>;
}
