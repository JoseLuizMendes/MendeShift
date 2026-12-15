import type { Locale, PostSummary } from "@/lib/blog";
import { PostRow } from "./blog/post-row";
import { BitmapChevron } from "./bitmap-chevron";
import { Button } from "./ui/button";
import { Container } from "./ui/container";

/** Últimos posts na home, na mesma linha da lista do blog. */
export function RecentWritingSection({ posts, locale, title, cta }: {
  posts: PostSummary[];
  locale: Locale;
  title: string;
  cta: string;
}) {
  if (posts.length === 0) return null;

  return (
    <section id="writing" aria-labelledby="writing-title" className="border-t border-border/30 py-10 md:py-16">
      <Container>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id="writing-title" className="portfolio-mono text-muted-foreground">{title}</h2>
          <Button href="/blog" variant="secondary" className="group">
            {cta}
            <BitmapChevron className="size-3.5 transition-transform interaction-motion group-hover:rotate-45" />
          </Button>
        </div>
        <ul className="blog-rows blog-rows-home">
          {posts.map((post) => (
            <PostRow key={post.slug} post={post} locale={locale} headingLevel="h3" />
          ))}
        </ul>
      </Container>
    </section>
  );
}
