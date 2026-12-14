import { AdminBlogEditor } from "@/components/admin-blog-editor";
import "../../blog-admin.css";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <AdminBlogEditor postId={(await params).id} />; }
