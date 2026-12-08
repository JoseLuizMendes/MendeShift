import type { Metadata } from "next";

import { getServerTranslations } from "@/i18n/server";
import { localizedUrl, pageMetadata } from "@/lib/metadata";
import { getBlogPosts, getBlogTags, type Locale } from "@/lib/blog";
import { ColophonSection } from "@/_components/colophon-section";
import { BlogGrid } from "@/_components/blog/blog-grid";
import { BlogHero } from "@/_components/blog/blog-hero";
import { BlogMotion } from "@/_components/blog/blog-motion";
import { PostRow } from "@/_components/blog/post-row";
import { TagFilter } from "@/_components/blog/tag-filter";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tag?: string }>;
};

export function generateStaticParams() {
  return [{ locale: "en" }, { locale: "pt" }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getServerTranslations(locale, "meta");
  const base = pageMetadata({
    locale,
    path: "/blog",
    title: t("blog_title"),
    description: t("blog_desc"),
  });
  const feedUrl = localizedUrl(locale, "/blog/feed.xml");
  base.alternates = {
    ...base.alternates,
    types: { "application/rss+xml": feedUrl },
  };
  return base;
}

export default async function BlogIndexPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { tag } = await searchParams;
  const t = await getServerTranslations(locale, "blog");
  const activeTag = tag ?? null;

  const allPosts = getBlogPosts(locale as Locale);
  const posts = activeTag
    ? allPosts.filter((p) => p.tags.includes(activeTag))
    : allPosts;
  const tags = getBlogTags(locale as Locale);

  return (
    <main id="blog-top" className="app-shell relative min-h-screen">
      <BlogHero title={t("title")} lead={t("lead")} />
      <BlogGrid
        aside={
          allPosts.length > 1 ? (
            <TagFilter
              tags={tags}
              activeTag={activeTag}
              locale={locale as Locale}
              allLabel={t("all_tag")}
              label={t("filter_label")}
            />
          ) : null
        }
      >
        {posts.length === 0 ? (
          <p className="blog-empty">{t("empty")}</p>
        ) : (
          <ul className="blog-rows">
            {posts.map((post) => (
              <PostRow key={post.slug} post={post} locale={locale as Locale} />
            ))}
          </ul>
        )}
      </BlogGrid>
      <BlogMotion />
      <ColophonSection />
    </main>
  );
}
