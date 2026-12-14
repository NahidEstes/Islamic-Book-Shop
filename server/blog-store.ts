import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import type { BlogData } from "../lib/blog-types";

export function initialBlog(): BlogData {
  const categories = [
    { id: "reading", slug: "reading", name: "পাঠাভ্যাস", description: "প্রতিদিন বই পড়ার অভ্যাস ও পাঠের আনন্দ।" },
    { id: "book-talk", slug: "book-talk", name: "বইয়ের কথা", description: "বই বেছে নেওয়া ও পাঠ-অভিজ্ঞতা।" },
    { id: "family", slug: "family", name: "পরিবার ও শিশু", description: "পরিবারের সবার সঙ্গে বইয়ের সময়।" },
  ];
  const createdAt = new Date(Date.now() - 24 * 3600000).toISOString();
  const samples = [
    { slug: "build-a-reading-habit", title: "প্রতিদিনের ছোট্ট পাঠের সময়", categoryId: "reading", excerpt: "একটু সময়, একটি বই আর নিয়মিত চর্চা—পাঠাভ্যাস শুরু করা যায় ছোট ছোট পদক্ষেপে। এটি ব্লগের বিন্যাস বোঝার জন্য তৈরি নমুনা লেখা।", body: "## ছোট করে শুরু করুন\n\nপ্রতিদিন সুবিধামতো দশ মিনিট বইয়ের জন্য রাখুন। প্রথম দিন অনেক পৃষ্ঠা শেষ করার চেয়ে নিয়মিত বসার অভ্যাস বেশি কাজে আসে।\n\n## বইয়ের সঙ্গে নোট\n\nপড়তে গিয়ে যে প্রশ্ন মনে হয়, পাশে লিখে রাখুন। পরে আবার পড়লে নিজের ভাবনার পরিবর্তন বুঝতে পারবেন।\n\n- সুবিধাজনক একটি সময় বেছে নিন।\n- পছন্দের বিষয়ে ছোট একটি বই নিন।\n- পড়ার পর এক বাক্যে নিজের অনুভূতি লিখুন।\n\n> এই লেখা শুধু ব্লগের বৈশিষ্ট্য দেখানোর জন্য রচিত মূল নমুনা; কোনো প্রকাশিত বই বা ধর্মীয় সূত্র থেকে উদ্ধৃত নয়।" },
    { slug: "choose-your-next-book", title: "পরের বইটি বেছে নেবেন যেভাবে", categoryId: "book-talk", excerpt: "পাঠের উদ্দেশ্য, লেখকের পরিচিতি ও সূচিপত্র দেখে বই বেছে নেওয়ার কিছু সহজ উপায়। এটি নিজস্ব নমুনা লেখা।", body: "## উদ্দেশ্য ঠিক করুন\n\nকোন বিষয়ে জানতে চান, তার একটি ছোট তালিকা বানান। বইয়ের পরিচিতি ও সূচিপত্র সেই প্রয়োজনের সঙ্গে মেলে কি না দেখুন।\n\n## সূত্র যাচাই করুন\n\nলেখক ও প্রকাশকের তথ্য যাচাই করে নিন। ধর্মীয় বিষয় হলে উদ্ধৃতির সূত্র ও উপযুক্ত পর্যালোচনার তথ্য আছে কি না দেখুন।\n\n## একটু পড়ে দেখুন\n\nপ্রকাশকের অনুমতিপ্রাপ্ত নমুনা পৃষ্ঠা থাকলে ভাষা ও আলোচনার ধরন বুঝতে সুবিধা হয়।\n\nএটি নূর বুকশপ ব্লগের জন্য রচিত মূল নমুনা লেখা।" },
    { slug: "family-reading-time", title: "পরিবারের সঙ্গে বই পড়ার আয়োজন", categoryId: "family", excerpt: "শিশু ও বড়রা একসঙ্গে পড়তে বসলে কথোপকথন, প্রশ্ন আর গল্পের সুন্দর একটি সুযোগ তৈরি হয়। এটি নমুনা লেখা।", body: "## সবার জন্য সময়\n\nসপ্তাহে একটি সুবিধাজনক দিনে পরিবারের সবাই মিলে বইয়ের সময় রাখুন। বয়স ও আগ্রহ অনুযায়ী বই বেছে নিতে দিন।\n\n## প্রশ্নের জায়গা রাখুন\n\nকে কোন অংশ পছন্দ করল, তা নিয়ে কথা বলুন। শিশুর প্রশ্নের উত্তর জানা না থাকলে একসঙ্গে খুঁজে দেখার সুযোগ হিসেবে নিন।\n\n## নিজের পাঠাগার\n\nকয়েকটি বই দিয়েই ছোট একটি কোণা সাজানো যায়। পড়া বইয়ের পাশে নতুন প্রশ্ন লিখে রাখুন।\n\nএটি বিন্যাস ও পাঠের অভিজ্ঞতা বোঝানোর জন্য রচিত নিজস্ব নমুনা।" },
  ];
  return { categories, authors: [{ id: "sample-editor", name: "নূর সম্পাদকীয় · নমুনা", bio: "নমুনা ব্লগের পরিচিতি। বাস্তব লেখক বা আলেমের পরিচয় নয়।" }],
    posts: samples.map((sample, index) => ({ ...sample, id: `sample-post-${index + 1}`, ownerId: "sample", previousSlugs: [], authorId: "sample-editor", tags: ["পাঠ", "নমুনা"], relatedBookIds: index === 0 ? ["b001", "b007"] : [], status: "published", featured: index === 0, sample: true, commentsEnabled: true, notifySubscribers: false, seoTitle: "", seoDescription: "", revision: 1, createdAt, updatedAt: createdAt, publishedAt: createdAt })),
    assets: [], comments: [], subscribers: [], mail: [], audit: [] };
}

// Dedicated local JSON storage: blog data never uses the shop's MongoDB adapter.
export class BlogStore {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(readonly filename: string) {}
  private async read(): Promise<BlogData> {
    try { return JSON.parse(await readFile(this.filename, "utf8")) as BlogData; }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; return initialBlog(); }
  }
  async snapshot() { await this.queue; return this.read(); }
  transaction<T>(work: (data: BlogData) => T | Promise<T>): Promise<T> {
    const next = this.queue.then(async () => {
      const data = await this.read(); const result = await work(data);
      await mkdir(path.dirname(this.filename), { recursive: true });
      await writeFile(`${this.filename}.tmp`, JSON.stringify(data, null, 2), { mode: 0o600 });
      await rename(`${this.filename}.tmp`, this.filename);
      return result;
    });
    this.queue = next.catch(() => {}); return next;
  }
}
