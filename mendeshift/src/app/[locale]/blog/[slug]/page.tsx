import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getServerTranslations } from "@/i18n/server";
import { SITE_URL, localizedUrl, pageMetadata } from "@/lib/metadata";
import {
  getAlternateBlogSlug,
  getBlogPost,
  getBlogStaticParams,
  postHeadings,
  readingMinutes,
  type Locale,
} from "@/lib/blog";
import { BitmapChevron } from "@/_components/bitmap-chevron";
import { ColophonSection } from "@/_components/colophon-section";
import { ArticleReader } from "@/_components/blog/article-reader";
import { BlogGrid } from "@/_components/blog/blog-grid";
import { LanguageFallbackNotice } from "@/_components/blog/language-fallback-notice";
import { PostBody } from "@/_components/blog/post-body";
import { formatPostDateShort } from "@/_components/blog/post-meta";
import { Button } from "@/_components/ui/button";

type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return (["en", "pt"] as const).flatMap((locale) =>
    getBlogStaticParams(locale).map(({ slug }) => ({ locale, slug })),
  );
}

/** Resolve os slugs equivalentes en/pt (para alternates e language-toggle). */
function resolveSlugs(slug: string, locale: Locale) {
  const other: Locale = locale === "en" ? "pt" : "en";
  const alt = getAlternateBlogSlug(slug, locale, other);
  const altSlug = alt?.slug ?? slug;
  return {
    enSlug: locale === "en" ? slug : altSlug,
    ptSlug: locale === "pt" ? slug : altSlug,
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  const result = getBlogPost(slug, locale as Locale);
  if (!result) return {};

  const base = pageMetadata({
    locale,
    path: `/blog/${slug}`,
    title: `${result.post.frontmatter.title} | MendeShift`,
    description: result.post.frontmatter.description,
  });

  const { enSlug, ptSlug } = resolveSlugs(slug, locale as Locale);
  base.alternates = {
    ...base.alternates,
    languages: {
      pt: localizedUrl("pt", `/blog/${ptSlug}`),
      en: localizedUrl("en", `/blog/${enSlug}`),
      "x-default": localizedUrl("pt", `/blog/${ptSlug}`),
    },
  };
  return base;
}

export default async function BlogPostPage({ params }: Props) {
  const { slug, locale } = await params;
  const result = getBlogPost(slug, locale as Locale);
  if (!result) notFound();

  const { post, isFallback } = result;
  const t = await getServerTranslations(locale, "blog");
  const { enSlug, ptSlug } = resolveSlugs(slug, locale as Locale);
  const headings = postHeadings(post.content);

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.frontmatter.title,
    description: post.frontmatter.description,
    datePublished: post.frontmatter.date,
    inLanguage: post.locale,
    keywords: post.frontmatter.tags.join(", "),
    url: localizedUrl(locale, `/blog/${slug}`),
    mainEntityOfPage: localizedUrl(locale, `/blog/${slug}`),
    image: `${SITE_URL}/${locale}/blog/${slug}/opengraph-image`,
    author: { "@id": `${SITE_URL}/#founder` },
    publisher: { "@id": `${SITE_URL}/#studio` },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      {/* Override opt-in do language-toggle: mapeia o slug por idioma. */}
      <div
        id="lang-alternate"
        hidden
        data-en={`/en/blog/${enSlug}`}
        data-pt={`/blog/${ptSlug}`}
      />
      <span className="blog-progress" aria-hidden="true" />
      <main id="post-top" className="app-shell relative min-h-screen">
        <BlogGrid
          aside={
            <div className="blog-article-aside">
              <Button href="/blog" variant="secondary" className="w-fit">
                <BitmapChevron className="size-4 -rotate-135" />
                {t("back_label")}
              </Button>
              <dl className="blog-meta portfolio-mono">
                <div>
                  <dt>{t("meta_date")}</dt>
                  <dd>
                    <time dateTime={post.frontmatter.date}>
                      {formatPostDateShort(post.frontmatter.date, post.locale)}
                    </time>
                  </dd>
                </div>
                <div>
                  <dt>{t("meta_reading")}</dt>
                  <dd>{t("reading_min", { n: readingMinutes(post.content) })}</dd>
                </div>
                {post.frontmatter.tags.length > 0 && (
                  <div>
                    <dt>{t("meta_topics")}</dt>
                    <dd>{post.frontmatter.tags.join(", ")}</dd>
                  </div>
                )}
              </dl>
              <ArticleReader headings={headings} label={t("toc_label")} />
            </div>
          }
        >
          <article className="blog-article">
            <h1 className="blog-article-title">{post.frontmatter.title}</h1>
            <p className="blog-article-lead">{post.frontmatter.description}</p>
            <div className="blog-article-body">
              {isFallback && (
                <LanguageFallbackNotice message={t("fallback_notice")} />
              )}
              <PostBody source={post.content} />
            </div>
          </article>
        </BlogGrid>
        <ColophonSection />
      </main>
    </>
  );
}
