import { notFound } from "next/navigation";
import { BlogList } from "@/components/blog-list";
import { blogIndexable, blogListing, blogOrigin } from "@/lib/blog-server";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) { const { slug } = await params; const result = await blogListing(`?category=${encodeURIComponent(slug)}`); const category = result.data?.categories.find((category) => category.slug === slug); return { title: category?.name || "ব্লগ", description: category?.description, alternates: { canonical: `${blogOrigin()}/blog/category/${slug}` }, robots: { index: Boolean(category) && blogIndexable(), follow: true } }; }
export default async function CategoryPage({ params }: Props) { const { slug } = await params; const result = await blogListing(`?category=${encodeURIComponent(slug)}`); if (!result.data) return <div className="container blog-home"><h1>ব্লগের বিভাগ</h1><p>পরে আবার চেষ্টা করুন।</p></div>; const category = result.data.categories.find((category) => category.slug === slug); if (!category) notFound(); return <BlogList data={result.data} category={slug} title={category.name} />; }
