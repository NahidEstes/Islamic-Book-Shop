"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, Heart, Home, Minus, Plus, ShoppingCart, Trash2, X } from "lucide-react";
import { useStore } from "./store-provider";
import { BookCover } from "./book-cover";
import { BookPreview } from "./book-preview";
import { availableQuantity, availabilityLabel, salePrice } from "@/lib/availability";
import { bn, money } from "@/lib/catalog";
import type { Product } from "@/lib/types";
import styles from "./shop-tools.module.css";

type Tools = { quickView: (id: string) => void; compareIds: string[]; toggleCompare: (id: string) => void };
const Context = createContext<Tools | null>(null);
export function useShopTools() { const value = useContext(Context); if (!value) throw new Error("ShopToolsProvider required"); return value; }
export function ShopToolsProvider({ children }: { children: ReactNode }) {
  const store = useStore(), pathname = usePathname();
  const [quickId, setQuickId] = useState<string | null>(null), [compareIds, setCompareIds] = useState<string[]>([]), [comparing, setComparing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const previousPath = useRef(pathname);
  const activeCompare = compareIds.filter((id) => store.products.some((book) => book.id === id));
  const compared = activeCompare.flatMap((id) => store.products.find((book) => book.id === id) || []);
  const quick = store.products.find((book) => book.id === quickId);
  const admin = pathname === "/admin" || pathname.startsWith("/admin/");
  const mode = admin ? null : store.cartPanelOpen ? "cart" : comparing ? "compare" : quick ? "quick" : null;
  const close = useCallback(() => { store.closeCart(); setQuickId(null); setComparing(false); }, [store.closeCart]);
  useEffect(() => { if (pathname !== previousPath.current) { close(); previousPath.current = pathname; } }, [pathname, close]);
  useEffect(() => {
    if (!mode) return;
    const element = dialog.current, oldOverflow = document.body.style.overflow;
    element?.showModal(); document.body.style.overflow = "hidden";
    return () => { element?.close(); document.body.style.overflow = oldOverflow; };
  }, [mode]);
  function toggleCompare(id: string) {
    if (activeCompare.includes(id)) { setCompareIds(activeCompare.filter((item) => item !== id)); return; }
    if (activeCompare.length >= 3) { store.notify("একসঙ্গে সর্বোচ্চ ৩টি বই তুলনা করা যাবে। আগে একটি সরান।"); return; }
    setCompareIds([...activeCompare, id]);
  }
  const cartRows = store.cart.map((item) => ({ ...item, book: store.products.find((book) => book.id === item.productId) }));
  const cartInvalid = cartRows.some(({ book, quantity }) => !book || quantity > Math.min(availableQuantity(book), 20));
  const subtotal = cartRows.reduce((total, item) => total + (item.book ? Math.round(salePrice(item.book) * 100) * item.quantity : 0), 0) / 100;
  const title = mode === "cart" ? "আপনার কার্ট" : mode === "compare" ? "পাশাপাশি বই তুলনা" : "বইটি এক নজরে";
  return <Context.Provider value={{ quickView: setQuickId, compareIds: activeCompare, toggleCompare }}>{children}
    {!admin && activeCompare.length > 0 && <aside className={styles.compareBar} aria-label="তুলনার তালিকা"><span>{bn(activeCompare.length)}/৩টি বই</span><button className="button" disabled={activeCompare.length < 2} onClick={() => setComparing(true)}>তুলনা করুন</button><button className={styles.icon} aria-label="তুলনার তালিকা মুছুন" onClick={() => { setCompareIds([]); setComparing(false); }}><X size={18} /></button></aside>}
    <dialog ref={dialog} className={`${styles.dialog} ${mode === "cart" ? styles.drawer : ""}`} aria-labelledby="shop-tools-title" onCancel={close} onClick={(event) => { if (event.target === event.currentTarget) { const box = event.currentTarget.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close(); } }}>
      <div className={styles.dialogHeader}><h2 id="shop-tools-title">{title}</h2><button autoFocus className={styles.icon} aria-label="প্যানেল বন্ধ করুন" onClick={close}><X /></button></div>
      {mode === "cart" && <div className={styles.cartContent}>{store.loading ? <p role="status">বইয়ের বর্তমান তথ্য লোড হচ্ছে…</p> : <>{cartRows.length ? cartRows.map(({ productId, quantity, book }) => <article className={styles.cartRow} key={productId}>{book && <Link href={`/books/${book.slug}`} onClick={close}><BookCover product={book} small /></Link>}<div><h3>{book ? <Link href={`/books/${book.slug}`} onClick={close}>{book.title}</Link> : "এই বইটি এখন পাওয়া যাচ্ছে না"}</h3>{book && <><small>{availabilityLabel(book)} · প্রতি কপি {money(salePrice(book))}</small><strong>{money(salePrice(book) * quantity)}</strong></>}<div className={styles.quantity}><button className={styles.icon} aria-label={`${book?.title || "বই"} এক কপি কমান`} onClick={() => store.setQuantity(productId, quantity - 1)}><Minus size={15} /></button><span>{bn(quantity)}</span><button className={styles.icon} disabled={!book || quantity >= Math.min(availableQuantity(book), 20)} aria-label={`${book?.title || "বই"} এক কপি বাড়ান`} onClick={() => store.setQuantity(productId, quantity + 1)}><Plus size={15} /></button><button className={styles.icon} aria-label={`${book?.title || "বই"} কার্ট থেকে সরান`} onClick={() => store.setQuantity(productId, 0)}><Trash2 size={16} /></button></div></div></article>) : <div className={styles.empty}><ShoppingCart size={35} /><h3>কার্টে এখনও বই নেই</h3><Link className="button" href="/books" onClick={close}>বই দেখুন</Link></div>}
        {!!cartRows.length && <div className={styles.cartSummary}><div><span>বইয়ের উপমোট</span><strong>{money(subtotal)}</strong></div><p>ডেলিভারি চার্জ ও প্রযোজ্য ছাড় চেকআউটে হিসাব হবে।</p>{cartInvalid && <p role="alert">কিছু বইয়ের স্টক বদলেছে। কার্টে গিয়ে পরিমাণ ঠিক করুন।</p>}<Link className="button button-outline" href="/cart" onClick={close}>পুরো কার্ট দেখুন</Link>{!cartInvalid && <Link className="button" href="/checkout" onClick={close}>চেকআউট করুন</Link>}</div>}</>}</div>}
      {mode === "quick" && quick && <div className={styles.quick}><BookCover product={quick} /><div><span className="eyebrow">{availabilityLabel(quick)}{quick.sample !== false ? " · নমুনা সংগ্রহ" : ""}</span><h3>{quick.title}</h3><p>{quick.description.length > 240 ? `${quick.description.slice(0, 240)}…` : quick.description}</p><dl className={styles.facts}>{bookFacts(quick).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><strong className={styles.price}>{money(salePrice(quick))}</strong><BookPreview productId={quick.id} title={quick.title} available={!!quick.previewPermission && !!quick.previewAssetIds?.length} /><div className={styles.actions}><button className="button" disabled={!availableQuantity(quick)} onClick={() => { if (store.addToCart(quick.id)) { setQuickId(null); setComparing(false); } }}>কার্টে যোগ করুন</button><Link className="button button-outline" href={`/books/${quick.slug}`} onClick={close}>পুরো বিস্তারিত</Link></div></div></div>}
      {mode === "compare" && <>{compared.length < 2 ? <p className={styles.empty}>তুলনার জন্য অন্তত দুটি বই বেছে নিন।</p> : <div className={styles.tableScroll}><table className={styles.table}><caption>বর্তমান তথ্য দিয়ে তুলনা; উল্লেখ না থাকা তথ্য অনুমান করা হয় না।</caption><thead><tr><th scope="col">বইয়ের তথ্য</th>{compared.map((book) => <th scope="col" key={book.id}><BookCover product={book} small /><Link href={`/books/${book.slug}`} onClick={close}>{book.title}</Link><button className={styles.remove} onClick={() => toggleCompare(book.id)}>সরান</button></th>)}</tr></thead><tbody>{["দাম", ...bookFacts(compared[0]).map(([label]) => label), "প্রাপ্যতা"].map((label) => <tr key={label}><th scope="row">{label}</th>{compared.map((book) => <td key={book.id}>{label === "দাম" ? money(salePrice(book)) : label === "প্রাপ্যতা" ? availabilityLabel(book) : bookFacts(book).find(([key]) => key === label)?.[1]}</td>)}</tr>)}<tr><th scope="row">কেনাকাটা</th>{compared.map((book) => <td key={book.id}><button className="button" disabled={!availableQuantity(book)} onClick={() => { if (store.addToCart(book.id)) setComparing(false); }}>কার্টে যোগ করুন</button></td>)}</tr></tbody></table></div>}</>}
    </dialog>
  </Context.Provider>;
}
function bookFacts(book: Product): [string, string][] { return [["লেখক", book.author], ["অনুবাদক", book.translator || "উল্লেখ নেই"], ["প্রকাশনী", book.publisher], ["পৃষ্ঠা", book.pages ? bn(book.pages) : "উল্লেখ নেই"], ["ভাষা", book.language || "উল্লেখ নেই"], ["সংস্করণ", book.edition || "উল্লেখ নেই"], ["বাঁধাই", book.binding || "উল্লেখ নেই"], ["ISBN", book.isbn || "উল্লেখ নেই"]]; }
export function MobileStoreNav() {
  const pathname = usePathname(), { count, wishlist, openCart } = useStore();
  return <div className={styles.mobileSpace}><nav className={styles.mobileNav} aria-label="মোবাইল কেনাকাটার মেনু">{[{ href: "/", label: "হোম", icon: Home }, { href: "/books", label: "বই", icon: BookOpen }, { href: "/wishlist", label: "ইচ্ছের তালিকা", icon: Heart, count: wishlist.length }, { href: "/cart", label: "কার্ট", icon: ShoppingCart, count }].map(({ href, label, icon: Icon, count: badge }) => <Link key={href} href={href} aria-current={pathname === href || (href === "/books" && pathname.startsWith("/books/")) ? "page" : undefined} onClick={(event) => { if (href === "/cart" && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); openCart(); } }}><span><Icon size={21} />{!!badge && <i>{bn(badge)}</i>}</span>{label}</Link>)}</nav></div>;
}
