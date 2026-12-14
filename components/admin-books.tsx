"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookOpen, ExternalLink, FileCheck2, History, PackagePlus, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { availableQuantity, isLowStock, isOutOfStock, isPreorder, salePrice } from "@/lib/availability";
import { editBookHref, newBookHref, newPurchaseHref } from "@/lib/admin-routes";
import { bookFiltersHref, bookPreviewStatus, defaultBookFilters, filterAdminBooks, readBookFilters, type BookFilters } from "@/lib/admin-book-filters";
import { categories } from "@/lib/catalog";
import type { StockHistoryEntry } from "@/lib/commerce-types";
import type { Product } from "@/lib/types";
import { AdminResourceState, useAdmin, useAdminResource } from "./admin-context";
import { useAdminPreferences } from "./admin-preferences";
import { BookCover } from "./book-cover";
import { useStore } from "./store-provider";
import styles from "./admin-books.module.css";

const stockLabels = { all: "সব স্টক", available: "স্টকে আছে", preorder: "প্রি-অর্ডার", "low-stock": "কম স্টক", "out-of-stock": "স্টক শেষ" };
const previewLabels = { all: "সব প্রিভিউ", published: "প্রিভিউ প্রকাশিত", "permission-pending": "অনুমতি বাকি", missing: "প্রিভিউ নেই" };
const sortLabels = { default: "ডিফল্ট ক্রম", title: "বইয়ের নাম", "stock-asc": "স্টক কম থেকে বেশি", "price-asc": "দাম কম থেকে বেশি", "price-desc": "দাম বেশি থেকে কম" };

function StockManager({ product, onSaved, onClose }: { product: Product; onSaved: (product: Product) => void; onClose: () => void }) {
  const { t, bn, dateTime } = useAdminPreferences();
  const { request, permissions } = useAdmin();
  const { refresh } = useStore();
  const history = useAdminResource<{ entries: StockHistoryEntry[] }>(`/products/${encodeURIComponent(product.id)}/stock-history`);
  const dialog = useRef<HTMLDialogElement>(null);
  const requestRef = useRef<{ quantity: number; id: string } | null>(null);
  const [quantity, setQuantity] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function addStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const added = Number(quantity);
    if (!requestRef.current || requestRef.current.quantity !== added) requestRef.current = { quantity: added, id: crypto.randomUUID() };
    setBusy(true);
    setMessage(null);
    try {
      const response = await request<{ product: Product }>(`/products/${encodeURIComponent(product.id)}/stock`, {
        method: "POST", body: JSON.stringify({ quantity: added, requestId: requestRef.current.id }),
      });
      onSaved(response.product);
      setQuantity("");
      requestRef.current = null;
      setMessage({ text: "নতুন কপি স্টকে যোগ হয়েছে।" });
      void history.reload().catch(() => {});
      void refresh();
    } catch (failure) {
      setMessage({ text: (failure as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className={styles.drawer} aria-labelledby="stock-manager-title" onClose={onClose}>
    <header className={styles.drawerHeader}>
      <div><p>{t("স্টক ও ইতিহাস")}</p><h2 id="stock-manager-title">{product.title}</h2></div>
      <button type="button" className={styles.close} aria-label={t("বন্ধ করুন")} onClick={() => dialog.current?.close()}><X size={22} aria-hidden="true" /></button>
    </header>
    <div className={styles.drawerBody}>
      {permissions.includes("inventory") && <Link className="button button-outline" href={`${newPurchaseHref}?book=${encodeURIComponent(product.id)}`}>{t("ক্রয় থেকে স্টক যোগ করুন")}</Link>}
      <div className={styles.stockSummary}>
        <p>{t("বর্তমান স্টক")}<strong>{bn(product.stock)} {t("কপি")}</strong></p>
        <p>{t("সতর্কসীমা")}<strong>{bn(product.lowStockThreshold ?? 5)} {t("কপি")}</strong></p>
      </div>
      <form className={styles.stockForm} onSubmit={addStock}>
        <label>{t("নতুন এসেছে (কপি)")}<input type="number" required min={1} max={100000} step={1} value={quantity}
          disabled={busy} onChange={(event) => { setQuantity(event.target.value); setMessage(null); }} /></label>
        {quantity && Number(quantity) > 0 && <p className={styles.muted}>{t("যোগ করার পর স্টক")} · {bn(product.stock + Number(quantity))}</p>}
        {isPreorder(product) && <p className={styles.muted}>{t("এটি সাধারণ স্টকে যোগ হবে। প্রি-অর্ডারের কোটা আলাদা।")}</p>}
        {message && <p className={message.error ? "form-error" : styles.success} role={message.error ? "alert" : "status"}>{t(message.text)}</p>}
        <button type="submit" className="button" disabled={busy}><PackagePlus size={18} aria-hidden="true" />{t(busy ? "অপেক্ষা করুন…" : "স্টকে যোগ করুন")}</button>
      </form>
      <section className={styles.history}>
        <h3><History size={18} aria-hidden="true" />{t("স্টক পরিবর্তনের ইতিহাস")}</h3>
        <p className={styles.muted}>{t("নতুন কপি, অর্ডার, রিটার্ন ও স্টক সংশোধনের রেকর্ড।")}</p>
        <AdminResourceState error={history.error} loading={!history.data} />
        {history.data && (history.data.entries.length ? <ol>{history.data.entries.map((entry) => <li key={entry.id}>
          <div><strong>{entry.change.added ? `+${bn(entry.change.added)} ${t("কপি")}` : t("স্টক সংশোধন")}</strong>
            <span>{bn(entry.change.before)} → {bn(entry.change.after)}</span></div>
          <p>{entry.actorName === "bootstrap-owner" ? t("মালিকের কী") : entry.actorName}</p>
          <time dateTime={entry.at}>{dateTime(entry.at)}</time>
        </li>)}</ol> : <p className={styles.empty}>{t("এখনও স্টক পরিবর্তনের রেকর্ড নেই।")}</p>)}
      </section>
    </div>
  </dialog>;
}

function CatalogRow({ book, openStock }: { book: Product; openStock: () => void }) {
  const { t, bn, money } = useAdminPreferences();
  const preview = bookPreviewStatus(book);
  const level = isPreorder(book) ? "preorder" : isOutOfStock(book) ? "out-of-stock" : isLowStock(book) ? "low-stock" : "available";
  return <tr role="row">
    <th role="rowheader" scope="row" className={styles.bookCell}><div className={styles.bookInfo}>
      <div className={styles.cover} aria-hidden="true"><BookCover product={book} small /></div>
      <div><Link href={editBookHref(book.id)} prefetch={false}>{book.title}</Link><small>{book.author}</small>
        {book.isbn && <small>ISBN · {book.isbn}</small>}{book.sample !== false && <small>{t("নমুনা")}</small>}</div>
    </div></th>
    <td role="cell" className={styles.publisher}>{book.publisher}</td>
    <td role="cell" className={styles.price}><span className={styles.mobileLabel}>{t("বিক্রয়মূল্য")} · </span>{money(salePrice(book))}</td>
    <td role="cell" className={styles.quantity}>
      <span className={styles.stockBadge} data-level={level}>{t(stockLabels[level])} · {bn(availableQuantity(book))} {t("কপি")}</span>
      <small>{isPreorder(book) ? `${t("সাধারণ স্টক")} · ${bn(book.stock)}` : `${t("সতর্কসীমা")} · ${bn(book.lowStockThreshold ?? 5)}`}</small>
    </td>
    <td role="cell" className={styles.preview}><span className={styles.previewBadge} data-status={preview}><FileCheck2 size={14} aria-hidden="true" />{t(previewLabels[preview])}</span></td>
    <td role="cell" className={styles.rowActions}>
      <Link href={editBookHref(book.id)} className="button button-outline" prefetch={false}>{t("সম্পাদনা")}</Link>
      <details className={styles.actionMenu} name="book-actions"><summary>{t("আরও কাজ")}</summary><div className={styles.actionOptions}>
        <button type="button" aria-haspopup="dialog" onClick={openStock}><PackagePlus size={15} aria-hidden="true" />{t("স্টক ও ইতিহাস")}</button>
        <Link href={`/books/${encodeURIComponent(book.slug)}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden="true" />{t("দোকানে বই দেখুন")}<span className="sr-only">{t("নতুন ট্যাবে খুলবে")}</span></Link>
      </div></details>
    </td>
  </tr>;
}

export function AdminCatalog() {
  const { t, bn, language } = useAdminPreferences();
  const { demoCatalog } = useStore();
  const params = useSearchParams();
  const filters = readBookFilters(new URLSearchParams(params.toString()));
  const { data, error, setData } = useAdminResource<{ products: Product[] }>("/catalog");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const selected = data?.products.find((book) => book.id === selectedId);
  const books = filterAdminBooks(data?.products ?? [], filters, language);
  const publishers = [...new Set(data?.products.map((book) => book.publisher) ?? [])].sort((a, b) => a.localeCompare(b, language));
  const stock = filters.tab !== "all" ? filters.tab : filters.stock;
  const filtered = Object.entries(filters).some(([key, value]) => value !== defaultBookFilters[key as keyof BookFilters]);

  function update(values: Partial<BookFilters>, replace = false) {
    const current = readBookFilters(new URLSearchParams(window.location.search));
    const href = bookFiltersHref({ ...current, ...values });
    if (href === window.location.pathname + window.location.search) return;
    if (replace) window.history.replaceState(null, "", href);
    else window.history.pushState(null, "", href);
  }

  const summaries = data ? [
    { label: "মোট বই", count: data.products.length, active: filters.tab === "all" && filters.stock === "all" && filters.preview === "all", values: { tab: "all", stock: "all", preview: "all" } },
    { label: "কম স্টক", count: data.products.filter(isLowStock).length, active: stock === "low-stock" && filters.preview === "all", values: { tab: "low-stock", stock: "all", preview: "all" } },
    { label: "স্টক শেষ", count: data.products.filter(isOutOfStock).length, active: stock === "out-of-stock" && filters.preview === "all", values: { tab: "out-of-stock", stock: "all", preview: "all" } },
    { label: "প্রিভিউ নেই", count: data.products.filter((book) => bookPreviewStatus(book) === "missing").length, active: filters.preview === "missing" && stock === "all", values: { tab: "all", stock: "all", preview: "missing" } },
  ] as const : [];

  return <div className={styles.workspace}>
    <header className="signature-heading"><h1>{t("বই ও প্রিভিউ")}</h1><div className={styles.headerActions}>
      {!demoCatalog && <Link className="button button-outline" href="/admin/books/import">{t("CSV import / export")}</Link>}
      <Link className="button" href={newBookHref}><Plus size={18} aria-hidden="true" />{t("বই যোগ করুন")}</Link>
    </div></header>
    <p className={styles.intro}>{t("বই খুঁজুন, স্টক ও প্রিভিউ যাচাই করুন এবং দ্রুত সম্পাদনা করুন।")}</p>
    <AdminResourceState error={error} loading={!data} />
    {data && <>
      <div className={styles.summaries} role="group" aria-label={t("বইয়ের সারাংশ")}>
        {summaries.map(({ label, count, active, values }) => <button type="button" key={label} aria-pressed={active} onClick={() => update({ ...defaultBookFilters, ...values })}>
          <span>{t(label)}</span><strong>{bn(count)}</strong><small>{t("তালিকা দেখুন")} →</small>
        </button>)}
      </div>
      <div className={`panel ${styles.filterPanel}`}>
        <div className={styles.filters}>
          <label className={styles.search}><span className="sr-only">{t("বই খুঁজুন")}</span><Search size={18} aria-hidden="true" />
            <input ref={search} type="search" value={filters.q} maxLength={200} placeholder={t("নাম, লেখক বা ISBN দিয়ে খুঁজুন")} onChange={(event) => update({ q: event.target.value }, true)} /></label>
          <label>{t("বিভাগ")}<select value={filters.category} onChange={(event) => update({ category: event.target.value })}>
            {categories.map((item) => <option key={item.id} value={item.id}>{t(item.label)}</option>)}</select></label>
          <label>{t("প্রকাশনী")}<select value={filters.publisher} onChange={(event) => update({ publisher: event.target.value })}>
            <option value="">{t("সব প্রকাশনী")}</option>{publishers.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
          <label>{t("স্টকের অবস্থা")}<select value={stock} onChange={(event) => update({ tab: "all", stock: event.target.value as BookFilters["stock"] })}>
            {Object.entries(stockLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
          <label>{t("প্রিভিউয়ের অবস্থা")}<select value={filters.preview} onChange={(event) => update({ preview: event.target.value as BookFilters["preview"] })}>
            {Object.entries(previewLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
          <label>{t("সাজান")}<select value={filters.sort} onChange={(event) => update({ sort: event.target.value as BookFilters["sort"] })}>
            {Object.entries(sortLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
        </div>
        <div className={styles.listMeta}><p role="status" aria-live="polite">{t("ফলাফল")} · {bn(books.length)} / {bn(data.products.length)}</p>
          {filtered && <button type="button" className="text-link" onClick={() => update(defaultBookFilters)}><X size={14} aria-hidden="true" />{t("ফিল্টার মুছুন")}</button>}
        </div>
        {stock === "low-stock" && <p className={styles.muted}>{t("সতর্কসীমার সমান বা কম। স্টক শূন্য বইও অন্তর্ভুক্ত।")}</p>}
      </div>
      {books.length ? <div className={`panel ${styles.tablePanel}`}>
        <table className={styles.table} role="table" aria-label={t("বইয়ের স্টক তালিকা")}>
          <thead role="rowgroup"><tr role="row">{["বই", "প্রকাশনী", "বিক্রয়মূল্য", "স্টকের অবস্থা", "প্রিভিউ", "পরিচালনা"].map((label) => <th key={label} role="columnheader" scope="col">{t(label)}</th>)}</tr></thead>
          <tbody role="rowgroup">{books.map((book) => <CatalogRow key={book.id} book={book} openStock={() => setSelectedId(book.id)} />)}</tbody>
        </table>
      </div> : <div className={`panel ${styles.emptyState}`}><BookOpen size={30} aria-hidden="true" /><p>{t("এই ট্যাব বা ফিল্টারে কোনো বই নেই।")}</p>
        {filtered && <button type="button" className="button button-outline" onClick={() => update(defaultBookFilters)}>{t("ফিল্টার মুছুন")}</button>}
      </div>}
    </>}
    {selected && <StockManager key={selected.id} product={selected} onClose={() => {
      setSelectedId(null);
      // Let the dialog finish restoring focus before choosing a surviving target.
      requestAnimationFrame(() => search.current?.focus());
    }}
      onSaved={(product) => setData((current) => current && { ...current, products: current.products.map((book) => book.id === product.id ? product : book) })} />}
  </div>;
}
