import { buildLlmsTxt } from "@/lib/llms-txt";

/**
 * /llms.txt — resumo do site em Markdown para assistentes de IA
 * (convenção llmstxt.org). O texto vem de lib/llms-txt.ts.
 *
 * Fica no topo de app/ pelo mesmo motivo de sitemap.ts e dos feeds: o
 * middleware do next-intl ignora paths com ponto.
 */
export const dynamic = "force-static";

export async function GET() {
  return new Response(await buildLlmsTxt(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
