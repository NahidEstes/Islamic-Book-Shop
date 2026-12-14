import { notFound } from "next/navigation";
import { BlogList } from "@/components/blog-list";
import { blogIndexable, blogListing, blogOrigin } from "@/lib/blog-server";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props) { const { id } = await params; const result = await blogListing(`?author=${encodeURIComponent(id)}`); const author = result.data?.authors.find((author) => author.id === id); return { title: author?.name || "ব্লগ", description: author?.bio, alternates: { canonical: `${blogOrigin()}/blog/author/${id}` }, robots: { index: Boolean(author) && blogIndexable(), follow: true } }; }
export default async function AuthorPage({ params }: Props) { const { id } = await params; const result = await blogListing(`?author=${encodeURIComponent(id)}`); if (!result.data) return <div className="container blog-home"><h1>লেখকের লেখা</h1><p>পরে আবার চেষ্টা করুন।</p></div>; const author = result.data.authors.find((author) => author.id === id); if (!author) notFound(); return <BlogList data={result.data} author={id} title={author.name} />; }
