"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Bell, BookOpen, LogOut, MapPin, Package, ShieldCheck, UserRound } from "lucide-react";
import { api } from "@/lib/api";
import { adminReturnTo } from "@/lib/admin-routes";
import { bn, money } from "@/lib/catalog";
import type { Order, Product } from "@/lib/types";
import type { AccountData, SavedAddress } from "@/lib/commerce-types";
import { useAuth } from "./auth-provider";
import { CustomerOrders } from "./customer-orders";
import styles from "./customer-account.module.css";
import { useStore } from "./store-provider";


const returnLabels = { requested: "অনুরোধ জমা হয়েছে", approved: "অনুমোদিত", rejected: "গৃহীত হয়নি", received: "ফেরত বই পাওয়া গেছে", withdrawn: "প্রত্যাহার করা হয়েছে" };
export function CustomerAccount() {
  const { user, loading, refreshAuth, logout } = useAuth(); const { notify, addItems, readOnly, products } = useStore(); const router = useRouter();
  const next = adminReturnTo(useSearchParams().get("next"));
  const returningToAdmin = Boolean(next && user && user.role !== "customer");
  const [mode, setMode] = useState("login"); const [tab, setTab] = useState("orders"); const [data, setData] = useState<AccountData | null>(null); const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false); const [address, setAddress] = useState<SavedAddress | null>(null); const [returnOrder, setReturnOrder] = useState<Order | null>(null);
  async function load() { setData(await api<AccountData>("/account")); }
  useEffect(() => { if (user && !returningToAdmin) void load().catch((e) => setError(e.message)); else setData(null); }, [user?.id, returningToAdmin]);
  useEffect(() => { if (returningToAdmin && next) router.replace(next); }, [returningToAdmin, next, router]);
  async function action(fn: () => Promise<unknown>, success?: string) { setBusy(true); setError(""); try { await fn(); await Promise.all([load(), refreshAuth()]); if (success) notify(success); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(""); setMessage(""); setBusy(true); const f = new FormData(e.currentTarget);
    try {
      if (mode === "forgot") { const r = await api<{ message: string }>("/auth/forgot", { method: "POST", body: JSON.stringify({ email: f.get("email") }) }); setMessage(r.message); }
      else { await api(`/auth/${mode}`, { method: "POST", body: JSON.stringify({ name: f.get("name"), email: f.get("email"), password: f.get("password") }) }); await refreshAuth(); }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  if (readOnly) return <div className="container page-content empty-state"><BookOpen size={42} /><h1>নমুনা বইয়ের ডেমো</h1><p>এই মোডে অ্যাকাউন্ট তৈরি বা তথ্য সংরক্ষণ চালু নেই। বই, সার্চ ও কার্ট পরীক্ষা করতে পারবেন।</p><Link className="button" href="/books">বই দেখুন</Link></div>;
  if (loading || returningToAdmin) return <div className="container loading-line">অ্যাকাউন্ট লোড হচ্ছে...</div>;
  if (!user) return <div className="container page-content account-entry"><div className="account-welcome"><BookOpen size={55} strokeWidth={1} /><span className="eyebrow">পাঠের যাত্রায় আপনার নিজস্ব জায়গা</span><h1>স্বাগতম, প্রিয় পাঠক</h1><p>অর্ডারের ইতিহাস, সংরক্ষিত ঠিকানা, বইয়ের খবর ও আপনার মতামত—সব এক জায়গায়।</p><Link href="/orders" className="text-link">গেস্ট অর্ডার ট্র্যাক করুন →</Link></div><form className="panel account-login" onSubmit={signIn} key={mode}><div className="account-mode"><button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>লগইন</button><button type="button" className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setError(""); }}>নিবন্ধন</button></div><h2>{mode === "forgot" ? "পাসওয়ার্ড পুনরুদ্ধার" : mode === "register" ? "পাঠকের অ্যাকাউন্ট তৈরি করুন" : "আপনার অ্যাকাউন্টে প্রবেশ করুন"}</h2>{mode === "register" && <label>নাম<input name="name" autoComplete="name" required minLength={2} maxLength={100} /></label>}<label>ইমেইল<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>{mode !== "forgot" && <label>পাসওয়ার্ড<input name="password" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} required minLength={mode === "register" ? 12 : 1} maxLength={128} />{mode === "register" && <small>কমপক্ষে ১২ অক্ষর ব্যবহার করুন।</small>}</label>}{error && <div className="form-error" role="alert">{error}</div>}{message && <p className="notice" role="status">{message}</p>}<button className="button full-width" disabled={busy}>{busy ? "অপেক্ষা করুন..." : mode === "forgot" ? "পুনরুদ্ধারের লিংক চাই" : mode === "register" ? "অ্যাকাউন্ট তৈরি করুন" : "লগইন করুন"}</button>{mode === "login" && <button type="button" className="text-link forgot-link" onClick={() => { setMode("forgot"); setError(""); }}>পাসওয়ার্ড ভুলে গেছেন?</button>}<p className="muted small">অ্যাকাউন্ট ছাড়াও বই কেনা যাবে।</p></form></div>;
  const tabs = [["orders", "অর্ডার", Package], ["addresses", "ঠিকানা", MapPin], ["notifications", "বইয়ের খবর", Bell], ["returns", "রিটার্ন", Package], ["profile", "প্রোফাইল", UserRound]] as const;
  function reorder(orderId: string) {
    void action(async () => {
      const result = await api<{ items: { productId: string; quantity: number }[]; products: Product[] }>(`/account/orders/${orderId}/reorder`, { method: "POST", body: "{}" });
      addItems(result.items, result.products);
      router.push("/cart");
    });
  }

  const unreadCount = data?.notifications.filter((notification) => !notification.read).length ?? 0;

  return (
    <div className={`container page-content ${styles.account}`}>
      <header className={styles.accountHeader}>
        <h1>আসসালামু আলাইকুম, {user.name}</h1>
        <button type="button" className="button button-outline" onClick={() => void logout().catch((e) => setError(e.message))}>
          <LogOut size={17} aria-hidden="true" /> লগআউট
        </button>
      </header>
      {user.role !== "customer" && <Link href="/admin" className="notice"><ShieldCheck size={18} /> স্টোর পরিচালনা প্যানেলে যান →</Link>}
      <div className={styles.accountLayout}>
        <nav className={styles.accountNav} aria-label="অ্যাকাউন্ট মেনু">
          {tabs.map(([key, label, Icon]) => (
            <button key={key} type="button" aria-current={tab === key ? "true" : undefined} onClick={() => { setTab(key); setError(""); }}>
              <Icon size={18} aria-hidden="true" /> {label}
              {key === "notifications" && unreadCount > 0 && <span aria-label={`${bn(unreadCount)}টি অপঠিত`}>{bn(unreadCount)}</span>}
            </button>
          ))}
        </nav>
        <div className={`account-body ${styles.accountBody}`}>
          {error && <div className="form-error" role="alert">{error}</div>}
          {!data ? <p>তথ্য লোড হচ্ছে... <button className="text-link" onClick={() => void load().catch((e) => setError(e.message))}>আবার চেষ্টা করুন</button></p> : <>
            {tab === "orders" && (
              <CustomerOrders
                orders={data.orders}
                products={products}
                busy={busy}
                onReorder={reorder}
                onReturn={(order) => { setReturnOrder(order); setTab("returns"); }}
              />
            )}
  {tab === "addresses" && <><h2>সংরক্ষিত ঠিকানা</h2><div className="address-grid">{data.user.addresses.map((a) => <article className="panel" key={a.id}><h3>{a.label}</h3><p>{a.name} · {a.phone}</p><p>{a.address}, {a.city}</p><div className="purchase-row"><button className="text-link" onClick={() => setAddress(a)}>সম্পাদনা</button><button className="text-link" disabled={busy} onClick={() => void action(() => api(`/account/addresses/${a.id}`, { method: "DELETE" }), "ঠিকানা সরানো হয়েছে")}>সরান</button></div></article>)}</div><form className="panel address-form" key={address?.id || "new"} onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); void action(async () => { await api("/account/addresses", { method: "PUT", body: JSON.stringify({ id: address?.id, label: f.get("label"), name: f.get("name"), phone: f.get("phone"), address: f.get("address"), city: f.get("city"), zone: f.get("zone") }) }); setAddress(null); form.reset(); }, "ঠিকানা সংরক্ষণ হয়েছে"); }}><h3>{address ? "ঠিকানা সম্পাদনা" : "নতুন ঠিকানা"}</h3><div className="form-grid"><label>পরিচিতি<input name="label" defaultValue={address?.label} required placeholder="বাসা / অফিস" maxLength={60} /></label><label>প্রাপকের নাম<input name="name" defaultValue={address?.name || user.name} required minLength={2} maxLength={100} /></label><label>মোবাইল<input name="phone" type="tel" defaultValue={address?.phone} required /></label><label>শহর / জেলা<input name="city" defaultValue={address?.city} required /></label><label className="field-wide">ঠিকানা<textarea name="address" defaultValue={address?.address} required minLength={10} maxLength={600} /></label><label>এলাকা<select name="zone" defaultValue={address?.zone || "dhaka"}><option value="dhaka">ঢাকা শহর</option><option value="outside">ঢাকার বাইরে</option></select></label></div><div className="purchase-row"><button className="button" disabled={busy}>ঠিকানা সংরক্ষণ</button>{address && <button className="text-link" type="button" onClick={() => setAddress(null)}>নতুন ঠিকানা লিখুন</button>}</div></form></>}
  {tab === "notifications" && <><h2>আপনার বইয়ের খবর</h2><p className="muted small">ইমেইলের জন্য ঠিকানা যাচাই ও স্টোরের ইমেইল সেবা চালু থাকা প্রয়োজন।</p>{!data.notifications.length && <p className="panel muted">এখনও কোনো নতুন খবর নেই।</p>}{data.notifications.map((n) => <article className={`panel notification-card ${n.read ? "" : "unread"}`} key={n.id}><p>{n.message}</p><div className="purchase-row"><Link href={n.href} className="text-link">বিস্তারিত দেখুন →</Link>{!n.read && <button className="text-link" disabled={busy} onClick={() => void action(() => api(`/account/notifications/${n.id}`, { method: "PATCH", body: "{}" }))}>পড়া হয়েছে</button>}</div></article>)}<h3>স্টক অ্যালার্ট</h3>{data.subscriptions.filter((s) => s.active).map((s) => <div className="panel subscription-row" key={s.id}><span>বইয়ের পরিচয়: {s.productId}</span><button className="text-link" disabled={busy} onClick={() => void action(() => api(`/account/subscriptions/${s.productId}`, { method: "PUT", body: JSON.stringify({ active: false }) }), "অ্যালার্ট বন্ধ হয়েছে")}>বন্ধ করুন</button></div>)}</>}
  {tab === "returns" && <><h2>রিটার্নের অনুরোধ</h2>{returnOrder && <form className="panel return-form" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const items = returnOrder.items.map((i) => ({ productId: i.productId, quantity: Number(f.get(i.productId) || 0) })).filter((i) => i.quantity > 0); void action(async () => { await api("/account/returns", { method: "POST", body: JSON.stringify({ orderId: returnOrder.id, reason: f.get("reason"), items }) }); setReturnOrder(null); }, "রিটার্নের অনুরোধ জমা হয়েছে"); }}><h3>অর্ডার {returnOrder.id}</h3>{returnOrder.items.map((i) => <label key={i.productId}>{i.title} — ফেরতের পরিমাণ<input name={i.productId} type="number" min={0} max={i.quantity} defaultValue={0} /></label>)}<label>কারণ<textarea name="reason" required minLength={10} maxLength={1500} /></label><div className="purchase-row"><button className="button" disabled={busy}>অনুরোধ জমা দিন</button><button type="button" className="text-link" onClick={() => setReturnOrder(null)}>বন্ধ করুন</button></div></form>}{!returnOrder && <p className="muted small">ডেলিভারি সম্পন্ন অর্ডারের পাশে রিটার্নের বাটন পাবেন।</p>}{data.returns.map((r) => <article className="panel account-order" key={r.id}><strong className="order-id">{r.id}</strong><p>{returnLabels[r.status]}</p><p>{r.reason}</p>{r.note && <p className="notice">স্টোরের মন্তব্য: {r.note}</p>}{data.refunds.filter((f) => f.returnId === r.id).map((f) => <p className="notice" key={f.id}>রিফান্ড {money(f.amount)} — {f.status === "completed" ? "বাস্তবে ফেরত দেওয়া হয়েছে" : f.status === "pending" ? "অপেক্ষমাণ; এখনও ফেরত দেওয়া হয়নি" : "অনুরোধ বাতিল"}</p>)}{r.status === "requested" && <button className="text-link" disabled={busy} onClick={() => void action(() => api(`/account/returns/${r.id}/withdraw`, { method: "PATCH", body: "{}" }), "অনুরোধ প্রত্যাহার হয়েছে")}>অনুরোধ প্রত্যাহার</button>}</article>)}</>}
  {tab === "profile" && <><h2>আপনার প্রোফাইল</h2><form className="panel profile-form" onSubmit={(e) => { e.preventDefault(); const name = new FormData(e.currentTarget).get("name"); void action(() => api("/account", { method: "PATCH", body: JSON.stringify({ name }) }), "নাম আপডেট হয়েছে"); }}><label>নাম<input name="name" defaultValue={user.name} minLength={2} maxLength={100} required /></label><p className="muted small">ইমেইল: {user.email} · {user.emailVerified ? "যাচাইকৃত" : "এখনও যাচাই হয়নি"}</p><div className="purchase-row"><button className="button" disabled={busy}>সংরক্ষণ করুন</button>{!user.emailVerified && <button type="button" className="text-link" disabled={busy} onClick={() => void action(async () => { const r = await api<{ deliveryAvailable: boolean }>("/auth/send-verification", { method: "POST", body: "{}" }); notify(r.deliveryAvailable ? "যাচাইয়ের ইমেইল পাঠানোর কিউতে রাখা হয়েছে" : "ইমেইল সেবা এখনও সংযুক্ত নয়"); })}>ইমেইল যাচাই করুন</button>}</div></form><form className="panel profile-form" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); setError(""); void api("/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword: f.get("currentPassword"), password: f.get("password") }) }).then(async () => { await refreshAuth(); notify("পাসওয়ার্ড পরিবর্তিত হয়েছে। আবার লগইন করুন।"); }).catch((e) => setError(e.message)).finally(() => setBusy(false)); }}><h3>পাসওয়ার্ড পরিবর্তন</h3><label>বর্তমান পাসওয়ার্ড<input type="password" name="currentPassword" autoComplete="current-password" required /></label><label>নতুন পাসওয়ার্ড<input type="password" name="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label><button className="button" disabled={busy}>পাসওয়ার্ড পরিবর্তন</button></form></>}
          </>}
        </div>
      </div>
    </div>
  );
}
export function IdentityAction({ mode }: { mode: "reset" | "verify" }) {
  const params = useSearchParams(); const { refreshAuth } = useAuth(); const token = params.get("token") || ""; const [error, setError] = useState(""); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) { e.preventDefault(); setBusy(true); setError(""); try { const f = new FormData(e.currentTarget); await api(`/auth/${mode}`, { method: "POST", body: JSON.stringify({ token, password: f.get("password") }) }); await refreshAuth(); setDone(true); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  return <div className="container page-content"><form className="panel identity-form" onSubmit={submit}><ShieldCheck size={35} /><h1>{mode === "reset" ? "পাসওয়ার্ড পুনরুদ্ধার" : "ইমেইল যাচাই"}</h1>{done ? <><p className="notice">{mode === "reset" ? "পাসওয়ার্ড পরিবর্তিত হয়েছে। আবার লগইন করুন।" : "ইমেইল যাচাই সম্পন্ন হয়েছে।"}</p><Link href="/account" className="button">অ্যাকাউন্টে যান</Link></> : <>{mode === "reset" && <label>নতুন পাসওয়ার্ড<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>}{error && <p className="form-error" role="alert">{error}</p>}<button className="button" disabled={busy || !token}>{busy ? "অপেক্ষা করুন..." : mode === "reset" ? "পাসওয়ার্ড সংরক্ষণ" : "ইমেইল যাচাই করুন"}</button></>}</form></div>;
}
