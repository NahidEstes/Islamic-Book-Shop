import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import request from "supertest";
import { createApp } from "../server/app";
import { FileStore, reserveOrder } from "../server/store";
import { migrateState } from "../server/state";
import { homeHighlights } from "../server/home";
import type { BlogService } from "../server/blog";
import type { Review } from "../lib/commerce-types";
import type { HomeData } from "../lib/home-types";
import { findHomeBooks, giftSet, parseRecentBooks, weeklyBook } from "../lib/home-discovery";
import { seedProducts } from "../lib/catalog";
import { demoResponse } from "../lib/deployment-demo";

const customer = { name: "Private buyer name", phone: "01712345678", address: "Private delivery address", city: "Dhaka", zone: "dhaka" as const };
async function setup(t: { after: (fn: () => Promise<void>) => void }) {
  const base = path.resolve("work"); await mkdir(base, { recursive: true }); const dir = await mkdtemp(path.join(base, "home-test-"));
  t.after(async () => { assert.ok(path.resolve(dir).startsWith(base + path.sep)); await rm(dir, { recursive: true, force: true }); });
  const store = new FileStore(path.join(dir, "shop.json")); const blogFile = path.join(dir, "blog.json");
  const noMail = { available: false, async send() { throw new Error("No SMTP"); } };
  const app = createApp(store, "isolated-home-owner-key-over-24-chars", { blogFile, uploadDir: path.join(dir, "uploads"), mailer: noMail, blogMailer: noMail });
  return { app, store, blogFile, blog: app.locals.blog as BlogService };
}

test("home ranks real fulfilled sales net of received returns and never counts demo, sample or cancelled orders", () => {
  const data = migrateState(); data.products.slice(0, 2).forEach((book) => { book.sample = false; });
  const sale = (productId: string, quantity: number, demo = false, status = "delivered" as "delivered" | "pending" | "cancelled") => { const order = reserveOrder(data, { customer, items: [{ productId, quantity }], paymentMethod: "cod" }, demo); order.status = status; return order; };
  const first = sale("b001", 5); sale("b002", 3); sale("b002", 2, false, "pending"); sale("b001", 3, false, "cancelled"); sale("b002", 4, true); sale("b003", 5);
  data.returns.push({ id: "return-real", orderId: first.id, userId: "buyer", reason: "Returned test books", items: [{ productId: "b001", quantity: 4 }], status: "received", restocked: false, note: "", createdAt: new Date().toISOString() });
  data.returns.push({ ...data.returns[0], id: "return-pending", status: "requested", items: [{ productId: "b001", quantity: 1 }] });
  assert.deepEqual(homeHighlights(data).bestsellers, [{ productId: "b002", quantity: 3 }, { productId: "b001", quantity: 1 }]);
  data.returns[0].items[0].quantity = 500; assert.equal(homeHighlights(data).bestsellers.some((item) => item.productId === "b001"), false);
});

test("home API exposes only eligible approved buyer reviews and published posts, without private account/order data", async (t) => {
  const { app, store, blog } = await setup(t);
  await store.transaction((data) => {
    data.products[0].sample = false;
    const order = reserveOrder(data, { customer, items: [{ productId: "b001", quantity: 2 }], paymentMethod: "cod" }, false, "private-buyer-id"); order.status = "delivered";
    const review: Review = { id: "review-real", productId: "b001", userId: "private-buyer-id", displayName: "Public reader", rating: 2, text: "A mixed experience, published after moderation.", verified: true, status: "approved", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), moderationNote: "Private moderator note" };
    data.reviews.push(review, { ...review, id: "pending", status: "pending" }, { ...review, id: "fake", userId: "not-a-buyer" }, { ...review, id: "hidden", status: "hidden" }, { ...review, id: "unverified", verified: false });
    data.collections.push({ ...data.collections[0], id: "private-collection", title: "Secret unpublished collection", slug: "private-set", published: false });
  });
  await blog.store.transaction((data) => { data.posts[0].status = "draft"; data.posts[0].body = "Secret unpublished blog body"; });
  const response = await request(app).get("/api/home").expect(200); const data = response.body as HomeData;
  assert.equal(response.headers["cache-control"], "no-store"); assert.deepEqual(data.bestsellers, [{ productId: "b001", quantity: 2 }]);
  assert.equal(data.reviews.length, 1); assert.equal(data.reviews[0].rating, 2); assert.equal(data.reviews[0].displayName, "Public reader"); assert.equal(data.articles.length, 2);
  for (const secret of [customer.phone, customer.address, customer.name, "private-buyer-id", "Private moderator note", "Secret unpublished", "passwordHash", "stockCost"]) assert.equal(JSON.stringify(data).includes(secret), false, `Leaked ${secret}`);
});

test("fresh demo home shows honest empty sales/reviews; blog failure does not erase other home data", async (t) => {
  const { app, blogFile } = await setup(t);
  let result = (await request(app).get("/api/home").expect(200)).body as HomeData;
  assert.deepEqual(result.bestsellers, []); assert.deepEqual(result.reviews, []); assert.equal(result.giftCollections.length, 3); assert.equal(result.articles.length, 3);
  await writeFile(blogFile, "not-json"); result = (await request(app).get("/api/home").expect(200)).body;
  assert.equal(result.blogAvailable, false); assert.deepEqual(result.articles, []); assert.equal(result.giftCollections.length, 3);
  const demo = await demoResponse(new Request("https://demo.example/api/home"), ["home"]).json();
  assert.deepEqual(demo.bestsellers, []); assert.deepEqual(demo.reviews, []); assert.deepEqual(demo.articles, []); assert.equal(demo.blogAvailable, false);
});

test("book finder respects reader, topic, available preorder quota and the actual selling price", () => {
  const products = structuredClone(seedProducts);
  products[0].price = 700; products[0].stock = 0;
  products[1].price = 900; products[1].preorder = { enabled: true, price: 180, limit: 4, reserved: 3, publicationDate: "2027-01-01", dispatchDate: "2027-01-05", cancellationTerms: "Test terms" };
  const children = findHomeBooks(products, "children", "all", 500); assert.ok(children.length > 0); assert.ok(children.every((book) => book.category === "children" && book.price <= 500));
  const adults = findHomeBooks(products, "adults", "all", 200); assert.ok(adults.some((book) => book.id === products[1].id)); assert.ok(!adults.some((book) => book.category === "children" || book.id === products[0].id));
  products[1].preorder.reserved = 4; assert.equal(findHomeBooks(products, "all", "seerah", 200).some((book) => book.id === products[1].id), false);
  assert.equal(findHomeBooks(products, "children", "tafsir", null).length, 0);
});

test("gift sets preserve missing/out-of-stock titles and total exact current prices instead of silently substituting books", () => {
  const products = structuredClone(seedProducts); products[0].price = 100.15; products[1].price = 200.25;
  const set = giftSet(["b001", "b002", "b001"], products); assert.equal(set.total, 300.4); assert.equal(set.books.length, 2); assert.equal(set.complete, true);
  assert.equal(giftSet(["b001", "missing"], products).complete, false);
  products[1].stock = 0; assert.equal(giftSet(["b001", "b002"], products).complete, false);
  products[1].preorder = { enabled: true, price: 150, limit: 10, reserved: 0, publicationDate: "2027-01-01", dispatchDate: "2027-01-05", cancellationTerms: "Test terms" };
  assert.equal(giftSet(["b001", "b002"], products).complete, false);
});

test("weekly choice is stable within a Monday-to-Sunday week and only uses available titles; local history is bounded", () => {
  const books = structuredClone(seedProducts); const monday = weeklyBook(books, new Date("2026-11-16T00:00:00Z"));
  assert.equal(weeklyBook(books, new Date("2026-11-22T23:59:59Z"))?.id, monday?.id);
  assert.equal(weeklyBook(books.map((book) => ({ ...book, stock: 0 }))), undefined);
  assert.deepEqual(parseRecentBooks('not-json'), []); assert.deepEqual(parseRecentBooks('["b001","b001",null,{},"../secret","b002"]'), ["b001", "b002"]);
  assert.equal(parseRecentBooks(JSON.stringify(Array.from({ length: 100 }, (_, index) => `book-${index}`))).length, 20);
});
