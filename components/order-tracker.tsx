"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, LoaderCircle, PackageSearch, Truck } from "lucide-react";
import { api } from "@/lib/api";
import { bn, money } from "@/lib/catalog";
import { paymentStatusLabels, statusLabels, type Order } from "@/lib/types";
import { useAuth } from "./auth-provider";
import { OrderProgress } from "./order-progress";

export function OrderTracker() {
  const orderId = useSearchParams().get("id")?.trim() ?? "";
  const { user, loading } = useAuth();

  return (
    <div className="container page-content tracking-page">
      <div className="page-heading">
        <span className="eyebrow">আপনার বই কোথায়</span>
        <h1>অর্ডারের খোঁজ রাখুন</h1>
      </div>
      {orderId && loading ? <p className="loading-line" role="status">অর্ডারের তথ্য লোড হচ্ছে...</p>
        : orderId && user ? <AccountOrderTracker key={`${user.id}:${orderId}`} orderId={orderId} />
        : <GuestOrderTracker key={orderId} orderId={orderId} />}
    </div>
  );
}

function AccountOrderTracker({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void api<{ order: Order }>(`/account/orders/${encodeURIComponent(orderId)}`).then(
      (result) => { if (active) setOrder(result.order); },
      (failure: Error) => { if (active) setError(failure.message); },
    );
    return () => { active = false; };
  }, [orderId]);

  if (error) return <GuestOrderTracker orderId={orderId} accountError={error} />;
  if (!order) return <p className="loading-line" role="status">অর্ডারের তথ্য লোড হচ্ছে...</p>;

  return (
    <>
      <OrderSummary order={order} />
      <div className="purchase-row"><Link className="button button-outline" href="/account">আপনার অর্ডারগুলো দেখুন</Link></div>
    </>
  );
}

function GuestOrderTracker({ orderId, accountError }: { orderId: string; accountError?: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setOrder(null);
    setBusy(true);
    const data = new FormData(event.currentTarget);
    try {
      const result = await api<{ order: Order }>("/orders/lookup", {
        method: "POST",
        body: JSON.stringify({ orderId: data.get("orderId"), phone: data.get("phone") }),
      });
      setOrder(result.order);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tracking-layout">
      <form className="panel tracking-form" onSubmit={submit}>
        <PackageSearch size={34} aria-hidden="true" />
        <h2>আপনার অর্ডার খুঁজুন</h2>
        {accountError && !order && <p className="notice" role="status">{accountError} গেস্ট অর্ডার হলে অর্ডারে দেওয়া মোবাইল নম্বর ব্যবহার করুন।</p>}
        <label>অর্ডার নম্বর<input name="orderId" required defaultValue={orderId} placeholder="NOOR-..." maxLength={60} /></label>
        <label>মোবাইল নম্বর<input name="phone" type="tel" required placeholder="01XXXXXXXXX" maxLength={20} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button full-width" disabled={busy}>
          {busy ? <LoaderCircle className="spin" size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
          {busy ? "খোঁজা হচ্ছে..." : "অর্ডার দেখুন"}
        </button>
      </form>
      {order ? <OrderSummary order={order} /> : (
        <div className="tracking-illustration">
          <div><PackageSearch size={75} strokeWidth={1} aria-hidden="true" /></div>
          <h2>অর্ডার থেকে আপনার দোরগোড়ায়</h2>
          <p>অর্ডার নম্বর ও অর্ডারে দেওয়া মোবাইল নম্বর দিয়ে অগ্রগতি দেখুন।</p>
        </div>
      )}
    </div>
  );
}

function OrderSummary({ order }: { order: Order }) {
  return (
    <section className="panel tracked-order">
      <div className="order-status">
        <Truck size={28} aria-hidden="true" />
        <div>
          <span className="eyebrow">{order.demo ? "ডেমো অর্ডার" : "অর্ডারের অবস্থা"}</span>
          <h2>{statusLabels[order.status]}</h2>
        </div>
      </div>
      <p className="order-id">{order.id}</p>
      <p className="muted small">{new Date(order.createdAt).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka" })}</p>
      <OrderProgress status={order.status} />
      {order.demo && <p className="notice">এটি পরীক্ষামূলক অর্ডার। ডেলিভারি করা হবে না।</p>}
      <div className="checkout-line-items">
        {order.items.map((item) => (
          <div key={item.productId}>
            <span>{item.title} × {bn(item.quantity)}</span>
            <strong>{money(item.price * item.quantity)}</strong>
          </div>
        ))}
      </div>
      <div className="summary-row"><span>ডেলিভারি</span><strong>{money(order.delivery)}</strong></div>
      {order.coupon && <div className="summary-row"><span>কুপনের ছাড় · {order.coupon.code}</span><strong>−{money(order.coupon.discountMinor / 100)}</strong></div>}
      <div className="summary-total"><span>সর্বমোট</span><strong>{money(order.total)}</strong></div>
      <p>ক্যাশ অন ডেলিভারি · {paymentStatusLabels[order.paymentStatus]}</p>
      {order.preorderStatus === "awaiting-release" && <p className="notice">প্রি-অর্ডার প্রকাশের অপেক্ষায়। {order.fulfillmentPolicy}</p>}
      <p className="muted small">ডেলিভারি ঠিকানা: {order.customer.address}, {order.customer.city}</p>
    </section>
  );
}
