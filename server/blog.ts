import { createHash, randomBytes } from "node:crypto";
import type { z } from "zod";
import type { BlogActor, BlogAsset, BlogData, BlogDetail, BlogListing, BlogPost, PublicBlogImage, PublicBlogPost } from "../lib/blog-types";
import { blogImageIds, type blogPostSchema, type blogListSchema } from "../lib/blog-validation";
import { publicProduct } from "../lib/stock-cost";
import { BlogStore } from "./blog-store";
import { id, StoreError, type Store } from "./store";
import type { EnvelopeMailer } from "./mail";

const now = () => new Date().toISOString();
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const token = () => randomBytes(32).toString("hex");
export const blogPublished = (post: BlogPost) => post.status === "published" && Boolean(post.publishedAt) && Date.parse(post.publishedAt!) <= Date.now();
export function blogAudit(data: BlogData, actor: string, action: string, target: string) {
  data.audit.push({ id: id("blog-audit"), actor, action, target, at: now() });
}
function ownPost(data: BlogData, postId: string, actor: BlogActor, editing = false) {
  const post = data.posts.find((post) => post.id === postId);
  if (!post) throw new StoreError("Blog post not found / লেখাটি পাওয়া যায়নি", 404);
  if (!actor.canPublish && (post.ownerId !== actor.id || (editing && post.status !== "draft"))) throw new StoreError("You do not have permission to edit this post / সম্পাদনার অনুমতি নেই", 403);
  return post;
}
const image = (asset?: BlogAsset): PublicBlogImage | undefined => asset ? { id: asset.id, url: `/api/blog/media/${asset.id}`, alt: asset.alt, caption: asset.caption, credit: asset.credit } : undefined;
function publicPost(data: BlogData, post: BlogPost): PublicBlogPost {
  const author = data.authors.find((item) => item.id === post.authorId)!;
  const { id: authorId, name, bio } = author;
  return { id: post.id, title: post.title, slug: post.slug, excerpt: post.excerpt, tags: post.tags, featured: post.featured, sample: post.sample, publishedAt: post.publishedAt, updatedAt: post.updatedAt,
    seoTitle: post.seoTitle, seoDescription: post.seoDescription, commentsEnabled: post.commentsEnabled,
    author: { id: authorId, name, bio }, category: data.categories.find((item) => item.id === post.categoryId)!,
    cover: image(data.assets.find((item) => item.id === post.coverId)), ogImage: image(data.assets.find((item) => item.id === post.ogImageId)),
    readingMinutes: Math.max(1, Math.ceil(post.body.split(/\s+/).length / 180)) };
}

export class BlogService {
  constructor(readonly store: BlogStore, private shop: Store, readonly mailer: EnvelopeMailer, private appUrl: string) {}

  async listing(input: z.infer<typeof blogListSchema>): Promise<BlogListing> {
    const data = await this.store.snapshot();
    const all = data.posts.filter(blogPublished).sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!));
    const needle = input.q.trim().toLocaleLowerCase();
    const saved = input.saved !== undefined ? new Set(input.saved.split(",").filter(Boolean)) : null;
    const visible = all.filter((post) => (!saved || saved.has(post.id)) && (!needle || `${post.title} ${post.excerpt} ${post.tags.join(" ")}`.toLocaleLowerCase().includes(needle))
      && (!input.category || data.categories.find((category) => category.id === post.categoryId)?.slug === input.category)
      && (!input.tag || post.tags.includes(input.tag)) && (!input.author || post.authorId === input.author));
    const pages = Math.max(1, Math.ceil(visible.length / 9));
    const publicIds = new Set(all.map((post) => post.authorId));
    return { posts: visible.slice((input.page - 1) * 9, input.page * 9).map((post) => publicPost(data, post)),
      featured: !needle && !input.category && !input.tag && !input.author && !saved && input.page === 1 ? (() => { const featured = all.find((post) => post.featured); return featured ? publicPost(data, featured) : null; })() : null,
      total: visible.length, page: input.page, pages, categories: data.categories, tags: [...new Set(all.flatMap((post) => post.tags))],
      authors: data.authors.filter((author) => publicIds.has(author.id)).map(({ id, name, bio }) => ({ id, name, bio })) };
  }

  async detail(slug: string): Promise<BlogDetail | { redirect: string }> {
    const data = await this.store.snapshot();
    const post = data.posts.find((post) => post.slug === slug && blogPublished(post));
    if (!post) {
      const previous = data.posts.find((post) => blogPublished(post) && post.previousSlugs.includes(slug));
      if (previous) return { redirect: previous.slug };
      throw new StoreError("Blog post not found / লেখাটি পাওয়া যায়নি", 404);
    }
    const products = await this.shop.products();
    return { post: { ...publicPost(data, post), body: post.body }, relatedPosts: data.posts.filter((other) => other.id !== post.id && blogPublished(other) && (other.categoryId === post.categoryId || other.tags.some((tag) => post.tags.includes(tag)))).slice(0, 3).map((other) => publicPost(data, other)),
      books: post.relatedBookIds.flatMap((bookId) => { const book = products.find((book) => book.id === bookId); return book ? [publicProduct(book)] : []; }) };
  }

  async overview(actor: BlogActor) {
    const data = await this.store.snapshot();
    const posts = data.posts.filter((post) => actor.canPublish || post.ownerId === actor.id);
    const ids = new Set(posts.map((post) => post.id));
    return { posts: posts.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), categories: data.categories,
      authors: data.authors.filter((author) => actor.canPublish || author.userId === actor.id),
      comments: data.comments.filter((comment) => actor.canPublish || ids.has(comment.postId)),
      audit: data.audit.filter((entry) => actor.canPublish || entry.actor === actor.id).slice(-80).reverse(),
      canPublish: actor.canPublish, emailAvailable: this.mailer.available, storage: "local-json", subscriberCount: actor.canPublish ? data.subscribers.filter((subscriber) => subscriber.status === "active").length : null,
      mail: actor.canPublish ? { pending: data.mail.filter((mail) => ["pending", "sending"].includes(mail.status)).length, sent: data.mail.filter((mail) => mail.status === "sent").length, failed: data.mail.filter((mail) => mail.status === "failed").length } : null };
  }

  async editor(postId: string, actor: BlogActor) {
    const data = await this.store.snapshot(); const post = ownPost(data, postId, actor);
    return { post, assets: data.assets.filter((asset) => actor.canPublish || asset.ownerId === actor.id), canPublish: actor.canPublish, canEdit: actor.canPublish || post.status === "draft" };
  }

  async save(input: z.infer<typeof blogPostSchema>, actor: BlogActor, postId?: string) {
    const books = new Set((await this.shop.products()).map((book) => book.id));
    if (input.relatedBookIds.some((bookId) => !books.has(bookId))) throw new StoreError("A related book was not found / সম্পর্কিত বই পাওয়া যায়নি");
    return this.store.transaction((data) => {
      const old = postId ? ownPost(data, postId, actor, true) : null;
      if (old && old.revision !== input.revision) throw new StoreError("This post changed. Reload before saving / লেখাটি বদলেছে, আবার লোড করুন", 409);
      if (!actor.canPublish && (input.status !== "draft" || input.featured || input.notifySubscribers)) throw new StoreError("Only an editor can publish or schedule posts / প্রকাশের জন্য সম্পাদকের অনুমতি প্রয়োজন", 403);
      if (data.posts.some((post) => post.id !== old?.id && (post.slug === input.slug || post.previousSlugs.includes(input.slug)))) throw new StoreError("This blog URL is already used / এই লিংক আগে ব্যবহার হয়েছে", 409);
      if (!data.categories.some((category) => category.id === input.categoryId)) throw new StoreError("Select a blog category / বিভাগ নির্বাচন করুন");
      const author = data.authors.find((author) => author.id === input.authorId);
      if (!author || (!actor.canPublish && author.userId !== actor.id)) throw new StoreError("Select an authorized author / অনুমোদিত লেখক নির্বাচন করুন", 403);
      const attachments = [input.coverId, input.ogImageId, ...blogImageIds(input.body)].filter(Boolean);
      if (attachments.some((assetId) => !data.assets.some((asset) => asset.id === assetId && (actor.canPublish || asset.ownerId === actor.id)))) throw new StoreError("A blog image is missing or not authorized / ছবির অনুমতি পাওয়া যায়নি");
      if (input.status === "scheduled" && (!input.publishedAt || Date.parse(input.publishedAt) <= Date.now())) throw new StoreError("Choose a future publication time / ভবিষ্যতের প্রকাশের সময় দিন");
      if (input.status === "published" && input.publishedAt && Date.parse(input.publishedAt) > Date.now()) throw new StoreError("Use Scheduled for a future publication / ভবিষ্যতের জন্য Scheduled নির্বাচন করুন");
      const post: BlogPost = { ...input, id: old?.id || id("post"), ownerId: old?.ownerId || actor.id,
        previousSlugs: old ? [...new Set([...old.previousSlugs, ...(old.slug !== input.slug ? [old.slug] : [])])].filter((slug) => slug !== input.slug) : [],
        revision: (old?.revision ?? 0) + 1, createdAt: old?.createdAt || now(), updatedAt: now(),
        publishedAt: input.status === "draft" ? undefined : input.publishedAt || old?.publishedAt || now(), newsletterQueuedAt: old?.newsletterQueuedAt };
      if (old) data.posts[data.posts.indexOf(old)] = post; else data.posts.push(post);
      this.queueNewsletter(data, post);
      blogAudit(data, actor.id, old ? "post.updated" : "post.created", post.id);
      return post;
    });
  }

  private queueNewsletter(data: BlogData, post: BlogPost) {
    if (!blogPublished(post) || !post.notifySubscribers || post.newsletterQueuedAt) return;
    for (const subscriber of data.subscribers.filter((subscriber) => subscriber.status === "active")) {
      const unsubscribe = token(); subscriber.unsubscribeHashes.push(hash(unsubscribe));
      data.mail.push({ id: `${post.id}-${subscriber.id}`, subscriberId: subscriber.id, postId: post.id, kind: "newsletter", subject: post.title,
        text: `${post.excerpt}\n\n${this.appUrl}/blog/${post.slug}\n\nUnsubscribe / বন্ধ করুন: ${this.appUrl}/blog/newsletter?unsubscribe=${unsubscribe}`, status: "pending", attempts: 0, nextAttemptAt: now() });
    }
    post.newsletterQueuedAt = now();
  }

  async subscribe(email: string) {
    if (!this.mailer.available) throw new StoreError("Email service is not connected. Subscription is not active / ইমেইল সেবা যুক্ত নেই; সাবস্ক্রিপশন চালু হয়নি", 503);
    await this.store.transaction((data) => {
      let subscriber = data.subscribers.find((subscriber) => subscriber.email === email);
      if (subscriber?.status === "active" || (subscriber?.status === "pending" && Date.parse(subscriber.consentAt) > Date.now() - 60000)) return;
      const raw = token(); const expiresAt = new Date(Date.now() + 24 * 3600000).toISOString();
      if (!subscriber) { subscriber = { id: id("subscriber"), email, status: "pending", consentAt: now(), unsubscribeHashes: [] }; data.subscribers.push(subscriber); }
      Object.assign(subscriber, { status: "pending", consentAt: now(), tokenHash: hash(raw), expiresAt });
      data.mail.push({ id: id("blog-mail"), subscriberId: subscriber.id, kind: "confirmation", subject: "Confirm your Noor Bookshop newsletter / সাবস্ক্রিপশন নিশ্চিত করুন",
        text: `Confirm / নিশ্চিত করুন: ${this.appUrl}/blog/newsletter?confirm=${raw}\nThis link expires in 24 hours. Ignore this email if you did not request it.`, status: "pending", attempts: 0, nextAttemptAt: now(), expiresAt });
    });
    return { message: "If needed, a confirmation email has been queued / প্রয়োজন হলে নিশ্চিতকরণের ইমেইল কিউতে রাখা হয়েছে" };
  }

  confirm(raw: string) {
    return this.store.transaction((data) => {
      const subscriber = data.subscribers.find((subscriber) => subscriber.status === "pending" && subscriber.tokenHash === hash(raw) && Date.parse(subscriber.expiresAt || "") > Date.now());
      if (!subscriber) throw new StoreError("This confirmation link is invalid or expired / লিংকটি অকার্যকর বা মেয়াদ শেষ", 400);
      subscriber.status = "active"; subscriber.confirmedAt = now(); delete subscriber.tokenHash; delete subscriber.expiresAt;
      return { ok: true };
    });
  }

  unsubscribe(raw: string) {
    return this.store.transaction((data) => {
      const subscriber = data.subscribers.find((subscriber) => subscriber.unsubscribeHashes.includes(hash(raw)));
      if (!subscriber) throw new StoreError("Invalid unsubscribe link / লিংকটি অকার্যকর", 400);
      subscriber.status = "unsubscribed"; delete subscriber.tokenHash; delete subscriber.expiresAt;
      for (const mail of data.mail) if (mail.subscriberId === subscriber.id && mail.status !== "sent") { mail.status = "failed"; mail.text = "Unsubscribed"; }
      return { ok: true };
    });
  }

  async tick() {
    await this.store.transaction((data) => {
      for (const mail of data.mail) if (mail.status === "sending" && mail.attempts >= 5 && Date.parse(mail.leaseUntil || "") <= Date.now()) {
        mail.status = "failed"; delete mail.leaseUntil;
      }
      for (const mail of data.mail) if (mail.kind === "confirmation" && mail.status !== "sent" && mail.expiresAt && Date.parse(mail.expiresAt) <= Date.now()) {
        mail.status = "failed"; mail.text = "Expired confirmation link"; delete mail.leaseUntil;
      }
      for (const post of data.posts) if (post.status === "scheduled" && Date.parse(post.publishedAt || "") <= Date.now()) {
        post.status = "published"; post.revision++; post.updatedAt = now(); this.queueNewsletter(data, post); blogAudit(data, "scheduler", "post.published", post.id);
      }
    });
    if (!this.mailer.available) return;
    for (let i = 0; i < 15; i++) {
      const claim = await this.store.transaction((data) => {
        const mail = data.mail.find((mail) => mail.attempts < 5 && ((mail.status === "pending" && Date.parse(mail.nextAttemptAt) <= Date.now()) || (mail.status === "sending" && Date.parse(mail.leaseUntil || "") <= Date.now())));
        if (!mail) return null;
        const subscriber = data.subscribers.find((subscriber) => subscriber.id === mail.subscriberId);
        const post = mail.postId && data.posts.find((post) => post.id === mail.postId);
        const confirmationToken = mail.kind === "confirmation" ? /[?&]confirm=([a-f0-9]{64})/.exec(mail.text)?.[1] : undefined;
        if (!subscriber || subscriber.status === "unsubscribed" || (mail.kind === "confirmation" && (subscriber.status !== "pending" || Date.parse(mail.expiresAt || "") <= Date.now() || !confirmationToken || hash(confirmationToken) !== subscriber.tokenHash)) || (mail.kind === "newsletter" && (subscriber.status !== "active" || !post || !blogPublished(post)))) {
          mail.status = "failed"; mail.text = "Message no longer eligible"; return { skip: true as const };
        }
        mail.status = "sending"; mail.attempts++; mail.leaseUntil = new Date(Date.now() + 120000).toISOString();
        return { ...structuredClone(mail), to: subscriber.email, skip: false as const };
      });
      if (!claim) break;
      if (claim.skip) continue;
      let sent = false; try { await this.mailer.send(claim); sent = true; } catch { /* Retry without exposing recipient or secret links. */ }
      await this.store.transaction((data) => {
        const mail = data.mail.find((mail) => mail.id === claim.id);
        if (!mail || mail.status !== "sending" || mail.leaseUntil !== claim.leaseUntil) return;
        mail.status = sent ? "sent" : mail.attempts >= 5 ? "failed" : "pending";
        mail.nextAttemptAt = new Date(Date.now() + 60000 * 2 ** mail.attempts).toISOString(); delete mail.leaseUntil;
        if (sent) mail.text = "Accepted by email provider; links removed.";
      });
    }
  }
}
