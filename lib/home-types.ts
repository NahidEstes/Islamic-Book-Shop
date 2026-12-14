import type { Collection } from "./commerce-types";
import type { PublicBlogPost } from "./blog-types";
import type { HomeSettings } from "./home-settings";

export type HomeHighlights = {
  bestsellers: { productId: string; quantity: number }[];
  reviews: { id: string; productId: string; displayName: string; rating: number; text: string; createdAt: string }[];
  giftCollections: Pick<Collection, "id" | "slug" | "title" | "description" | "productIds">[];
};
export type HomeData = HomeHighlights & { articles: PublicBlogPost[]; blogAvailable: boolean; settings?: HomeSettings };
