"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { ArrowDown, ArrowUp, ExternalLink, GripVertical, Save } from "lucide-react";
import { homeSections, orderedHomeSections, type HomeSettings } from "@/lib/home-settings";
import { AdminResourceState, useAdmin, useAdminResource } from "./admin-context";
import { useAdminPreferences } from "./admin-preferences";
import styles from "./admin-settings.module.css";

type SettingsResponse = { settings: HomeSettings };

export function AdminSettings() {
  const { t } = useAdminPreferences();
  const { data, error, reload, setData } = useAdminResource<SettingsResponse>("/homepage");
  return <>
    <header className="signature-heading">
      <div><h1>{t("সেটিংস")}</h1></div>
      <Link href="/" target="_blank" className="button button-outline">
        {t("হোমপেজ দেখুন")} <ExternalLink size={16} aria-hidden="true" />
      </Link>
    </header>
    <AdminResourceState error={error} loading={!data} />
    {data && <SectionForm
      key={data.settings.revision}
      settings={data.settings}
      onSaved={setData}
      reload={reload}
    />}
  </>;
}

function SectionForm({ settings, onSaved, reload }: {
  settings: HomeSettings;
  onSaved: (result: SettingsResponse) => void;
  reload: () => Promise<void>;
}) {
  const { t } = useAdminPreferences();
  const { request, run, busy } = useAdmin();
  const [sections, setSections] = useState(() => orderedHomeSections(settings));
  const [saveFailed, setSaveFailed] = useState(false);
  const savedSections = orderedHomeSections(settings);
  const dirty = sections.some(({ id, enabled }, index) => id !== savedSections[index].id || enabled !== savedSections[index].enabled);

  function moveSection(index: number, target: number) {
    setSections((current) => {
      if (target === index || target < 0 || target >= current.length) return current;
      const next = [...current];
      const [section] = next.splice(index, 1);
      next.splice(target, 0, section);
      return next;
    });
  }

  const { list, preview, dragHandle } = useSectionDrag(moveSection);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || busy || preview) return;

    await run(async () => {
      try {
        const heroPosition = sections.findIndex(({ id }) => id === "hero");
        const result = await request<SettingsResponse>("/homepage/visibility", {
          method: "PATCH",
          body: JSON.stringify({
            revision: settings.revision,
            heroPosition,
            heroEnabled: sections[heroPosition].enabled,
            sections: sections.filter(({ id }) => id !== "hero"),
          }),
        });
        onSaved(result);
      } catch (error) {
        setSaveFailed(true);
        throw error;
      }
    }, t("হোমপেজ সংরক্ষিত হয়েছে"));
  }

  return <form className={`panel ${styles.panel}`} onSubmit={save}>
    <h2>{t("হোমপেজের সেকশন")}</h2>
    <p className="muted" id="section-order-help">{t("হ্যান্ডেল ধরে টানুন বা তীর চাপুন। সুইচ দিয়ে দেখান বা লুকান, তারপর সংরক্ষণ করুন।")}</p>
    <ol className={styles.list} ref={list}>
      {sections.map(({ id, enabled }, index) => {
        const label = t(id === "hero" ? "প্রধান ব্যানার" : id === "weekly" ? "সপ্তাহের নির্বাচিত বই" : homeSections.find((section) => section.id === id)!.label);
        const dragging = preview?.index === index;
        const dropEdge = preview?.slot === index ? "before" : index === sections.length - 1 && preview?.slot === sections.length ? "after" : undefined;
        return <li className={styles.item} key={id} data-dragging={dragging || undefined} data-drop-edge={dropEdge}>
          <button
            type="button"
            className={styles.handle}
            aria-label={`${label} — ${t("ধরে টানুন")}`}
            aria-describedby="section-order-help"
            tabIndex={-1}
            disabled={busy}
            {...dragHandle(index)}
          >
            <GripVertical size={20} aria-hidden="true" />
          </button>
          <VisibilitySwitch
            label={label}
            enabled={enabled}
            disabled={busy}
            onChange={(checked) => setSections((current) => current.map((section) => section.id === id ? { ...section, enabled: checked } : section))}
          />
          <div className={styles.move}>
            <button type="button" className="button button-outline" aria-label={`${label} — ${t("উপরে নিন")}`} disabled={busy || !!preview || index === 0} onClick={() => moveSection(index, index - 1)}>
              <ArrowUp size={16} aria-hidden="true" />
            </button>
            <button type="button" className="button button-outline" aria-label={`${label} — ${t("নিচে নিন")}`} disabled={busy || !!preview || index === sections.length - 1} onClick={() => moveSection(index, index + 1)}>
              <ArrowDown size={16} aria-hidden="true" />
            </button>
          </div>
        </li>;
      })}
    </ol>
    <div className={styles.actions}>
      <button className="button" disabled={busy || !!preview || !dirty}><Save size={17} aria-hidden="true" />{t("হোমপেজ সংরক্ষণ করুন")}</button>
      {saveFailed && <button type="button" className="button button-outline" disabled={busy} onClick={() => void run(reload)}>{t("সর্বশেষ সেটিংস লোড করুন")}</button>}
      <span className="muted" role="status">{t(dirty ? "পরিবর্তন এখনও প্রকাশ হয়নি" : "সব পরিবর্তন সংরক্ষিত")}</span>
    </div>
  </form>;
}

type SectionDrag = { pointer: number; index: number; startY: number; x: number; y: number; started: boolean };

function useSectionDrag(moveSection: (index: number, target: number) => void) {
  const list = useRef<HTMLOListElement>(null);
  const drag = useRef<SectionDrag | null>(null);
  const frame = useRef(0);
  const [preview, setPreview] = useState<{ index: number; slot: number | null } | null>(null);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function slotAt(x: number, y: number) {
    const element = list.current;
    if (!element) return null;
    const bounds = element.getBoundingClientRect();
    if (x < bounds.left || x > bounds.right || y < bounds.top - 16 || y > bounds.bottom + 16) return null;

    const index = Array.from(element.children).findIndex((row) => {
      const { top, height } = row.getBoundingClientRect();
      return y < top + height / 2;
    });
    return index === -1 ? element.children.length : index;
  }

  function updatePreview() {
    const current = drag.current;
    if (!current?.started) return;
    const scrollEdge = 56;
    const fromBottom = window.innerHeight - current.y;
    if (current.y < scrollEdge) window.scrollBy({ top: -12, behavior: "instant" });
    else if (fromBottom < scrollEdge) window.scrollBy({ top: 12, behavior: "instant" });

    const slot = slotAt(current.x, current.y);
    setPreview((previous) => previous?.index === current.index && previous.slot === slot ? previous : { index: current.index, slot });
    frame.current = requestAnimationFrame(updatePreview);
  }

  function stop(event: PointerEvent<HTMLButtonElement>, drop = false) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    drag.current = null;
    cancelAnimationFrame(frame.current);
    setPreview(null);

    if (drop && current.started) {
      const slot = slotAt(event.clientX, event.clientY);
      if (slot !== null) moveSection(current.index, slot > current.index ? slot - 1 : slot);
    }
  }

  function dragHandle(index: number) {
    return {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (!event.isPrimary || event.button !== 0 || drag.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { pointer: event.pointerId, index, startY: event.clientY, x: event.clientX, y: event.clientY, started: false };
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        const current = drag.current;
        if (!current || current.pointer !== event.pointerId) return;
        current.x = event.clientX;
        current.y = event.clientY;
        if (!current.started && Math.abs(current.y - current.startY) >= 5) {
          current.started = true;
          updatePreview();
        }
      },
      onPointerUp: (event: PointerEvent<HTMLButtonElement>) => stop(event, true),
      onPointerCancel: stop,
      onLostPointerCapture: stop,
    };
  }

  return { list, preview, dragHandle };
}

function VisibilitySwitch({ label, enabled, disabled, onChange }: {
  label: string;
  enabled: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useAdminPreferences();
  return <label className={styles.row}>
      <span>{label}</span>
      <span className={styles.state} aria-hidden="true">{t(enabled ? "চালু" : "বন্ধ")}</span>
      <input className={styles.switch} type="checkbox" role="switch" checked={enabled} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
  </label>;
}
