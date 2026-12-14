import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultBookFilters, bookFiltersHref, bookPreviewStatus, filterAdminBooks, readBookFilters } from "../lib/admin-book-filters";
import { adminReturnTo } from "../lib/admin-routes";
import { seedProducts } from "../lib/catalog";
import type { Product } from "../lib/types";

const products: Product[] = [
  { ...seedProducts[0], id: "one", title: "Alpha", stock: 5, lowStockThreshold: 5, price: 350, isbn: "978-984-1234567", previewAssetIds: ["asset-one"], previewPermission: true },
  { ...seedProducts[1], id: "two", title: "Beta", stock: 0, price: 200, previewAssetIds: ["asset-two"], previewPermission: false },
  { ...seedProducts[2], id: "three", title: "Gamma", stock: 30, price: 100, previewAssetIds: [], previewPermission: true },
  { ...seedProducts[3], id: "four", title: "Delta", stock: 0, price: 400, preorder: { enabled: true, price: 150, reserved: 3, limit: 8, publicationDate: "2027-01-01", dispatchDate: "2027-01-03", cancellationTerms: "Sample terms" } },
];
const find = (filters: Partial<typeof defaultBookFilters>) => filterAdminBooks(products, { ...defaultBookFilters, ...filters }, "en").map((book) => book.id);

test("preview states distinguish missing pages from pages awaiting permission", () => {
  assert.equal(bookPreviewStatus(products[0]), "published");
  assert.equal(bookPreviewStatus(products[1]), "permission-pending");
  assert.equal(bookPreviewStatus(products[2]), "missing");
  assert.deepEqual(find({ preview: "permission-pending" }), ["two"]);
  assert.deepEqual(find({ preview: "missing" }), ["three", "four"]);
});

test("catalog filters combine metadata and stock while keeping preorder quotas separate", () => {
  assert.deepEqual(find({ q: "Alpha", category: products[0].category, publisher: products[0].publisher, preview: "published" }), ["one"]);
  assert.deepEqual(find({ q: "৯৭৮৯৮৪১২৩৪৫৬৭" }), ["one"]);
  assert.deepEqual(find({ stock: "out-of-stock" }), ["two"]);
  assert.deepEqual(find({ tab: "low-stock" }), ["two", "one"]);
  assert.deepEqual(find({ stock: "preorder" }), ["four"]);
  assert.deepEqual(find({ stock: "available" }), ["one", "three"]);
  assert.deepEqual(find({ category: "unknown" }), []);
});

test("sort uses the current preorder price and does not mutate the catalog", () => {
  assert.deepEqual(find({ sort: "price-asc" }), ["three", "four", "two", "one"]);
  assert.deepEqual(find({ sort: "price-desc" }), ["one", "two", "four", "three"]);
  assert.deepEqual(find({ sort: "stock-asc" }), ["two", "one", "four", "three"]);
  assert.deepEqual(products.map((book) => book.id), ["one", "two", "three", "four"]);
});

test("filter bookmarks survive sign-in without accepting unknown redirect parameters", () => {
  const filters = { ...defaultBookFilters, q: "প্রথম বই", preview: "permission-pending" as const, sort: "price-desc" as const };
  const href = bookFiltersHref(filters);
  assert.deepEqual(readBookFilters(new URLSearchParams(href.split("?")[1])), filters);
  assert.equal(adminReturnTo(href), href);
  assert.equal(adminReturnTo(`${href}&next=//untrusted.example`), null);
  assert.equal(adminReturnTo("/admin/books?stock=other"), null);
  assert.equal(adminReturnTo("/admin/books?preview=missing&preview=published"), null);
});
