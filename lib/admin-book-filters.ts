import { availableQuantity, isLowStock, isOutOfStock, isPreorder, salePrice } from "./availability";
import type { Product } from "./types";

export const bookFilterKeys = ["q", "category", "publisher", "tab", "stock", "preview", "sort"] as const;
export const stockFilters = ["all", "available", "preorder", "low-stock", "out-of-stock"] as const;
export const previewFilters = ["all", "published", "permission-pending", "missing"] as const;
export const bookSorts = ["default", "title", "stock-asc", "price-asc", "price-desc"] as const;
export type BookFilters = { q: string; category: string; publisher: string; tab: "all" | "low-stock" | "out-of-stock"; stock: typeof stockFilters[number]; preview: typeof previewFilters[number]; sort: typeof bookSorts[number] };
export const defaultBookFilters: BookFilters = { q: "", category: "all", publisher: "", tab: "all", stock: "all", preview: "all", sort: "default" };
const option = <T extends string>(value: string | null, options: readonly T[], fallback: T): T => options.find((entry) => entry === value) ?? fallback;

export function readBookFilters(params: URLSearchParams): BookFilters {
  return { q: (params.get("q") ?? "").slice(0, 200), category: params.get("category") || "all", publisher: (params.get("publisher") ?? "").slice(0, 150),
    tab: option(params.get("tab"), ["all", "low-stock", "out-of-stock"], "all"), stock: option(params.get("stock"), stockFilters, "all"),
    preview: option(params.get("preview"), previewFilters, "all"), sort: option(params.get("sort"), bookSorts, "default") };
}

export function bookFiltersHref(filters: BookFilters) {
  const params = new URLSearchParams();
  for (const key of bookFilterKeys) if (filters[key] !== defaultBookFilters[key]) params.set(key, filters[key]);
  return `/admin/books${params.size ? `?${params}` : ""}`;
}

export function bookPreviewStatus(book: Product): Exclude<BookFilters["preview"], "all"> {
  if (!book.previewAssetIds?.length) return "missing";
  return book.previewPermission ? "published" : "permission-pending";
}

const normalize = (value: string) => value.normalize("NFKC").toLocaleLowerCase().replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
function matchesStock(book: Product, stock: BookFilters["stock"]) {
  if (stock === "available") return !isPreorder(book) && book.stock > 0;
  if (stock === "preorder") return isPreorder(book);
  if (stock === "low-stock") return isLowStock(book);
  if (stock === "out-of-stock") return isOutOfStock(book);
  return true;
}

export function filterAdminBooks(products: Product[], filters: BookFilters, language = "bn"): Product[] {
  const needle = normalize(filters.q.trim());
  const isbn = needle.replace(/[\s-]/g, "");
  const books = products.filter((book) => {
    const text = normalize(`${book.title} ${book.author} ${book.translator ?? ""} ${book.publisher} ${book.isbn ?? ""}`);
    return (!needle || text.includes(needle) || (Boolean(book.isbn && isbn) && normalize(book.isbn!).replace(/[\s-]/g, "").includes(isbn)))
      && (filters.category === "all" || book.category === filters.category) && (!filters.publisher || book.publisher === filters.publisher)
      && matchesStock(book, filters.tab === "all" ? filters.stock : filters.tab)
      && (filters.preview === "all" || bookPreviewStatus(book) === filters.preview);
  });
  const titleOrder = (a: Product, b: Product) => a.title.localeCompare(b.title, language);
  const sort = filters.sort === "default" && filters.tab !== "all" ? "stock-asc" : filters.sort;
  if (sort === "title") books.sort(titleOrder);
  if (sort === "stock-asc") books.sort((a, b) => availableQuantity(a) - availableQuantity(b) || titleOrder(a, b));
  if (sort === "price-asc") books.sort((a, b) => salePrice(a) - salePrice(b) || titleOrder(a, b));
  if (sort === "price-desc") books.sort((a, b) => salePrice(b) - salePrice(a) || titleOrder(a, b));
  return books;
}
