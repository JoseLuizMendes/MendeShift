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

// O painel /keystatic fala direto com o GitHub pelo navegador (GraphQL, REST e
// arquivos brutos) e carrega a fonte Inter do Google. Só essa rota recebe essas origens.
const keystaticCsp = [
  "default-src 'self'",
  scriptSrc,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://api.github.com https://raw.githubusercontent.com https://vitals.vercel-insights.com https://va.vercel-scripts.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://github.com",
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
  // Na Vercel os chunks são imutáveis por nome: se o nome não muda, a CDN segue servindo a
  // versão antiga e a dica de compilação (abaixo) não chega ao navegador. O sal muda o nome
  // de todos os chunks. Troque o valor sempre que mudar o que compile-hints escreve.
  outputHashSalt: "v8-compile-hints-1",
  compiler: {
    // Dicas de compilação do V8 nos chunks de abertura (ver scripts/compile-hints.mjs).
    // Roda aqui, e não depois do `next build`: na Vercel o adaptador copia os arquivos
    // para a saída ainda dentro do build, e um passo posterior não chegava a produção.
    runAfterProductionCompile: async ({ distDir, projectDir }) => {
      const { addCompileHints } = await import("./scripts/compile-hints.mjs");
      const marked = addCompileHints(path.resolve(projectDir, distDir));
      console.log(`compile-hints: ${marked.length} chunk(s) marcados`);
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75, 90],
  },

  // O /api/chat lê os posts do disco em runtime (contexto do assistente).
  outputFileTracingIncludes: {
    "/api/chat": ["./content/blog/**/*"],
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
        // Tudo menos o painel, que tem a própria política logo abaixo.
        source: "/((?!keystatic(?:/|$)).*)",
        headers: securityHeaders,
      },
      {
        source: "/keystatic/:path*",
        headers: securityHeaders.map((h) =>
          h.key === "Content-Security-Policy" ? { ...h, value: keystaticCsp } : h,
        ),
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
