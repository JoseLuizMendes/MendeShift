import type { ComponentPropsWithoutRef } from "react";
import Link from "next/link";
import { MDXRemote } from "next-mdx-remote/rsc";
import rehypePrettyCode, { type Options } from "rehype-pretty-code";

import { headingId } from "@/lib/blog";

/**
 * Render do corpo MDX de um post — Server Component assíncrono.
 *
 * O frontmatter já foi extraído em `blog.ts`; aqui recebemos só o corpo.
 * Syntax highlighting é feito em BUILD por rehype-pretty-code (shiki) → zero
 * JS no cliente. Blocos de código e código inline são estilizados por CSS
 * (`.prose-blog` em globals.css), o resto pelos componentes abaixo.
 */

// Cores do tema abaixo de 4,5:1 sobre o fundo #22272e (WCAG AA; Lighthouse acusava os
// comentários, #768390 = 3,88:1). Trocadas por tons do próprio GitHub que passam.
const AA_COLORS: Record<string, string> = {
  "#768390": "#8b949e",
  "#636e7b": "#8b949e",
  "#545d68": "#8b949e",
  "#cc6b2c": "#e0823d",
  "#e5534b": "#f47067",
};
const AA_RE = new RegExp(Object.keys(AA_COLORS).join("|"), "gi");

const prettyCodeOptions: Options = {
  theme: "github-dark-dimmed",
  keepBackground: true,
  transformers: [
    {
      name: "contraste-aa",
      span(node) {
        const style = node.properties.style;
        if (typeof style === "string") {
          node.properties.style = style.replace(AA_RE, (c) => AA_COLORS[c.toLowerCase()]);
        }
      },
    },
  ],
};

const components = {
  h2: (props: ComponentPropsWithoutRef<"h2">) => (
    <h2
      id={typeof props.children === "string" ? headingId(props.children) : undefined}
      className="mt-14 mb-4 scroll-mt-28 font-display text-3xl text-foreground sm:text-4xl"
      {...props}
    />
  ),
  h3: (props: ComponentPropsWithoutRef<"h3">) => (
    <h3
      className="mt-10 mb-3 font-display text-2xl text-foreground"
      {...props}
    />
  ),
  p: (props: ComponentPropsWithoutRef<"p">) => (
    <p
      className="my-5 font-mono text-[15px] leading-[1.85] text-foreground/85"
      {...props}
    />
  ),
  ul: (props: ComponentPropsWithoutRef<"ul">) => (
    <ul
      className="my-5 list-disc space-y-2 pl-5 font-mono text-[15px] leading-[1.85] text-foreground/85 marker:text-muted-foreground"
      {...props}
    />
  ),
  ol: (props: ComponentPropsWithoutRef<"ol">) => (
    <ol
      className="my-5 list-decimal space-y-2 pl-5 font-mono text-[15px] leading-[1.85] text-foreground/85 marker:text-muted-foreground"
      {...props}
    />
  ),
  li: (props: ComponentPropsWithoutRef<"li">) => (
    <li className="pl-1.5" {...props} />
  ),
  blockquote: (props: ComponentPropsWithoutRef<"blockquote">) => (
    <blockquote
      className="my-8 border-l border-foreground/30 pl-5 font-mono text-[15px] leading-[1.85] text-foreground"
      {...props}
    />
  ),
  hr: () => <hr className="my-12 border-border/30" />,
  strong: (props: ComponentPropsWithoutRef<"strong">) => (
    <strong className="font-semibold text-foreground" {...props} />
  ),
  a: ({ href = "", ...props }: ComponentPropsWithoutRef<"a">) => {
    const isInternal = href.startsWith("/") || href.startsWith("#");
    const cls =
      "text-foreground underline decoration-accent underline-offset-4 transition-colors hover:text-accent";
    if (isInternal) {
      return <Link href={href} className={cls} {...props} />;
    }
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cls} {...props} />
    );
  },
  img: ({ alt = "", ...props }: ComponentPropsWithoutRef<"img">) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={alt}
      className="my-8 w-full border border-border/40"
      {...props}
    />
  ),
};

export async function PostBody({ source }: { source: string }) {
  return (
    <div className="prose-blog max-w-none" data-article-body>
      <MDXRemote
        source={source}
        components={components}
        options={{
          mdxOptions: {
            rehypePlugins: [[rehypePrettyCode, prettyCodeOptions]],
          },
        }}
      />
    </div>
  );
}
