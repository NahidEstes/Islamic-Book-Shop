import { mkdir, readFile, rename, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { Router, type RequestHandler } from "express";
import multer from "multer";
import sharp from "sharp";
import { z } from "zod";
import { defaultHomeSettings, homeHeroPositionSchema, homeSettingsSchema, homeVisibilitySchema, type HomeImage, type HomeSettings } from "../lib/home-settings";
import { id, StoreError, type Store } from "./store";

type State = { settings: HomeSettings; assets: HomeImage[]; audit: { actor: string; action: string; at: string }[] };
const editorInputSchema = homeSettingsSchema.extend({
  heroEnabled: z.boolean().optional(),
  heroPosition: homeHeroPositionSchema.optional(),
});

function saveSettings(state: State, input: HomeSettings, actor: string) {
  if (state.settings.revision !== input.revision) {
    throw new StoreError("হোমপেজ ইতিমধ্যে বদলেছে। আবার লোড করুন / Reload before saving", 409);
  }
  state.settings = { ...input, revision: input.revision + 1 };
  state.audit.push({ actor, action: "homepage.updated", at: new Date().toISOString() });
  state.audit = state.audit.slice(-100);
  return state.settings;
}

export class HomeSettingsStore {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(readonly filename: string) {}
  private async read(): Promise<State> {
    try {
      const state = JSON.parse(await readFile(this.filename, "utf8")) as State;
      return { ...state, settings: homeSettingsSchema.parse(state.settings) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { settings: defaultHomeSettings(), assets: [], audit: [] };
      throw error;
    }
  }
  async snapshot() { await this.queue; return this.read(); }
  transaction<T>(work: (state: State) => T | Promise<T>): Promise<T> {
    const job = this.queue.then(async () => { const state = await this.read(); const result = await work(state); await mkdir(path.dirname(this.filename), { recursive: true }); await writeFile(`${this.filename}.tmp`, JSON.stringify(state, null, 2), { mode: 0o600 }); await rename(`${this.filename}.tmp`, this.filename); return result; });
    this.queue = job.catch(() => {}); return job;
  }
}
export function homeSettingsRouter(settings: HomeSettingsStore, shop: Store, allow: RequestHandler) {
  const router = Router(), root = path.resolve(path.dirname(settings.filename), "images");
  router.get("/home/settings", async (_req, res) => {
    const snapshot = await settings.snapshot();
    res.set("Cache-Control", "no-store").json({ settings: snapshot.settings });
  });
  router.get("/admin/homepage", allow, async (_req, res) => res.set("Cache-Control", "private, no-store").json(await settings.snapshot()));
  router.patch("/admin/homepage/visibility", allow, async (req, res) => {
    const input = homeVisibilitySchema.parse(req.body);
    const visibility = new Map(input.sections.map(({ id, enabled }) => [id, enabled]));
    const result = await settings.transaction((state) => saveSettings(state, {
      ...state.settings,
      revision: input.revision,
      heroEnabled: input.heroEnabled,
      heroPosition: input.heroPosition ?? state.settings.heroPosition,
      // Older visibility forms omit the banner position and only update the switches.
      sections: input.heroPosition === undefined
        ? state.settings.sections.map(({ id }) => ({ id, enabled: visibility.get(id)! }))
        : input.sections,
    }, res.locals.actor));
    res.json({ settings: result });
  });
  router.put("/admin/homepage", allow, async (req, res) => {
    const input = editorInputSchema.parse(req.body); const products = await shop.products();
    if (input.weeklyBookId && !products.some((book) => book.id === input.weeklyBookId)) throw new StoreError("সপ্তাহের বইটি পাওয়া যায়নি / Weekly book no longer exists", 400);
    const result = await settings.transaction((state) => {
      if (input.hero.imageId && !state.assets.some((asset) => asset.id === input.hero.imageId)) throw new StoreError("ব্যানারের ছবিটি পাওয়া যায়নি / Banner image not found", 400);
      return saveSettings(state, {
        ...input,
        heroEnabled: input.heroEnabled ?? state.settings.heroEnabled,
        heroPosition: input.heroPosition ?? state.settings.heroPosition,
      }, res.locals.actor);
    }); res.json({ settings: result });
  });
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 3 } });
  router.post("/admin/homepage/images", allow, (req, res, next) => upload.single("file")(req, res, (error) => {
    if (error instanceof multer.MulterError) { next(new StoreError("একবারে একটি ছবি দিন; সর্বোচ্চ ৮ MB / Upload one image, up to 8 MB")); return; }
    next(error);
  }), async (req, res) => {
    const metadata = z.object({ alt: z.string().trim().min(3).max(200), rightsNote: z.string().trim().min(5).max(500), rightsConfirmed: z.literal("true") }).parse(req.body);
    if (!req.file || !["image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) throw new StoreError("JPEG, PNG বা WebP ছবি দিন / Upload JPEG, PNG or WebP");
    let bytes: Buffer;
    try { const image = sharp(req.file.buffer, { limitInputPixels: 24000000 }); const info = await image.metadata(); if (!["jpeg", "png", "webp"].includes(info.format || "") || `image/${info.format}` !== req.file.mimetype || (info.pages || 1) !== 1) throw new Error(); bytes = await image.rotate().resize({ width: 2200, height: 1400, fit: "inside", withoutEnlargement: true }).webp({ quality: 86 }).toBuffer(); }
    catch { throw new StoreError("ছবিটি সঠিক নয় / Invalid image"); }
    const asset: HomeImage = { id: id("home-image"), filename: "", alt: metadata.alt, rightsNote: metadata.rightsNote, createdAt: new Date().toISOString() }; asset.filename = `${asset.id}.webp`;
    await mkdir(root, { recursive: true }); await writeFile(path.join(root, asset.filename), bytes, { mode: 0o600 });
    try { await settings.transaction((state) => { state.assets.push(asset); }); } catch (error) { await unlink(path.join(root, asset.filename)).catch(() => {}); throw error; } res.status(201).json({ asset });
  });
  router.get("/admin/homepage/images/:id/preview", allow, async (req, res) => {
    const asset = (await settings.snapshot()).assets.find((image) => image.id === req.params.id); if (!asset || path.basename(asset.filename) !== asset.filename) throw new StoreError("Image not found", 404);
    const bytes = await readFile(path.join(root, asset.filename)); res.set("Cache-Control", "private, no-store").json({ dataUrl: `data:image/webp;base64,${bytes.toString("base64")}` });
  });
  router.get("/home/media/:id", async (req, res) => {
    const state = await settings.snapshot(); const asset = state.assets.find((image) => image.id === req.params.id && state.settings.hero.imageId === image.id);
    if (!asset || path.basename(asset.filename) !== asset.filename) throw new StoreError("Image not found", 404);
    res.set({ "Cache-Control": "no-store", "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'" }); res.sendFile(path.join(root, asset.filename), (error) => { if (error && !res.headersSent) res.status(404).end(); });
  }); return router;
}
