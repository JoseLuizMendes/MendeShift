import { getBlogPost, getBlogPosts } from "@/lib/blog";
import { buildLlmsTxt } from "@/lib/llms-txt";
import { localizedUrl } from "@/lib/metadata";

export interface ContextArticle {
  title: string;
  url: string;
  content: string;
}

/**
 * Contexto do assistente (F5): o llms.txt e os artigos inteiros vão no prompt,
 * sem banco de vetores. O site é pequeno o bastante para caber na janela.
 */
export function buildSiteContext(llmsTxt: string, articles: ContextArticle[]): string {
  return [
    "## Conteúdo do site",
    "",
    "Responda sobre o estúdio, serviços, cases e artigos usando só o conteúdo abaixo. Ao usar uma informação daqui, cite o link de onde ela veio (formato Markdown [título](url)). Se a resposta não estiver aqui, diga que não sabe e indique o briefing.",
    "",
    llmsTxt.trim(),
    "",
    "## Artigos do blog (texto completo)",
    "",
    ...articles.map((a) => `### ${a.title}\nFonte: ${a.url}\n\n${a.content.trim()}\n`),
  ].join("\n");
}

let cached: Promise<string> | null = null;

// shortcut: só os artigos em PT (o llms.txt também é PT); se o EN divergir, incluir os dois.
export function getSiteContext(): Promise<string> {
  cached ??= (async () => {
    const base = localizedUrl("pt");
    const articles = getBlogPosts("pt").flatMap((summary) => {
      const result = getBlogPost(summary.slug, "pt");
      return result
        ? [{ title: summary.title, url: `${base}/blog/${summary.slug}`, content: result.post.content }]
        : [];
    });
    return buildSiteContext(await buildLlmsTxt(), articles);
  })().catch((error) => {
    cached = null; // não prende uma falha no cache
    throw error;
  });
  return cached;
}
