import path from "node:path";
import type { NextConfig } from "next";

// Content-Security-Policy. Mantém 'unsafe-inline' em script/style porque o
// projeto usa scripts inline sem nonce (JSON-LD, bootstrap do Next) e o
// next/font injeta <style> inline; va.vercel-scripts.com cobre o Vercel
// Analytics/Speed Insights. Para endurecer depois: migrar para nonce via
// middleware e remover 'unsafe-inline'.
//
// 'unsafe-eval' só em dev: o React em modo desenvolvimento usa eval() para
// features de debug; em produção nunca usa. Sem isto, `next dev` quebra.
const isDev = process.env.NODE_ENV !== "production";
const scriptSrc = [
  "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com",
  isDev ? "'unsafe-eval'" : "",
]
  .filter(Boolean)
  .join(" ");

const csp = [
  "default-src 'self'",
  scriptSrc,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://vitals.vercel-insights.com https://va.vercel-scripts.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  reactCompiler: true,
  compiler: {
    // Dicas de compilação do V8 nos chunks de abertura (ver scripts/compile-hints.mjs).
    // Roda aqui, e não depois do `next build`: na Vercel o adaptador copia os arquivos
    // para a saída ainda dentro do build, e um passo posterior não chegava a produção.
    runAfterProductionCompile: async ({ distDir, projectDir }) => {
      const { addCompileHints } = await import("./scripts/compile-hints.mjs");
      const marked = addCompileHints(path.resolve(projectDir, distDir));
      console.log(`compile-hints: ${marked.length} chunk(s) marcados`);
      if (process.env.VERCEL) {
        // DEBUG temporário: estrutura de static/ na Vercel.
        const fs = await import("node:fs");
        const root = path.resolve(projectDir, distDir);
        console.log("compile-hints DEBUG marked:", marked.join(" "));
        console.log("compile-hints DEBUG static:", fs.readdirSync(path.join(root, "static")).join(" "));
        for (const f of marked) {
          const base = path.basename(f);
          const hits = (fs.readdirSync(root, { recursive: true }) as string[]).filter((x) => x.endsWith(base));
          console.log("compile-hints DEBUG", base, "->", hits.join(" "));
        }
      }
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75, 90],
  },

  // Não expõe a stack (remove o header X-Powered-By).
  poweredByHeader: false,

  //Caso o Docker estivesse sendo usado:
  //output: "standalone",
  // Desabilita source maps em produção para proteger a lógica compilada
  //productionBrowserSourceMaps: false,

  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },

  async redirects() {
    const retiredCases = ["barber-saas", "agendamento-api", "spring-rest-api"];
    return [
      // O feed em PT morava em /pt/blog/feed.xml quando o EN era o padrão.
      // Caminhos com ponto não passam pelo middleware, então o redirect
      // de /pt/... para a raiz precisa ser declarado aqui.
      { source: "/pt/blog/feed.xml", destination: "/blog/feed.xml", permanent: true },
      ...["", "/en"].flatMap((prefix) =>
        retiredCases.map((slug) => ({
          source: prefix + "/projetos/" + slug,
          destination: prefix + "/projetos",
          permanent: true,
        })),
      ),
    ];
  },
};

export default nextConfig;
