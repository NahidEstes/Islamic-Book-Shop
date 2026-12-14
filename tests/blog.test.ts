import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdir, mkdtemp, rm, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import request from "supertest";
import sharp from "sharp";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createApp } from "../server/app";
import { FileStore } from "../server/store";
import { BlogService } from "../server/blog";
import { BlogStore } from "../server/blog-store";
import type { EnvelopeMailer, MailEnvelope } from "../server/mail";
import type { BlogPost } from "../lib/blog-types";
import { blogListSchema, blogToc } from "../lib/blog-validation";
import { adminReturnTo, adminSectionForPath } from "../lib/admin-routes";
import { BlogMarkdown } from "../components/blog-markdown";

const key = "isolated-blog-owner-key-over-24-characters", password = "Blog-Test-Password-12345";
const noMail: EnvelopeMailer = { available: false, async send() { throw new Error("No email configured"); } };
async function setup(t: { after: (fn: () => Promise<void>) => void }, mailer = noMail) {
  const base = path.resolve("work"); await mkdir(base, { recursive: true }); const dir = await mkdtemp(path.join(base, "blog-test-"));
  t.after(async () => { assert.ok(path.resolve(dir).startsWith(base + path.sep)); await rm(dir, { recursive: true, force: true }); });
  const store = new FileStore(path.join(dir, "shop.json")); const filename = path.join(dir, "blog.json");
  const app = createApp(store, key, { production: false, blogFile: filename, uploadDir: path.join(dir, "uploads"), blogMailer: mailer, mailer: { available: false, async send() { throw new Error(); } } });
  const owner = (method: "get" | "post" | "put" | "patch", route: string) => request(app)[method](`/api/admin/blog${route}`).set("Authorization", `Bearer ${key}`);
  const service = app.locals.blog as BlogService;
  const postInput = () => ({ title: "A useful reading guide", slug: "test-reading-guide", excerpt: "An original test article for a bookstore reading community.", body: "## Start reading\n\nRead a little every day and keep notes on the books you choose.", authorId: "sample-editor", categoryId: "reading", tags: ["reading"], relatedBookIds: ["b001"], status: "draft", featured: false, sample: false, commentsEnabled: true, notifySubscribers: false, seoTitle: "", seoDescription: "" });
  const staff = async (role: "blog-writer" | "blog-editor" | "catalog", email: string) => { await request(app).post("/api/admin/staff").set("Authorization", `Bearer ${key}`).send({ name: "Test editor", email, password, role }).expect(201); const agent = request.agent(app); const login = await agent.post("/api/auth/login").send({ email, password }).expect(200); return { agent, user: login.body.user }; };
  return { app, owner, service, store, filename, postInput, staff };
}

test("blog drafts stay private, revisions protect changes, published aliases redirect and archives disappear", async (t) => {
  const { app, owner, postInput, filename } = await setup(t);
  await request(app).get("/api/admin/blog").expect(401);
  const created = (await owner("post", "/posts").send(postInput()).expect(201)).body.post as BlogPost;
  await request(app).get(`/api/blog/posts/${created.slug}`).expect(404);
  const listing = await request(app).get("/api/blog/posts").expect(200); assert.equal(listing.body.posts.some((p: BlogPost) => p.id === created.id), false);
  const published = (await owner("put", `/posts/${created.id}`).send({ ...created, status: "published" }).expect(200)).body.post as BlogPost;
  const detail = await request(app).get(`/api/blog/posts/${created.slug}`).expect(200); assert.equal(detail.body.books[0].id, "b001"); assert.equal(detail.body.post.ownerId, undefined); assert.equal(detail.body.post.author.userId, undefined);
  await owner("put", `/posts/${created.id}`).send({ ...created, status: "published" }).expect(409);
  const renamed = (await owner("put", `/posts/${created.id}`).send({ ...published, slug: "renamed-reading-guide" }).expect(200)).body.post as BlogPost;
  assert.equal((await request(app).get(`/api/blog/posts/${created.slug}`)).body.redirect, renamed.slug);
  await owner("post", "/posts").send({ ...postInput(), slug: created.slug }).expect(409);
  await owner("put", `/posts/${created.id}`).send({ ...renamed, status: "archived" }).expect(200);
  await request(app).get(`/api/blog/posts/${renamed.slug}`).expect(404); await request(app).get(`/api/blog/posts/${created.slug}`).expect(404);
  assert.equal(JSON.parse(await readFile(filename, "utf8")).posts.find((p: BlogPost) => p.id === created.id).status, "archived");
});

test("blog writers own drafts, editors publish, and direct editor routes preserve authentication destinations", async (t) => {
  const { app, owner, postInput, staff } = await setup(t); const a = await staff("blog-writer", "writer-a@example.test"), b = await staff("blog-writer", "writer-b@example.test"), editor = await staff("blog-editor", "publisher@example.test"), catalog = await staff("catalog", "catalog@example.test");
  const author = (await a.agent.post("/api/admin/blog/authors").send({ name: "Writer A", bio: "Original writing." }).expect(201)).body.author;
  const post = (await a.agent.post("/api/admin/blog/posts").send({ ...postInput(), authorId: author.id }).expect(201)).body.post;
  await b.agent.get(`/api/admin/blog/posts/${post.id}`).expect(403); await b.agent.put(`/api/admin/blog/posts/${post.id}`).send(post).expect(403);
  await a.agent.put(`/api/admin/blog/posts/${post.id}`).send({ ...post, status: "published" }).expect(403);
  await a.agent.post("/api/admin/blog/categories").send({ name: "Test", slug: "test", description: "" }).expect(403);
  await a.agent.get("/api/admin/catalog").expect(403); await catalog.agent.get("/api/admin/blog").expect(403);
  const published = (await editor.agent.put(`/api/admin/blog/posts/${post.id}`).send({ ...post, status: "published" }).expect(200)).body.post;
  await a.agent.put(`/api/admin/blog/posts/${post.id}`).send({ ...published, status: "draft" }).expect(403);
  assert.equal((await a.agent.get("/api/admin/blog")).body.posts.length, 1); assert.equal((await owner("get", "")).body.canPublish, true);
  for (const route of ["/admin/blog", "/admin/blog/new", `/admin/blog/${post.id}/edit`]) { assert.equal(adminReturnTo(route), route); assert.equal(adminSectionForPath(route)?.permission, "blog"); }
  for (const route of ["/admin/blog/../edit", "/admin/blog/a%2Fb/edit", "/admin/blog/new?next=//evil.test", "/admin/blog/new\n"]) assert.equal(adminReturnTo(route), null);
  await request(app).post("/api/blog/newsletter/subscribe").set("Origin", "https://evil.test").send({ email: "reader@example.test", consent: true }).expect(403);
});

test("blog media validates permission and content; draft images remain private until publication", async (t) => {
  const { app, owner, postInput } = await setup(t); const image = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#285c45" } }).png().toBuffer();
  await owner("post", "/media").field("alt", "Original sample art").attach("file", image, "test.png").expect(400);
  const upload = (await owner("post", "/media").field("alt", "Original sample art").field("caption", "A sample").field("credit", "Test fixture").field("rightsNote", "Created by this test").field("rightsConfirmed", "true").attach("file", image, "test.png").expect(201)).body.asset;
  await request(app).get(`/api/blog/media/${upload.id}`).expect(404);
  assert.match((await owner("get", `/media/${upload.id}/preview`).expect(200)).body.dataUrl, /^data:image\/webp;base64,/);
  const draft = (await owner("post", "/posts").send({ ...postInput(), coverId: upload.id }).expect(201)).body.post;
  await request(app).get(upload.url).expect(404);
  const published = (await owner("put", `/posts/${draft.id}`).send({ ...draft, status: "published" }).expect(200)).body.post;
  const response = await request(app).get(upload.url).expect(200); assert.match(response.headers["content-type"], /image\/webp/); assert.match(response.headers["cache-control"], /no-store/);
  await owner("put", `/posts/${draft.id}`).send({ ...published, status: "draft" }).expect(200); await request(app).get(upload.url).expect(404);
  await owner("post", "/media").field("alt", "An invalid image").field("rightsNote", "Owned by test").field("rightsConfirmed", "true").attach("file", Buffer.from("<svg onload='alert(1)'>"), { filename: "bad.png", contentType: "image/png" }).expect(400);
});

test("scheduled publication catches up once and comments require a session and moderation", async (t) => {
  const { app, owner, postInput, service } = await setup(t);
  const scheduled = (await owner("post", "/posts").send({ ...postInput(), status: "scheduled", publishedAt: new Date(Date.now() + 3600000).toISOString() }).expect(201)).body.post;
  await request(app).get(`/api/blog/posts/${scheduled.slug}`).expect(404);
  await service.store.transaction((data) => { data.posts.find((p) => p.id === scheduled.id)!.publishedAt = "2000-01-01T00:00:00.000Z"; });
  await service.tick(); await service.tick();
  assert.equal((await service.store.snapshot()).audit.filter((item) => item.action === "post.published").length, 1);
  await request(app).get(`/api/blog/posts/${scheduled.slug}`).expect(200);
  await request(app).post(`/api/blog/posts/${scheduled.slug}/comments`).send({ text: "An original reader comment." }).expect(401);
  const reader = request.agent(app); await reader.post("/api/auth/register").send({ name: "A reader", email: "reader@example.test", password }).expect(201);
  await reader.post(`/api/blog/posts/${scheduled.slug}/comments`).send({ text: "A helpful thought <script>alert(1)</script>" }).expect(201);
  assert.equal((await request(app).get(`/api/blog/posts/${scheduled.slug}/comments`)).body.comments.length, 0);
  const comment = (await service.store.snapshot()).comments[0]; await owner("patch", `/comments/${comment.id}`).send({ status: "approved" }).expect(200);
  const comments = (await request(app).get(`/api/blog/posts/${scheduled.slug}/comments`)).body.comments;
  assert.equal(comments.length, 1); assert.equal(comments[0].userId, undefined); assert.equal(comments[0].text, comment.text);
  await owner("patch", `/comments/${comment.id}`).send({ status: "rejected" }).expect(200); assert.equal((await request(app).get(`/api/blog/posts/${scheduled.slug}/comments`)).body.comments.length, 0);
});

test("newsletter requires SMTP and explicit consent, confirms hashed tokens, queues once, retries and unsubscribes", async (t) => {
  const unavailable = await setup(t); await request(unavailable.app).post("/api/blog/newsletter/subscribe").send({ email: "reader@example.test", consent: true }).expect(503); assert.equal((await unavailable.service.store.snapshot()).subscribers.length, 0);
  const sent: MailEnvelope[] = []; let fail = false;
  const { app, service, owner, postInput, filename } = await setup(t, { available: true, async send(mail) { if (fail) throw new Error("Offline"); sent.push(structuredClone(mail)); } });
  await request(app).post("/api/blog/newsletter/subscribe").send({ email: "reader@example.test", consent: false }).expect(400);
  const response = await request(app).post("/api/blog/newsletter/subscribe").send({ email: "reader@example.test", consent: true }).expect(202); assert.equal(response.body.token, undefined);
  await service.tick(); const confirmation = /confirm=([a-f0-9]{64})/.exec(sent[0].text)![1];
  assert.equal((await service.store.snapshot()).subscribers[0].tokenHash, createHash("sha256").update(confirmation).digest("hex")); assert.equal((await readFile(filename, "utf8")).includes(confirmation), false);
  await request(app).post("/api/blog/newsletter/confirm").send({ token: confirmation }).expect(200); await request(app).post("/api/blog/newsletter/confirm").send({ token: confirmation }).expect(400);
  const post = (await owner("post", "/posts").send({ ...postInput(), status: "published", notifySubscribers: true }).expect(201)).body.post;
  await owner("put", `/posts/${post.id}`).send({ ...post, title: "Updated original guide" }).expect(200); assert.equal((await service.store.snapshot()).mail.filter((mail) => mail.kind === "newsletter").length, 1);
  fail = true; await service.tick(); const pending = (await service.store.snapshot()).mail.find((mail) => mail.kind === "newsletter")!; assert.equal(pending.status, "pending"); assert.equal(pending.attempts, 1);
  await service.store.transaction((data) => { data.mail.find((mail) => mail.id === pending.id)!.nextAttemptAt = "2000-01-01T00:00:00Z"; }); fail = false; await Promise.all([service.tick(), service.tick()]); assert.equal(sent.length, 2);
  const unsubscribe = /unsubscribe=([a-f0-9]{64})/.exec(sent[1].text)![1]; assert.equal((await readFile(filename, "utf8")).includes(unsubscribe), false);
  await request(app).post("/api/blog/newsletter/unsubscribe").send({ token: unsubscribe }).expect(200);
  await owner("post", "/posts").send({ ...postInput(), slug: "another-reading-guide", status: "published", notifySubscribers: true }).expect(201); assert.equal((await service.store.snapshot()).mail.length, 2);
});

test("public search, tags, author/category filters and saved pagination contain only published articles", async (t) => {
  const { service, owner, postInput, filename } = await setup(t);
  for (let i = 0; i < 12; i++) await owner("post", "/posts").send({ ...postInput(), slug: `reading-guide-${i}`, status: "published" }).expect(201);
  const data = await service.listing(blogListSchema.parse({ q: "useful", category: "reading", tag: "reading", author: "sample-editor", page: 2 })); assert.equal(data.total, 12); assert.equal(data.posts.length, 3); assert.equal(data.pages, 2);
  const saved = await service.listing(blogListSchema.parse({ saved: data.posts.map((post) => post.id).join(",") })); assert.equal(saved.total, 3); assert.equal(saved.featured, null);
  const reopened = new BlogStore(filename); assert.equal((await reopened.snapshot()).posts.length, 15);
});

test("expired confirmations cannot activate subscriptions and their queued secret links are removed without SMTP", async (t) => {
  const mailer: EnvelopeMailer = { available: true, async send() { throw new Error("Offline"); } };
  const { app, service } = await setup(t, mailer);
  await request(app).post("/api/blog/newsletter/subscribe").send({ email: "expired@example.test", consent: true }).expect(202);
  const data = await service.store.snapshot(); const token = /confirm=([a-f0-9]{64})/.exec(data.mail[0].text)![1];
  await service.store.transaction((data) => { data.subscribers[0].expiresAt = "2000-01-01T00:00:00Z"; data.mail[0].expiresAt = "2000-01-01T00:00:00Z"; });
  mailer.available = false; await service.tick();
  await request(app).post("/api/blog/newsletter/confirm").send({ token }).expect(400);
  assert.equal((await service.store.snapshot()).mail[0].text.includes(token), false);
  assert.equal((await service.store.snapshot()).subscribers[0].status, "pending");
});

test("Markdown strips executable HTML, dangerous links and remote images, and TOC ids match headings", () => {
  const body = '## Hello\n\n<script>alert(1)</script>\n\n[bad](javascript:alert)\n\n![remote](https://tracker.example/image.png)\n\n![Local art](/api/blog/media/local-test)\n\n[Good](https://example.com)\n\n```\n## Not a heading\n```';
  const markup = renderToStaticMarkup(createElement(BlogMarkdown, { body })); assert.equal(markup.includes("<script>"), false); assert.equal(markup.includes("javascript:"), false); assert.equal(markup.includes("tracker.example"), false); assert.match(markup, /id="section-1"/); assert.match(markup, /src="\/api\/blog\/media\/local-test"/); assert.deepEqual(blogToc(body).map((heading) => heading.id), ["section-1"]);
});

test("a crash during the final email attempt becomes failed after lease expiry instead of staying queued forever", async (t) => {
  const mailer: EnvelopeMailer = { available: true, async send() { throw new Error("Offline"); } };
  const { service, owner, postInput } = await setup(t, mailer);
  await service.subscribe("crash@example.test");
  const token = /confirm=([a-f0-9]{64})/.exec((await service.store.snapshot()).mail[0].text)![1]; await service.confirm(token);
  await owner("post", "/posts").send({ ...postInput(), status: "published", notifySubscribers: true }).expect(201);
  await service.store.transaction((data) => { const mail = data.mail.find((mail) => mail.kind === "newsletter")!; mail.status = "sending"; mail.attempts = 5; mail.leaseUntil = "2000-01-01T00:00:00Z"; });
  mailer.available = false; await service.tick();
  const mail = (await service.store.snapshot()).mail.find((mail) => mail.kind === "newsletter")!; assert.equal(mail.status, "failed"); assert.equal(mail.leaseUntil, undefined);
});
