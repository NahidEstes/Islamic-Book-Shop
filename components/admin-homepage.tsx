"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Save } from "lucide-react";
import { useAdmin, useAdminResource, AdminResourceState } from "./admin-context";
import { useAdminPreferences } from "./admin-preferences";
import { useStore } from "./store-provider";
import { defaultHomeSettings, homeSections, homeSettingsSchema, type HomeImage, type HomeSettings } from "@/lib/home-settings";
import styles from "./admin-homepage.module.css";

type State = { settings: HomeSettings; assets: HomeImage[]; audit: { action: string; actor: string; at: string }[] };
export function AdminHomepage() {
  const { request, run, busy } = useAdmin(), { t, bn, dateTime } = useAdminPreferences(), { products } = useStore();
  const { data, error, setData } = useAdminResource<State>("/homepage");
  const [draft, setDraft] = useState<HomeSettings | null>(null), [preview, setPreview] = useState(""), [file, setFile] = useState<File | null>(null);
  useEffect(() => { if (data) setDraft(data.settings); }, [data]);
  useEffect(() => {
    let active = true; setPreview("");
    if (draft?.hero.imageId) void request<{ dataUrl: string }>(`/homepage/images/${draft.hero.imageId}/preview`).then((result) => { if (active) setPreview(result.dataUrl); }).catch(() => {});
    return () => { active = false; };
  }, [draft?.hero.imageId, request]);
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(data?.settings);
  function hero(key: keyof HomeSettings["hero"], value: string | undefined) { setDraft((current) => current && ({ ...current, hero: { ...current.hero, [key]: value } })); }
  function move(index: number, direction: number) { setDraft((current) => { if (!current) return current; const sections = [...current.sections]; [sections[index], sections[index + direction]] = [sections[index + direction], sections[index]]; return { ...current, sections }; }); }
  async function save(event: FormEvent) {
    event.preventDefault(); if (!draft || !data) return;
    await run(async () => { const input = homeSettingsSchema.parse(draft); const result = await request<{ settings: HomeSettings }>("/homepage", { method: "PUT", body: JSON.stringify(input) }); setData({ ...data, settings: result.settings, audit: [{ action: "homepage.updated", actor: "", at: new Date().toISOString() }, ...data.audit] }); }, t("হোমপেজ সংরক্ষিত হয়েছে"));
  }
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!file) return; const form = event.currentTarget, body = new FormData(form); body.set("file", file);
    await run(async () => { const result = await request<{ asset: HomeImage }>("/homepage/images", { method: "POST", body });
      // Updating asset choices must not overwrite the unsaved homepage form.
      setDraft((current) => current && ({ ...current, hero: { ...current.hero, imageId: result.asset.id, imageAlt: result.asset.alt } }));
      setFile(null); form.reset();
    }, t("ছবি আপলোড হয়েছে। প্রকাশ করতে হোমপেজ সংরক্ষণ করুন।"));
  }
  return <><header className="signature-heading"><div><span className="eyebrow">{t("দোকানের সাজসজ্জা")}</span><h1>{t("হোমপেজ সাজান")}</h1><p>{t("ব্যানার, সেকশনের ক্রম এবং সপ্তাহের বই পরিচালনা করুন।")}</p></div><Link href="/" target="_blank" className="button button-outline">{t("হোমপেজ দেখুন")} <ExternalLink size={16} /></Link></header><AdminResourceState error={error} loading={!data} />{draft && data && <div className={styles.grid}><div><form id="homepage-form" onSubmit={(event) => void save(event)} className={styles.form}>
    <section className="panel"><h2>{t("প্রধান ব্যানার")}</h2>{([{ key: "kicker", label: "ব্যানারের ছোট লেখা", max: 100 }, { key: "title", label: "প্রধান শিরোনাম", max: 90 }, { key: "emphasis", label: "শিরোনামের দ্বিতীয় লাইন", max: 90 }] as const).map(({ key, label, max }) => <label key={key}>{t(label)}<input value={draft.hero[key]} required minLength={2} maxLength={max} onChange={(event) => hero(key, event.target.value)} /></label>)}<label>{t("ব্যানারের বিবরণ")}<textarea value={draft.hero.description} required minLength={10} maxLength={350} onChange={(event) => hero("description", event.target.value)} /></label><label>{t("ছবির বিকল্প বর্ণনা")}<input value={draft.hero.imageAlt} required minLength={3} maxLength={200} onChange={(event) => hero("imageAlt", event.target.value)} /></label><button type="button" className="text-link" onClick={() => hero("imageId", undefined)}>{t("মূল ব্যানারের ছবি ব্যবহার করুন")}</button></section>
    <section className="panel"><h2>{t("সপ্তাহের বই")}</h2><label>{t("বই নির্বাচন করুন")}<select value={draft.weeklyBookId || ""} onChange={(event) => setDraft({ ...draft, weeklyBookId: event.target.value || null })}><option value="">{t("স্বয়ংক্রিয় নির্বাচন")}</option>{draft.weeklyBookId && !products.some((book) => book.id === draft.weeklyBookId) && <option value={draft.weeklyBookId}>{t("নির্বাচিত বইটি এখন পাওয়া যাচ্ছে না")}</option>}{products.map((book) => <option value={book.id} key={book.id}>{book.title}</option>)}</select></label></section>
    <section className="panel"><h2>{t("সেকশনের ক্রম ও দৃশ্যমানতা")}</h2><p className={styles.note}>{t("তীর দিয়ে ক্রম বদলান। টিক সরালে সেকশন লুকাবে।")}</p><ol className={styles.sections}>{draft.sections.map((section, index) => <li key={section.id}><label><input type="checkbox" checked={section.enabled} onChange={(event) => setDraft({ ...draft, sections: draft.sections.map((item) => item.id === section.id ? { ...item, enabled: event.target.checked } : item) })} /><span>{t(homeSections.find((item) => item.id === section.id)!.label)}</span></label><button type="button" className="button button-outline" aria-label={`${t(homeSections.find((item) => item.id === section.id)!.label)}: ${t("উপরে নিন")}`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={16} /></button><button type="button" className="button button-outline" aria-label={`${t(homeSections.find((item) => item.id === section.id)!.label)}: ${t("নিচে নিন")}`} disabled={index === draft.sections.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} /></button></li>)}</ol></section>
    <div className={styles.save}><button className="button" disabled={busy || !dirty}><Save size={17} />{t("হোমপেজ সংরক্ষণ করুন")}</button><button className="text-link" type="button" disabled={busy} onClick={() => setDraft({ ...defaultHomeSettings(), revision: data.settings.revision })}>{t("মূল সাজসজ্জায় ফিরুন")}</button><span role="status">{t(dirty ? "পরিবর্তন এখনও প্রকাশ হয়নি" : "সব পরিবর্তন সংরক্ষিত")}</span></div>
    </form><section className={`panel ${styles.upload}`}><h2>{t("ব্যানারের ছবি আপলোড")}</h2><form onSubmit={(event) => void upload(event)}><label>{t("ছবি (JPEG, PNG, WebP; সর্বোচ্চ ৮ MB)")}<input type="file" name="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => setFile(event.target.files?.[0] || null)} /></label><label>{t("ছবির বিকল্প বর্ণনা")}<input name="alt" required minLength={3} maxLength={200} /></label><label>{t("ছবির স্বত্বের তথ্য")}<input name="rightsNote" required minLength={5} maxLength={500} /></label><label className={styles.check}><input type="checkbox" name="rightsConfirmed" value="true" required />{t("এই ছবি ব্যবহারের অনুমতি আছে")}</label><button className="button button-outline" disabled={busy || !file}>{t("ছবি আপলোড করুন")}</button></form><p className={styles.note}>{t("আপলোডের পর সংরক্ষণ করলে ছবিটি প্রকাশ হবে।")}</p></section></div>
    <aside className={styles.preview}><div className="panel"><h2>{t("সংরক্ষণের আগে দেখুন")}</h2>{!draft.heroEnabled && <p className={styles.note}>{t("প্রধান ব্যানার বর্তমানে হোমপেজে লুকানো আছে।")} <Link className="text-link" href="/admin/settings">{t("সেটিংস")}</Link></p>}<div className={styles.hero} style={{ backgroundImage: `linear-gradient(90deg,#032e29e8,#032e2938),url("${draft.hero.imageId ? preview : "/images/bookshop-hero.png"}")` }}><small>{draft.hero.kicker}</small><h3>{draft.hero.title}<br /><em>{draft.hero.emphasis}</em></h3><p>{draft.hero.description}</p></div><p className={styles.note}>{t("সক্রিয় সেকশন")}: {bn(draft.sections.filter((section) => section.enabled).length)}</p>{draft.sections.filter((section) => section.enabled).map((section) => <p key={section.id} className={styles.previewRow}>{t(homeSections.find((item) => item.id === section.id)!.label)}</p>)}<p className={styles.note}>{t("সংস্করণ")}: {bn(data.settings.revision)}</p>{data.audit.length > 0 && <p className={styles.note}>{t("সর্বশেষ পরিবর্তন")}: {dateTime(data.audit.slice().sort((a, b) => b.at.localeCompare(a.at))[0].at)}</p>}</div></aside></div>}</>;
}
