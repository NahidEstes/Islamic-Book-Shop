import { Router, type RequestHandler } from "express";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import multer from "multer";
import sharp from "sharp";
import { z } from "zod";
import { rolePermissions, type PublicUser } from "../lib/commerce-types";
import { blogAuthorSchema, blogCategorySchema, blogCommentSchema, blogId, blogImageIds, blogListSchema, blogPostSchema, blogSubscribeSchema } from "../lib/blog-validation";
import type { BlogActor } from "../lib/blog-types";
import { id, StoreError } from "./store";
import { BlogService, blogAudit, blogPublished } from "./blog";

export function blogRouter(service: BlogService, allow: RequestHandler, requireUser: RequestHandler, commentLimit: RequestHandler, uploadDirectory: string) {
  const router = Router();
  const actor = (res: import("express").Response): BlogActor => ({ id: res.locals.actor, name: (res.locals.user as PublicUser | undefined)?.name || "Noor editor", canPublish: ["owner", "manager", "blog-editor"].includes(res.locals.role) });
  const editor: RequestHandler = (_req, res, next) => { if (!actor(res).canPublish) throw new StoreError("Blog editor permission required / সম্পাদকের অনুমতি প্রয়োজন", 403); next(); };
  const root = path.resolve(uploadDirectory);
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 5 } });
  const rawToken = z.string().regex(/^[a-f0-9]{64}$/);

  router.get("/blog/posts", async (req, res) => res.set("Cache-Control", "no-store").json(await service.listing(blogListSchema.parse(req.query))));
  router.get("/blog/posts/:slug", async (req, res) => res.set("Cache-Control", "no-store").json(await service.detail(String(req.params.slug))));
  router.get("/blog/posts/:slug/comments", async (req, res) => {
    const data = await service.store.snapshot(); const post = data.posts.find((post) => post.slug === req.params.slug && blogPublished(post));
    if (!post) throw new StoreError("Post not found", 404);
    res.json({ comments: data.comments.filter((comment) => comment.postId === post.id && comment.status === "approved").map(({ id, name, text, createdAt }) => ({ id, name, text, createdAt })) });
  });
  router.post("/blog/posts/:slug/comments", commentLimit, requireUser, async (req, res) => {
    const input = blogCommentSchema.parse(req.body); const user = res.locals.user as PublicUser;
    await service.store.transaction((data) => {
      const post = data.posts.find((post) => post.slug === req.params.slug && blogPublished(post));
      if (!post || !post.commentsEnabled) throw new StoreError("Comments are not available / মন্তব্য চালু নেই", 404);
      if (data.comments.some((comment) => comment.userId === user.id && Date.parse(comment.createdAt) > Date.now() - 30000)) throw new StoreError("Please wait before posting again / আবার মন্তব্যের আগে একটু অপেক্ষা করুন", 429);
      data.comments.push({ id: id("comment"), postId: post.id, userId: user.id, name: user.name, text: input.text, status: "pending", createdAt: new Date().toISOString() });
    });
    res.status(201).json({ message: "Your comment is awaiting moderation / মন্তব্য অনুমোদনের অপেক্ষায় আছে" });
  });
  router.post("/blog/newsletter/subscribe", commentLimit, async (req, res) => { const { email } = blogSubscribeSchema.parse(req.body); res.status(202).json(await service.subscribe(email)); });
  router.post("/blog/newsletter/confirm", commentLimit, async (req, res) => res.json(await service.confirm(rawToken.parse(req.body.token))));
  router.post("/blog/newsletter/unsubscribe", commentLimit, async (req, res) => res.json(await service.unsubscribe(rawToken.parse(req.body.token))));

  router.get("/blog/media/:id", async (req, res) => {
    const data = await service.store.snapshot(); const asset = data.assets.find((asset) => asset.id === req.params.id);
    if (!asset) throw new StoreError("Image not found", 404);
    const published = data.posts.some((post) => blogPublished(post) && [post.coverId, post.ogImageId, ...blogImageIds(post.body)].includes(asset.id));
    const user = res.locals.user as PublicUser | undefined;
    const bearer = (res.locals.permissions as string[] | undefined)?.includes("blog");
    const staff = bearer || (user && rolePermissions[user.role].includes("blog"));
    const canPublish = ["owner", "manager", "blog-editor"].includes(res.locals.role || user?.role);
    if (!published && !(staff && (canPublish || asset.ownerId === user?.id))) throw new StoreError("Image not found", 404);
    const filename = path.resolve(root, asset.filename);
    if (path.basename(asset.filename) !== asset.filename || !filename.startsWith(root + path.sep)) throw new StoreError("Image not found", 404);
    res.set({ "Content-Type": "image/webp", "Cache-Control": "private, no-store", "Content-Security-Policy": "sandbox; default-src 'none'", "X-Content-Type-Options": "nosniff" });
    res.sendFile(filename, (error) => { if (error && !res.headersSent) res.status(404).json({ error: "Image not found" }); });
  });

  router.get("/admin/blog", allow, async (_req, res) => res.set("Cache-Control", "private, no-store").json(await service.overview(actor(res))));
  router.get("/admin/blog/media/:id/preview", allow, async (req, res) => {
    const data = await service.store.snapshot(); const who = actor(res);
    const asset = data.assets.find((asset) => asset.id === req.params.id && (who.canPublish || asset.ownerId === who.id));
    if (!asset || path.basename(asset.filename) !== asset.filename) throw new StoreError("Image not found", 404);
    const bytes = await readFile(path.join(root, asset.filename));
    res.set("Cache-Control", "private, no-store").json({ dataUrl: `data:image/webp;base64,${bytes.toString("base64")}` });
  });
  router.get("/admin/blog/posts/:id", allow, async (req, res) => res.set("Cache-Control", "private, no-store").json(await service.editor(String(req.params.id), actor(res))));
  router.post("/admin/blog/posts", allow, async (req, res) => res.status(201).json({ post: await service.save(blogPostSchema.parse(req.body), actor(res)) }));
  router.put("/admin/blog/posts/:id", allow, async (req, res) => res.json({ post: await service.save(blogPostSchema.parse(req.body), actor(res), String(req.params.id)) }));

  router.post("/admin/blog/authors", allow, async (req, res) => {
    const input = blogAuthorSchema.parse(req.body); const who = actor(res);
    const author = await service.store.transaction((data) => {
      if (!who.canPublish && data.authors.some((author) => author.userId === who.id)) throw new StoreError("Edit your existing author profile", 409);
      const author = { ...input, id: id("author"), userId: who.id }; data.authors.push(author); blogAudit(data, who.id, "author.created", author.id); return author;
    }); res.status(201).json({ author });
  });
  router.put("/admin/blog/authors/:id", allow, async (req, res) => {
    const input = blogAuthorSchema.parse(req.body); const who = actor(res);
    const author = await service.store.transaction((data) => { const author = data.authors.find((author) => author.id === req.params.id); if (!author || (!who.canPublish && author.userId !== who.id)) throw new StoreError("Author not found", 404); Object.assign(author, input); blogAudit(data, who.id, "author.updated", author.id); return author; }); res.json({ author });
  });
  router.post("/admin/blog/categories", allow, editor, async (req, res) => {
    const input = blogCategorySchema.parse(req.body);
    const category = await service.store.transaction((data) => { if (data.categories.some((category) => category.slug === input.slug)) throw new StoreError("Category slug already used", 409); const category = { ...input, id: id("category") }; data.categories.push(category); blogAudit(data, actor(res).id, "category.created", category.id); return category; }); res.status(201).json({ category });
  });
  router.put("/admin/blog/categories/:id", allow, editor, async (req, res) => {
    const input = blogCategorySchema.parse(req.body);
    const category = await service.store.transaction((data) => { const category = data.categories.find((category) => category.id === req.params.id); if (!category) throw new StoreError("Category not found", 404); if (data.categories.some((other) => other.id !== category.id && other.slug === input.slug)) throw new StoreError("Category slug already used", 409); Object.assign(category, input); blogAudit(data, actor(res).id, "category.updated", category.id); return category; }); res.json({ category });
  });
  router.patch("/admin/blog/comments/:id", allow, editor, async (req, res) => {
    const status = z.enum(["approved", "rejected", "pending"]).parse(req.body.status);
    await service.store.transaction((data) => { const comment = data.comments.find((comment) => comment.id === req.params.id); if (!comment) throw new StoreError("Comment not found", 404); comment.status = status; blogAudit(data, actor(res).id, "comment.moderated", comment.id); }); res.json({ ok: true });
  });
  router.post("/admin/blog/process", allow, editor, async (_req, res) => { await service.tick(); res.json({ ok: true }); });

  router.post("/admin/blog/media", allow, upload.single("file"), async (req, res) => {
    const input = z.object({ alt: z.string().trim().min(3).max(200), caption: z.string().trim().max(300).default(""), credit: z.string().trim().max(300).default(""), rightsNote: z.string().trim().min(5).max(500), rightsConfirmed: z.literal("true") }).parse(req.body);
    if (!req.file || !["image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) throw new StoreError("Upload a JPEG, PNG or WebP image up to 8 MB");
    const original = sharp(req.file.buffer, { limitInputPixels: 24000000, failOn: "error" });
    let bytes: Buffer;
    try {
      const metadata = await original.metadata();
      if (!["jpeg", "png", "webp"].includes(metadata.format || "") || `image/${metadata.format}` !== req.file.mimetype || (metadata.pages || 1) > 1) throw new Error();
      bytes = await original.rotate().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
    } catch { throw new StoreError("Invalid image / ছবিটি সঠিক নয়"); }
    const assetId = id("blog-image"); const filename = `${assetId}.webp`;
    await mkdir(root, { recursive: true }); await writeFile(path.join(root, filename), bytes, { mode: 0o600 });
    try {
      const asset = await service.store.transaction((data) => { const { rightsConfirmed: _confirmed, ...metadata } = input; const asset = { ...metadata, id: assetId, filename, ownerId: actor(res).id, createdAt: new Date().toISOString() }; data.assets.push(asset); blogAudit(data, actor(res).id, "image.uploaded", asset.id); return asset; });
      res.status(201).json({ asset: { ...asset, url: `/api/blog/media/${asset.id}` } });
    } catch (error) { await unlink(path.join(root, filename)).catch(() => {}); throw error; }
  });
  return router;
}
