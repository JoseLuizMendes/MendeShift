import Link from "next/link";

import type { Locale, PostSummary } from "@/lib/blog";
import { localeHref } from "@/lib/navigation";
import { BitmapChevron } from "@/_components/bitmap-chevron";
import { formatPostDateShort } from "./post-meta";

/** Linha de post (lista do blog e bloco da home): data, título, uma frase e a seta. */
export function PostRow({
  post,
  locale,
  headingLevel = "h2",
}: {
  post: PostSummary;
  locale: Locale;
  headingLevel?: "h2" | "h3";
}) {
  const Heading = headingLevel;
  return (
    <li className="blog-row">
      <Link href={localeHref(`/blog/${post.slug}`, locale)} className="blog-row-link">
        <time dateTime={post.date} className="blog-row-date portfolio-mono">
          {formatPostDateShort(post.date, locale)}
        </time>
        <div className="min-w-0">
          <Heading className="blog-row-title">{post.title}</Heading>
          <p className="blog-row-desc">{post.description}</p>
        </div>
        <BitmapChevron className="blog-row-arrow" />
      </Link>
    </li>
  );
}
