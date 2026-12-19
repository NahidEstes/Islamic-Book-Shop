import { z } from "zod";

export const homeSections = [
  { id: "books", label: "বইয়ের ট্যাব" }, { id: "guide", label: "কেনাকাটার সহায়তা" },
  { id: "finder", label: "বই খোঁজার ফর্ম" }, { id: "budget", label: "বাজেট অনুযায়ী বই" },
  { id: "weekly", label: "সপ্তাহের বই" }, { id: "collections", label: "নির্বাচিত সংগ্রহ" },
  { id: "children", label: "শিশুদের ব্যানার" }, { id: "gifts", label: "উপহারের সেট" },
  { id: "reviews", label: "পাঠকের অভিজ্ঞতা" }, { id: "blog", label: "ব্লগের লেখা" },
  { id: "recent", label: "সম্প্রতি দেখা বই" }, { id: "suggestions", label: "দেখা বিষয়ের আরও বই" },
  { id: "faq", label: "সাধারণ প্রশ্ন" },
] as const;
export type HomeSectionId = typeof homeSections[number]["id"];
export const homeHeroPositionSchema = z.number().int().min(0).max(homeSections.length);
export const homeVisibilitySchema = z.object({
  revision: z.number().int().min(1),
  heroEnabled: z.boolean(),
  heroPosition: homeHeroPositionSchema.optional(),
  sections: z.array(z.object({ id: z.enum(homeSections.map((entry) => entry.id)), enabled: z.boolean() })).length(homeSections.length)
    .refine((entries) => new Set(entries.map((entry) => entry.id)).size === homeSections.length, "প্রতিটি সেকশন একবার থাকতে হবে / Include each section once"),
});
export const homeSettingsSchema = homeVisibilitySchema.extend({
  heroEnabled: z.boolean().default(true),
  heroPosition: homeHeroPositionSchema.default(0),
  hero: z.object({ kicker: z.string().trim().min(2).max(100), title: z.string().trim().min(2).max(90), emphasis: z.string().trim().min(2).max(90), description: z.string().trim().min(10).max(350), imageAlt: z.string().trim().min(3).max(200), imageId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).optional() }),
  weeklyBookId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).nullable(),
});
export type HomeSettings = z.infer<typeof homeSettingsSchema>;
export type HomeLayoutSection = { id: HomeSectionId | "hero"; enabled: boolean };

export function orderedHomeSections(settings: Pick<HomeSettings, "sections" | "heroEnabled" | "heroPosition">): HomeLayoutSection[] {
  const sections: HomeLayoutSection[] = [...settings.sections];
  sections.splice(settings.heroPosition, 0, { id: "hero", enabled: settings.heroEnabled });
  return sections;
}

export function defaultHomeSettings(): HomeSettings {
  return { revision: 1, heroEnabled: true, heroPosition: 0, hero: { kicker: "ভালো বইয়ের সাথে সুন্দর পথচলা", title: "জ্ঞানের আলোয়", emphasis: "আলোকিত হোক জীবন", description: "বিশ্বাস, জ্ঞান ও উত্তম চরিত্র গঠনের পথে আপনার বিশ্বস্ত সঙ্গী নূর বুকশপ।", imageAlt: "আলোকিত খিলান ও মসৃণ পাথরের টেবিলে সাজানো ইসলামিক বইয়ের সংগ্রহ" }, weeklyBookId: null, sections: homeSections.map(({ id }) => ({ id, enabled: true })) };
}
export type HomeImage = { id: string; filename: string; alt: string; rightsNote: string; createdAt: string };
