"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ChevronDown, Package, Truck } from "lucide-react";
import { dateLabel } from "@/lib/availability";
import { bn, money } from "@/lib/catalog";
import { paymentStatusLabels, statusLabels, type Order, type Product } from "@/lib/types";
import { BookCover } from "./book-cover";
import { OrderProgress } from "./order-progress";
import styles from "./customer-account.module.css";

const filters = [
  { key: "all", label: "সব" },
  { key: "active", label: "চলমান" },
  { key: "delivered", label: "ডেলিভারি হয়েছে" },
] as const;

const orderDate = new Intl.DateTimeFormat("bn-BD", { dateStyle: "long", timeZone: "Asia/Dhaka" });
const preorderLabels = {
  "awaiting-release": "প্রকাশের অপেক্ষায়",
  ready: "পাঠানোর জন্য প্রস্তুত",
  fulfilled: "ডেলিভারি সম্পন্ন",
};

type OrderActions = {
  busy: boolean;
  onReorder: (orderId: string) => void;
  onReturn: (order: Order) => void;
};

function isActive(order: Order) {
  return order.status !== "delivered" && order.status !== "cancelled";
}

export function CustomerOrders({ orders, products, ...actions }: OrderActions & {
  orders: Order[];
  products: Product[];
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]["key"]>("all");
  const [selectedId, setSelectedId] = useState<string | null>();
  const activeOrders = orders.filter(isActive);
  const pastOrders = orders.filter((order) => !isActive(order));
  const visibleOrders = filter === "active" ? activeOrders : filter === "delivered"
    ? pastOrders.filter((order) => order.status === "delivered")
    : [...activeOrders, ...pastOrders];
  const expandedId = selectedId === undefined && filter !== "delivered" ? activeOrders[0]?.id : selectedId;
  const catalog = new Map(products.map((product) => [product.id, product]));

  return (
    <section aria-labelledby="account-orders-heading">
      <div className={styles.ordersHeading}>
        <h2 id="account-orders-heading">আপনার অর্ডার</h2>
        <Link href="/orders" className={styles.guestLink}>গেস্ট অর্ডার ট্র্যাক করুন</Link>
      </div>
      {orders.length > 0 && (
        <div className={styles.filters} role="group" aria-label="অর্ডারের অবস্থা দিয়ে ফিল্টার করুন">
          {filters.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => {
              setFilter(key);
              setSelectedId(undefined);
            }}>{label}</button>
          ))}
        </div>
      )}
      {orders.length === 0 ? (
        <div className={`panel empty-state ${styles.emptyOrders}`}>
          <Package size={35} aria-hidden="true" />
          <h3>এখনও কোনো অর্ডার নেই</h3>
          <Link href="/books" className="button">বই দেখুন</Link>
        </div>
      ) : visibleOrders.length === 0 ? (
        <p className={styles.noMatches} role="status">
          {filter === "active" ? "কোনো চলমান অর্ডার নেই।" : "ডেলিভারি হয়েছে এমন কোনো অর্ডার নেই।"}
        </p>
      ) : (
        <div className={styles.ordersList}>
          {visibleOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              catalog={catalog}
              expanded={expandedId === order.id}
              onToggle={() => setSelectedId(expandedId === order.id ? null : order.id)}
              {...actions}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function OrderCard({ order, catalog, expanded, onToggle, ...actions }: OrderActions & {
  order: Order;
  catalog: Map<string, Product>;
  expanded: boolean;
  onToggle: () => void;
}) {
  const contentId = useId();
  const created = new Date(order.createdAt);
  const validDate = !Number.isNaN(created.getTime());

  return (
    <article className={styles.orderCard}>
      <h3>
        <button className={styles.orderHeader} type="button" onClick={onToggle} aria-expanded={expanded} aria-controls={contentId}>
          <ChevronDown size={17} aria-hidden="true" className={styles.orderChevron} />
          <span className={styles.orderMeta}>
            <span className={styles.orderId}>{order.id}</span>
            {validDate && <time dateTime={order.createdAt}>{orderDate.format(created)}</time>}
          </span>
          <span className={styles.statusBadge} data-status={order.status}>
            {statusLabels[order.status]}{order.demo && " · ডেমো"}
          </span>
        </button>
      </h3>
      <div id={contentId} hidden={!expanded}>
        {expanded && <OrderContents order={order} catalog={catalog} {...actions} />}
      </div>
    </article>
  );
}

function OrderContents({ order, catalog, busy, onReorder, onReturn }: OrderActions & {
  order: Order;
  catalog: Map<string, Product>;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const detailsId = useId();
  const active = isActive(order);

  return (
    <div className={styles.orderContents}>
      <div className={styles.orderOverview}>
        <ul className={styles.items}>
          {order.items.map((item) => {
            const book = catalog.get(item.productId);

            return (
              <li key={item.productId} className={styles.item}>
                <div className={styles.itemCover} aria-hidden="true">
                  {book ? <BookCover product={book} small /> : <Package size={24} strokeWidth={1.5} />}
                </div>
                <div className={styles.itemText}>
                  <p>{item.title}</p>
                  <small>পরিমাণ {bn(item.quantity)}</small>
                  {item.preorder && <small className={styles.preorderTag}>প্রি-অর্ডার · সম্ভাব্য পাঠানো {dateLabel(item.dispatchDate || "")}</small>}
                </div>
              </li>
            );
          })}
        </ul>
        <div className={styles.paymentSummary}>
          <dl>
            <div><dt>বইয়ের দাম</dt><dd>{money(order.subtotal)}</dd></div>
            <div><dt>ডেলিভারি চার্জ</dt><dd>{money(order.delivery)}</dd></div>
            {order.coupon && <div><dt>কুপনের ছাড় · {order.coupon.code}</dt><dd>−{money(order.coupon.discountMinor / 100)}</dd></div>}
            <div className={styles.orderTotal}><dt>মোট</dt><dd>{money(order.total)}</dd></div>
          </dl>
          <p>ক্যাশ অন ডেলিভারি · {paymentStatusLabels[order.paymentStatus]}</p>
        </div>
      </div>

      <OrderProgress status={order.status} />
      {order.preorderStatus && order.preorderStatus !== "not-applicable" && (
        <p className={`notice ${styles.preorderNotice}`}>
          প্রি-অর্ডার · {preorderLabels[order.preorderStatus]}{order.fulfillmentPolicy && <><br />{order.fulfillmentPolicy}</>}
        </p>
      )}

      <div className={styles.orderActions}>
        {active ? (
          <Link href={{ pathname: "/orders", query: { id: order.id } }} className="button">
            <Truck size={19} aria-hidden="true" /> অর্ডার ট্র্যাক করুন
          </Link>
        ) : (
          <button type="button" className="button" disabled={busy} onClick={() => onReorder(order.id)}>আবার অর্ডার করুন</button>
        )}
        <button className="button button-outline" type="button" aria-expanded={showDetails} aria-controls={detailsId} onClick={() => setShowDetails(!showDetails)}>
          {showDetails ? "বিস্তারিত বন্ধ করুন" : "বিস্তারিত দেখুন"}
        </button>
        {order.status === "delivered" && (
          <button type="button" className="text-link" onClick={() => onReturn(order)}>রিটার্নের অনুরোধ</button>
        )}
      </div>
      <div id={detailsId} className={styles.orderDetails} hidden={!showDetails}>
        <h4>ডেলিভারি ঠিকানা</h4>
        <p>{order.customer.address}, {order.customer.city}</p>
        <ul>
          {order.items.map((item) => (
            <li key={item.productId}>
              <span>{item.title} × {bn(item.quantity)}</span>
              <strong>{money(item.price * item.quantity)}</strong>
            </li>
          ))}
        </ul>
        {active && (
          <button type="button" className="text-link" disabled={busy} onClick={() => onReorder(order.id)}>আবার অর্ডার করুন</button>
        )}
      </div>
    </div>
  );
}
