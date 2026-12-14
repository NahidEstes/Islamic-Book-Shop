export type BlogStatus = "draft" | "scheduled" | "published" | "archived";
export type BlogAuthor = { id: string; userId?: string; name: string; bio: string };
export type BlogCategory = { id: string; slug: string; name: string; description: string };
export type BlogAsset = { id: string; ownerId: string; filename: string; alt: string; caption: string; credit: string; rightsNote: string; createdAt: string };
export type BlogPost = {
  id: string; ownerId: string; slug: string; previousSlugs: string[]; title: string; excerpt: string; body: string;
  authorId: string; categoryId: string; tags: string[]; relatedBookIds: string[]; coverId?: string; ogImageId?: string;
  status: BlogStatus; featured: boolean; sample: boolean; commentsEnabled: boolean; notifySubscribers: boolean;
  seoTitle: string; seoDescription: string; revision: number; createdAt: string; updatedAt: string; publishedAt?: string; newsletterQueuedAt?: string;
};
export type BlogComment = { id: string; postId: string; userId: string; name: string; text: string; status: "pending" | "approved" | "rejected"; createdAt: string };
export type BlogSubscriber = { id: string; email: string; status: "pending" | "active" | "unsubscribed"; tokenHash?: string; expiresAt?: string; unsubscribeHashes: string[]; consentAt: string; confirmedAt?: string };
export type BlogMail = { id: string; subscriberId: string; postId?: string; kind: "confirmation" | "newsletter"; subject: string; text: string; status: "pending" | "sending" | "sent" | "failed"; attempts: number; nextAttemptAt: string; leaseUntil?: string; expiresAt?: string };
export type BlogAudit = { id: string; actor: string; action: string; target: string; at: string };
export type BlogData = { posts: BlogPost[]; categories: BlogCategory[]; authors: BlogAuthor[]; assets: BlogAsset[]; comments: BlogComment[]; subscribers: BlogSubscriber[]; mail: BlogMail[]; audit: BlogAudit[] };
export type BlogActor = { id: string; name: string; canPublish: boolean };
export type PublicBlogImage = Pick<BlogAsset, "id" | "alt" | "caption" | "credit"> & { url: string };
export type PublicBlogPost = Pick<BlogPost, "id" | "slug" | "title" | "excerpt" | "tags" | "featured" | "sample" | "publishedAt" | "updatedAt" | "commentsEnabled" | "seoTitle" | "seoDescription"> & {
  author: BlogAuthor; category: BlogCategory; cover?: PublicBlogImage; ogImage?: PublicBlogImage; readingMinutes: number;
};
export type BlogListing = { posts: PublicBlogPost[]; featured: PublicBlogPost | null; total: number; page: number; pages: number; categories: BlogCategory[]; tags: string[]; authors: BlogAuthor[] };
export type BlogDetail = { post: PublicBlogPost & { body: string }; relatedPosts: PublicBlogPost[]; books: import("./types").Product[] };
