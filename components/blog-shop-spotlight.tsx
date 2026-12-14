"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, ShoppingBag, ShoppingCart } from "lucide-react";
import type { Product } from "@/lib/types";
import { availableQuantity, isPreorder, salePrice } from "@/lib/availability";
import { money } from "@/lib/catalog";
import { BookCover } from "./book-cover";
import { useStore } from "./store-provider";

export function BlogShopSpotlight({ relatedBooks }: { relatedBooks: Product[] }) {
  const { products, loading, error, addToCart } = useStore();
  const catalog = loading || error ? relatedBooks : products;
  const relatedIds = new Set(relatedBooks.map((book) => book.id));
  const related = relatedBooks.flatMap((book) => {
    const current = catalog.find((item) => item.id === book.id);
    return current ? [current] : [];
  });
  const seen = new Set<string>();
  const books = [...related, ...catalog.filter((book) => book.featured), ...catalog].filter((book) => {
    if (seen.has(book.id) || availableQuantity(book) <= 0) return false;
    seen.add(book.id); return true;
  }).slice(0, 2);
  const allRelated = books.length > 0 && books.every((book) => relatedIds.has(book.id));

  return <section className="blog-shop-spotlight" aria-labelledby="blog-shop-title">
    <div className="blog-shop-eyebrow"><span><ShoppingBag size={14} aria-hidden="true" /> নূর বুকশপ</span><BookOpen size={23} strokeWidth={1.4} aria-hidden="true" /></div>
    <h2 id="blog-shop-title">পছন্দের বইটি সংগ্রহ করুন</h2>
    <p>{allRelated ? "এই লেখার সঙ্গে বেছে দেওয়া বই। বিস্তারিত দেখে আপনার সংগ্রহে রাখুন।" : "পড়া হোক প্রতিদিনের সঙ্গী। আমাদের সংগ্রহে খুঁজে নিন আপনার পরের বই।"}</p>
    <Link href="/books" className="blog-shop-cta">বইয়ের দোকানে ঘুরে দেখুন <ArrowRight size={16} aria-hidden="true" /></Link>
    {books.length > 0 ? <div className="blog-shop-books">{books.map((book) => <article className="blog-shop-book" key={book.id}>
      <Link className="blog-shop-cover" href={`/books/${book.slug}`} aria-label={`${book.title} বইয়ের বিস্তারিত দেখুন`}><BookCover product={book} small /></Link>
      <div className="blog-shop-book-info"><h3><Link href={`/books/${book.slug}`}>{book.title}</Link></h3><p>{book.author}</p>
        <div className="blog-shop-prices"><strong>{money(salePrice(book))}</strong>{book.originalPrice > salePrice(book) && <del>{money(book.originalPrice)}</del>}{isPreorder(book) && <span>প্রি-অর্ডার</span>}</div>
        {book.sample !== false && <small className="blog-shop-sample">নমুনা সংগ্রহ</small>}
        <div className="blog-shop-book-actions"><button type="button" disabled={loading || !!error} aria-label={`${book.title} ${isPreorder(book) ? "প্রি-অর্ডার করুন" : "কার্টে যোগ করুন"}`} onClick={() => addToCart(book.id)}><ShoppingCart size={12} aria-hidden="true" /> {isPreorder(book) ? "প্রি-অর্ডার" : "কার্টে যোগ"}</button><Link href={`/books/${book.slug}`} aria-label={`${book.title} বইটি দেখুন`}>বইটি দেখুন <ArrowRight size={12} aria-hidden="true" /></Link></div>
      </div>
    </article>)}</div> : loading ? <div className="blog-shop-loading" role="status"><span className="sr-only">বই লোড হচ্ছে…</span><div aria-hidden="true" /><div aria-hidden="true" /></div> : null}
    <div className="blog-shop-footer"><span>বিষয়ভিত্তিক বইয়ের সংগ্রহ</span><Link href="/info/delivery">ডেলিভারির তথ্য</Link></div>
  </section>;
}
