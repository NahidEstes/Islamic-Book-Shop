import type { Product } from "./types";
import { availableQuantity, isPreorder, salePrice } from "./availability";

export type ReaderKind = "all" | "children" | "adults";
export function findHomeBooks(products: Product[], reader: ReaderKind, category: string, budget: number | null) {
  return products.filter((book) => availableQuantity(book) > 0
    && (reader !== "children" || book.category === "children")
    && (reader !== "adults" || book.category !== "children")
    && (!category || category === "all" || book.category === category)
    && (budget === null || salePrice(book) <= budget))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || salePrice(a) - salePrice(b));
}
export function weeklyBook(products: Product[], date = new Date()) {
  const available = products.filter((book) => availableQuantity(book) > 0);
  const featured = available.filter((book) => book.featured);
  const candidates = featured.length ? featured : available;
  const week = Math.floor((Math.floor(date.getTime() / 86400000) + 3) / 7);
  return candidates.length ? candidates[((week % candidates.length) + candidates.length) % candidates.length] : undefined;
}
export const recentBooksKey = "noor-recent-books-v1";
export function suggestedBooks(products: Product[], viewed: string[]) {
  const latest = viewed.flatMap((id) => products.find((book) => book.id === id) || [])[0];
  const matches = latest ? products.filter((book) => book.category === latest.category && !viewed.includes(book.id) && availableQuantity(book) > 0) : [];
  return { category: matches.length ? latest?.category : undefined, books: (matches.length ? matches : products.filter((book) => book.featured && !viewed.includes(book.id) && availableQuantity(book) > 0)).slice(0, 4) };
}
export function parseRecentBooks(value: string | null): string[] {
  try { const raw: unknown = JSON.parse(value || "[]"); return Array.isArray(raw) ? [...new Set(raw.filter((id): id is string => typeof id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(id)))].slice(0, 20) : []; }
  catch { return []; }
}
// A gift set is several existing books at their current individual prices.
// Keep every title: a missing/out-of-stock book disables the whole-set action.
export function giftSet(productIds: string[], products: Product[]) {
  const ids = [...new Set(productIds)];
  const books = ids.flatMap((id) => { const book = products.find((book) => book.id === id); return book ? [book] : []; });
  return { books, complete: ids.length >= 2 && books.length === ids.length && books.every((book) => !isPreorder(book) && availableQuantity(book) > 0), total: books.reduce((sum, book) => sum + Math.round(salePrice(book) * 100), 0) / 100 };
}
