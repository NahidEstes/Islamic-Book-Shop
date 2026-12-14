import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ReactNode } from "react";
import { safeBlogLink } from "@/lib/blog-validation";

export function BlogMarkdown({ body, renderImage }: { body: string; renderImage?: (src: string, alt: string) => ReactNode }) {
  return <div className="blog-prose"><Markdown remarkPlugins={[remarkGfm]} skipHtml components={{
    a({ href, children }) {
      const safe = safeBlogLink(href || "");
      return safe ? <a href={safe} rel={safe.startsWith("http") ? "noopener noreferrer" : undefined} target={safe.startsWith("http") ? "_blank" : undefined}>{children}</a> : <span>{children}</span>;
    },
    img({ src, alt }) {
      const safe = typeof src === "string" && /^\/api\/blog\/media\/[a-zA-Z0-9_-]+$/.test(src) ? src : "";
      if (!safe) return <span>{alt || "ছবি / Image"}</span>;
      return renderImage ? renderImage(safe.split("/").at(-1)!, alt || "") : <img src={safe} alt={alt || "ব্লগের ছবি"} loading="lazy" decoding="async" />;
    },
    h1({ node, children }) { return <h2 id={`section-${node?.position?.start.line}`}>{children}</h2>; },
    h2({ node, children }) { return <h2 id={`section-${node?.position?.start.line}`}>{children}</h2>; },
    h3({ node, children }) { return <h3 id={`section-${node?.position?.start.line}`}>{children}</h3>; },
    table({ children }) { return <div className="blog-table-scroll"><table>{children}</table></div>; },
  }}>{body}</Markdown></div>;
}
