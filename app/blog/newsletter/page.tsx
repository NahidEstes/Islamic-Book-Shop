import { BlogNewsletterConfirmation } from "@/components/blog-reader";
export const metadata = { title: "নিউজলেটার", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default async function Page({ searchParams }: { searchParams: Promise<{ confirm?: string; unsubscribe?: string }> }) { const params = await searchParams; return <BlogNewsletterConfirmation token={params.unsubscribe || params.confirm || ""} unsubscribe={Boolean(params.unsubscribe)} />; }
