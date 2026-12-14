import type { ShopData } from "../lib/commerce-types";
import type { HomeHighlights } from "../lib/home-types";

// Only fulfilled real purchases count. Never turn sample/catalog order into a sales ranking.
export function homeHighlights(data: ShopData): HomeHighlights {
  const realProducts = new Set(data.products.filter((book) => book.sample === false).map((book) => book.id));
  const delivered = data.orders.filter((order) => order.demo === false && order.status === "delivered");
  const returned = new Map<string, number>();
  for (const entry of data.returns) if (entry.status === "received") for (const item of entry.items) {
    const key = `${entry.orderId}:${item.productId}`;
    returned.set(key, (returned.get(key) || 0) + item.quantity);
  }
  const sold = new Map<string, number>();
  const purchases = new Set<string>();
  for (const order of delivered) for (const item of order.items) {
    if (!realProducts.has(item.productId)) continue;
    if (order.userId) purchases.add(`${order.userId}:${item.productId}`);
    const quantity = Math.max(0, item.quantity - (returned.get(`${order.id}:${item.productId}`) || 0));
    sold.set(item.productId, (sold.get(item.productId) || 0) + quantity);
  }
  return {
    bestsellers: [...sold].filter(([, quantity]) => quantity > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([productId, quantity]) => ({ productId, quantity })),
    reviews: data.reviews.filter((review) => review.status === "approved" && review.verified && realProducts.has(review.productId) && purchases.has(`${review.userId}:${review.productId}`))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
      .map(({ id, productId, displayName, rating, text, createdAt }) => ({ id, productId, displayName, rating, text, createdAt })),
    giftCollections: data.collections.filter((collection) => collection.published).sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ id, slug, title, description, productIds }) => ({ id, slug, title, description, productIds: [...new Set(productIds)] }))
      .filter((collection) => collection.productIds.filter((id) => data.products.some((book) => book.id === id)).length >= 2).slice(0, 3),
  };
}
