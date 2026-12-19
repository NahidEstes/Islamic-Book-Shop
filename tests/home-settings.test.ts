import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import request from "supertest";
import sharp from "sharp";
import { createApp } from "../server/app";
import { FileStore } from "../server/store";
import { HomeSettingsStore } from "../server/home-settings";
import { defaultHomeSettings, orderedHomeSections, type HomeSettings } from "../lib/home-settings";
import { suggestedBooks } from "../lib/home-discovery";
import { seedProducts } from "../lib/catalog";
import { adminReturnTo, adminSectionForPath, adminSections } from "../lib/admin-routes";
import { rolePermissions } from "../lib/commerce-types";

const ownerKey = "isolated-home-settings-owner-key";
async function setup(t: { after: (fn: () => Promise<void>) => void }) {
  const base = path.resolve("work"); await mkdir(base, { recursive: true }); const dir = await mkdtemp(path.join(base, "home-settings-test-"));
  t.after(async () => { assert.ok(path.resolve(dir).startsWith(base + path.sep)); await rm(dir, { recursive: true, force: true }); });
  const store = new FileStore(path.join(dir, "shop.json")), filename = path.join(dir, "home/settings.json");
  const noMail = { available: false, async send() { throw new Error("No SMTP"); } };
  return { app: createApp(store, ownerKey, { uploadDir: path.join(dir, "uploads"), blogFile: path.join(dir, "blog.json"), mailer: noMail, blogMailer: noMail }), store, filename };
}
test("homepage editor is protected, returns to its deep link, and preserves the dashboard landing route", async (t) => {
  const { app } = await setup(t); await request(app).get("/api/admin/homepage").expect(401);
  await request(app).put("/api/admin/homepage").send(defaultHomeSettings()).expect(401);
  assert.equal(adminReturnTo("/admin/homepage"), "/admin/homepage"); assert.equal(adminSectionForPath("/admin/homepage")?.permission, "storefront");
  assert.equal(adminReturnTo("/admin/settings"), "/admin/settings");
  assert.equal(adminSectionForPath("/admin/settings")?.permission, "storefront");
  await request(app).patch("/api/admin/homepage/visibility").send(defaultHomeSettings()).expect(401);
  assert.equal(adminSections[0].slug, "dashboard");
  assert.equal(rolePermissions.catalog.includes("storefront"), false); assert.equal(rolePermissions.manager.includes("storefront"), true);
  const owner = request(app); await owner.post("/api/admin/staff").auth(ownerKey, { type: "bearer" }).send({ name: "Catalog worker", email: "homepage-staff@example.test", password: "SafeCatalogPass123!", role: "catalog" }).expect(201);
  const catalog = request.agent(app); await catalog.post("/api/auth/login").send({ email: "homepage-staff@example.test", password: "SafeCatalogPass123!" }).expect(200);
  await catalog.get("/api/admin/homepage").expect(403); await catalog.put("/api/admin/homepage").send(defaultHomeSettings()).expect(403);
  await catalog.patch("/api/admin/homepage/visibility").send(defaultHomeSettings()).expect(403);
});

test("visibility saves migrate older settings and preserve banner content, weekly book and section order", async (t) => {
  const { app, filename } = await setup(t);
  const { heroEnabled: _heroEnabled, heroPosition: _heroPosition, ...legacy } = defaultHomeSettings();
  legacy.hero.title = "আগের ব্যানার";
  legacy.weeklyBookId = "removed-book";
  legacy.sections.reverse();
  await mkdir(path.dirname(filename), { recursive: true });
  await writeFile(filename, JSON.stringify({ settings: legacy, assets: [], audit: [] }));

  const before = await request(app).get("/api/home/settings").expect(200);
  assert.equal(before.body.settings.heroEnabled, true);
  assert.equal(before.body.settings.heroPosition, 0);

  const sections = legacy.sections.map((section) => ({ ...section, enabled: section.id !== "budget" })).reverse();
  const input = { revision: legacy.revision, heroEnabled: false, sections };
  const save = (body: unknown) => request(app).patch("/api/admin/homepage/visibility").auth(ownerKey, { type: "bearer" }).send(body as object);
  await save({ ...input, sections: sections.slice(1) }).expect(400);
  const { body } = await save(input).expect(200);
  assert.deepEqual(body.settings, {
    ...legacy,
    revision: legacy.revision + 1,
    heroEnabled: false,
    heroPosition: 0,
    sections: legacy.sections.map((section) => ({ ...section, enabled: section.id !== "budget" })),
  });
  await save(input).expect(409);
  const publicSettings = await request(app).get("/api/home/settings").expect("Cache-Control", "no-store").expect(200);
  assert.deepEqual(publicSettings.body, body);
  const home = await request(app).get("/api/home").expect(200);
  assert.deepEqual(home.body.settings, body.settings);

  const restored = await save({ ...input, revision: body.settings.revision, heroEnabled: true, sections: legacy.sections }).expect(200);
  assert.deepEqual(restored.body.settings, { ...legacy, revision: legacy.revision + 2, heroEnabled: true, heroPosition: 0 });
});

test("section order and visibility publish together, with the banner position retained by older editors", async (t) => {
  const { app, filename } = await setup(t);
  const settings = defaultHomeSettings();
  const sections = [...settings.sections].reverse().map((section) => ({ ...section, enabled: section.id !== "budget" }));
  const input = { revision: settings.revision, sections, heroPosition: 2, heroEnabled: true };
  const saveLayout = (body: typeof input) => request(app).patch("/api/admin/homepage/visibility").auth(ownerKey, { type: "bearer" }).send(body);
  await saveLayout({ ...input, heroPosition: sections.length + 1 }).expect(400);
  const saved = await saveLayout(input).expect(200);
  await saveLayout(input).expect(409);
  const { body } = await request(app).get("/api/home/settings").expect(200);
  const published: HomeSettings = body.settings;
  assert.equal(published.revision, saved.body.settings.revision);
  assert.deepEqual(published.sections, sections);
  assert.equal(published.heroPosition, 2);
  assert.deepEqual(orderedHomeSections(published).slice(0, 4).map(({ id }) => id), ["faq", "suggestions", "hero", "recent"]);
  assert.deepEqual((await new HomeSettingsStore(filename).snapshot()).settings, published);

  const { heroPosition: _heroPosition, ...olderEditorInput } = published;
  olderEditorInput.hero.title = "নতুন ব্যানারের লেখা";
  const edited = await request(app).put("/api/admin/homepage").auth(ownerKey, { type: "bearer" }).send(olderEditorInput).expect(200);
  assert.equal(edited.body.settings.heroPosition, 2);
  assert.deepEqual(edited.body.settings.sections, sections);
});
test("homepage changes persist, section order and visibility are exact, and stale saves cannot overwrite them", async (t) => {
  const { app, filename } = await setup(t); const input = defaultHomeSettings(); input.hero.title = "নতুন পাঠের আহ্বান"; input.weeklyBookId = "b002"; input.sections.reverse(); input.sections[0].enabled = false;
  const result = await request(app).put("/api/admin/homepage").auth(ownerKey, { type: "bearer" }).send(input).expect(200); assert.equal(result.body.settings.revision, 2);
  await request(app).put("/api/admin/homepage").auth(ownerKey, { type: "bearer" }).send(input).expect(409);
  const publicData = await request(app).get("/api/home").expect(200); assert.deepEqual(publicData.body.settings, result.body.settings); assert.equal(publicData.body.audit, undefined);
  assert.deepEqual((await new HomeSettingsStore(filename).snapshot()).settings, result.body.settings);
  const invalid = { ...result.body.settings, sections: input.sections.map(() => input.sections[0]) }; await request(app).put("/api/admin/homepage").auth(ownerKey, { type: "bearer" }).send(invalid).expect(400);
  await request(app).put("/api/admin/homepage").auth(ownerKey, { type: "bearer" }).send({ ...result.body.settings, weeklyBookId: "missing-book" }).expect(400);
  await request(app).put("/api/admin/homepage").auth(ownerKey, { type: "bearer" }).send({ ...result.body.settings, hero: { ...input.hero, imageId: "missing-image" } }).expect(400);
});
test("banner images require permission, decode correctly, remain private before saving and stop being public when replaced", async (t) => {
  const { app } = await setup(t); const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#174c38" } }).png().toBuffer();
  await request(app).post("/api/admin/homepage/images").attach("file", png, "test.png").expect(401);
  await request(app).post("/api/admin/homepage/images").auth(ownerKey, { type: "bearer" }).field("alt", "সবুজ ব্যানার").field("rightsNote", "Test owned image").attach("file", png, "test.png").expect(400);
  await request(app).post("/api/admin/homepage/images").auth(ownerKey, { type: "bearer" }).field("alt", "সবুজ ব্যানার").field("rightsNote", "Test owned image").field("rightsConfirmed", "true").attach("file", Buffer.from("not an image"), { filename: "fake.png", contentType: "image/png" }).expect(400);
  const uploaded = await request(app).post("/api/admin/homepage/images").auth(ownerKey, { type: "bearer" }).field("alt", "সবুজ ব্যানার").field("rightsNote", "Test owned image").field("rightsConfirmed", "true").attach("file", png, "test.png").expect(201);
  const id = uploaded.body.asset.id;
  await request(app).get(`/api/home/media/${id}`).expect(404); await request(app).get(`/api/admin/homepage/images/${id}/preview`).expect(401);
  const preview = await request(app).get(`/api/admin/homepage/images/${id}/preview`).auth(ownerKey, { type: "bearer" }).expect(200); assert.match(preview.body.dataUrl, /^data:image\/webp;base64,/);
  const input = defaultHomeSettings(); input.hero.imageId = id;
  const saved = await request(app).put("/api/admin/homepage").auth(ownerKey, { type: "bearer" }).send(input).expect(200);
  await request(app).get(`/api/home/media/${id}`).expect("Content-Type", /image\/webp/).expect(200);
  delete saved.body.settings.hero.imageId;
  await request(app).put("/api/admin/homepage").auth(ownerKey, { type: "bearer" }).send(saved.body.settings).expect(200); await request(app).get(`/api/home/media/${id}`).expect(404);
});
test("book suggestions explain a real category match, exclude seen and unavailable books, and use honest fallback", () => {
  const books = structuredClone(seedProducts); const viewed = books[0]; books[1].category = viewed.category; books[2].category = viewed.category; books[2].stock = 0;
  const result = suggestedBooks(books, [viewed.id]); assert.equal(result.category, viewed.category); assert.ok(result.books.some((book) => book.id === books[1].id)); assert.ok(result.books.every((book) => book.id !== viewed.id && book.stock > 0 && book.category === viewed.category));
  assert.equal(suggestedBooks(books, []).category, undefined); assert.equal(suggestedBooks([], ["missing"]).books.length, 0);
  assert.equal(suggestedBooks([viewed], [viewed.id]).category, undefined); assert.deepEqual(suggestedBooks([viewed], [viewed.id]).books, []);
});
