"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Bookmark, Send, Share2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "./auth-provider";

const bookmarkKey = "noor-blog-bookmarks-v1";
export function savedBlogIds(): string[] {
  try { const ids = JSON.parse(localStorage.getItem(bookmarkKey) || "[]"); return Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(id)).slice(0, 200) : []; } catch { return []; }
}

export function BlogReaderActions({ id, title }: { id: string; title: string }) {
  const [saved, setSaved] = useState(false), [message, setMessage] = useState("");
  useEffect(() => { setSaved(savedBlogIds().includes(id)); }, [id]);
  function bookmark() {
    try { const ids = savedBlogIds(); const next = saved ? ids.filter((item) => item !== id) : [...ids.filter((item) => item !== id), id].slice(-200); localStorage.setItem(bookmarkKey, JSON.stringify(next)); setSaved(!saved); setMessage("বুকমার্ক এই ব্রাউজারে রাখা হয়েছে।"); }
    catch { setMessage("ব্রাউজারে সংরক্ষণ করা যাচ্ছে না।"); }
  }
  async function share() {
    try { if (navigator.share) await navigator.share({ title, url: window.location.href }); else { await navigator.clipboard.writeText(window.location.href); setMessage("লিংক কপি হয়েছে।"); } }
    catch (error) { if ((error as Error).name !== "AbortError") setMessage("ঠিকানাবার থেকে লিংক কপি করুন।"); }
  }
  return <div className="blog-reader-actions"><button type="button" aria-pressed={saved} onClick={bookmark}><Bookmark size={16} fill={saved ? "currentColor" : "none"} />{saved ? "বুকমার্ক করা আছে" : "পরে পড়ুন"}</button><button type="button" onClick={() => void share()}><Share2 size={16} /> শেয়ার করুন</button><Link href="/blog/bookmarks">আমার বুকমার্ক</Link>{message && <small role="status">{message}</small>}</div>;
}

export function BlogNewsletter() {
  const [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); setBusy(true); setMessage("");
    try { const result = await api<{ message: string }>("/blog/newsletter/subscribe", { method: "POST", body: JSON.stringify({ email: data.get("email"), consent: data.get("consent") === "on" }) }); setMessage(result.message); form.reset(); }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }
  return <section className="blog-newsletter"><div><span className="eyebrow">পাঠের খবর</span><h2>নতুন লেখা পৌঁছাক আপনার কাছে</h2><p>নিশ্চিতকরণের ইমেইলে সম্মতি দিলে নতুন লেখার খবর পাবেন। যেকোনো ইমেইল থেকে বন্ধ করতে পারবেন।</p></div><form onSubmit={subscribe} method="post"><label>ইমেইল<input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="আপনার ইমেইল ঠিকানা" /></label><label className="checkbox-label"><input type="checkbox" name="consent" required /> আমি ব্লগের নতুন লেখার ইমেইল পেতে সম্মত।</label><button className="button" disabled={busy}><Send size={16} />{busy ? "অপেক্ষা করুন…" : "খবর পেতে চাই"}</button>{message && <p role="status">{message}</p>}</form></section>;
}

export function BlogNewsletterConfirmation({ token, unsubscribe }: { token: string; unsubscribe: boolean }) {
  const [message, setMessage] = useState(""), [done, setDone] = useState(false), [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true); setMessage("");
    try { await api(`/blog/newsletter/${unsubscribe ? "unsubscribe" : "confirm"}`, { method: "POST", body: JSON.stringify({ token }) }); setDone(true); window.history.replaceState(null, "", "/blog/newsletter"); setMessage(unsubscribe ? "ইমেইল পাওয়া বন্ধ হয়েছে।" : "সাবস্ক্রিপশন নিশ্চিত হয়েছে।"); }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }
  return <div className="container blog-confirmation"><h1>{unsubscribe ? "ইমেইল পাওয়া বন্ধ করুন" : "সাবস্ক্রিপশন নিশ্চিত করুন"}</h1><p>নিচের বোতাম চাপলে আপনার পছন্দ কার্যকর হবে।</p>{!done && <button className="button" disabled={busy || !/^[a-f0-9]{64}$/.test(token)} onClick={() => void confirm()}>{busy ? "অপেক্ষা করুন…" : "নিশ্চিত করুন"}</button>}{message && <p role="status">{message}</p>}<Link href="/blog" className="text-link">ব্লগে ফিরুন →</Link></div>;
}

type Comment = { id: string; name: string; text: string; createdAt: string };
export function BlogComments({ slug, enabled }: { slug: string; enabled: boolean }) {
  const { user, loading } = useAuth(); const [comments, setComments] = useState<Comment[]>([]), [message, setMessage] = useState(""), [loadError, setLoadError] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { let active = true; void api<{ comments: Comment[] }>(`/blog/posts/${slug}/comments`).then((data) => { if (active) setComments(data.comments); }).catch(() => { if (active) setLoadError("মন্তব্য লোড হচ্ছে না। পরে চেষ্টা করুন।"); }); return () => { active = false; }; }, [slug]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; setBusy(true); setMessage("");
    try { const data = await api<{ message: string }>(`/blog/posts/${slug}/comments`, { method: "POST", body: JSON.stringify({ text: new FormData(form).get("text") }) }); setMessage(data.message); form.reset(); }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }
  return <section className="blog-comments"><h2>পাঠকের কথোপকথন</h2>{loadError && <p role="status">{loadError}</p>}{comments.map((comment) => <article key={comment.id}><strong>{comment.name}</strong><time dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleDateString("bn-BD")}</time><p>{comment.text}</p></article>)}{!comments.length && !loadError && <p>এখনও প্রকাশিত মন্তব্য নেই।</p>}{enabled ? user ? <form onSubmit={submit} method="post"><label>আপনার মন্তব্য<textarea name="text" required minLength={10} maxLength={2500} rows={4} /></label><p>মন্তব্য পর্যালোচনার পর প্রকাশ হবে। ব্যক্তিগত যোগাযোগের তথ্য লিখবেন না।</p><button className="button" disabled={busy}>{busy ? "পাঠানো হচ্ছে…" : "মন্তব্য পাঠান"}</button></form> : !loading && <Link href="/account" className="button button-outline">মন্তব্য করতে লগইন করুন</Link> : <p>এই লেখায় নতুন মন্তব্য বন্ধ আছে।</p>}{message && <p role="status">{message}</p>}</section>;
}
