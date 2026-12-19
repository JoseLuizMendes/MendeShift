# MendeShift — app

Documentação técnica do app Next.js. Visão geral do projeto no [README da raiz](../README.md).

## Comandos

```bash
pnpm install
pnpm dev     # servidor local em http://localhost:3000
pnpm test    # Vitest (src/**/*.test.ts)
pnpm lint    # ESLint
pnpm build   # build de produção
```

## Estrutura

| Pasta | Conteúdo |
| --- | --- |
| `src/app/[locale]/` | Páginas em pt (padrão, sem prefixo) e en (`/en`): home, serviços, cases, blog, trajetória, AI Exploration, contato, privacidade |
| `src/app/api/` | Rotas de servidor: `chat`, `lead`, `cv`, `keystatic` |
| `src/app/` (raiz) | `sitemap.ts`, `robots.ts`, `llms.txt`, feeds RSS (`/blog/feed.xml` e `/en/blog/feed.xml`) |
| `src/_components/` | Componentes da interface; `ui/` tem os primitivos |
| `src/lib/` | Dados e regras: blog, projetos, leads, chat, currículo, rate limit, metadados |
| `content/blog/` | Posts em MDX, uma pasta por post com `pt.mdx` e `en.mdx` |
| `messages/` | Textos da interface em pt e en (next-intl) |
| `scripts/` | Rascunho EN do blog, dicas de compilação do V8 e gerador das cidades 3D (`cidade-osm.mjs`) |
| `public/cidade/` | Binários das cidades 3D (Cariacica e Vitória) |
| `docs/` | Guias de go-live, domínio e SEO |

## Variáveis de ambiente

Nenhuma é necessária para abrir o site em desenvolvimento. Cada recurso abaixo lista as suas.

| Variável | Usada por | Obrigatória |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical, sitemap, robots, Open Graph, JSON-LD | Não (sem ela, `https://mende-shift.vercel.app`) |
| `GEMINI_API_KEY` | Assistente de contato | Sim, se não usar o n8n |
| `CHATBOT_WEBHOOK_URL` | Assistente via n8n no lugar do Gemini | Não |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Rate limit e versões do currículo | Sim em produção |
| `RESEND_API_KEY` | E-mail de lead e de alerta | Sim |
| `LEAD_TO_EMAIL` / `LEAD_FROM_EMAIL` | Destino e remetente do e-mail de lead | Não |
| `CRM_WEBHOOK_URL` | Envia cada lead (briefing e chat) a um fluxo n8n | Não |
| `NEXT_PUBLIC_MENDEBOT_URL` | Link do site do MendeBot | Não |
| `CV_WEBHOOK_TOKEN` | Segredo do canal do Google Drive | Sim, para o currículo |
| `CRON_SECRET` | Autoriza o agendamento diário da Vercel | Sim, para o currículo |
| `QSTASH_TOKEN`, `QSTASH_URL`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | Fila do currículo | Sim, para o currículo (`QSTASH_URL` opcional) |
| `KEYSTATIC_*` | Painel `/keystatic` em produção (GitHub App) | Só para editar o blog em produção |

Segredos aleatórios: `openssl rand -hex 32`.

## Assistente de contato

`src/app/api/chat/route.ts` chama o Gemini 2.5 Flash-Lite com a chave no servidor e cai para o 2.5 Flash se receber 429 ou 503. Com `CHATBOT_WEBHOOK_URL`, a conversa vai para um webhook do n8n.

- **Instruções:** `src/lib/chat-prompt.ts` (serviços, prazos, processo, pagamento e contatos).
- **Gasto de tokens:** cada pergunta leva as instruções, as últimas 4 mensagens e no máximo 400 tokens de resposta (`src/lib/rate-limit.ts`). `src/lib/chat-budget.test.ts` falha se esses limites crescerem.
- **Abuso:** com o Upstash configurado, 5 mensagens por hora por IP e 200 por dia no site inteiro. Mensagem do visitante até 2.000 caracteres. Sem o Upstash (desenvolvimento), o limite fica desligado.
- **Lead:** quando o visitante informa nome e contato, o modelo acrescenta um bloco `[[LEAD]]{...}[[/LEAD]]`. A rota remove o bloco antes de responder e `src/lib/chat-lead.ts` envia o lead por e-mail e ao `CRM_WEBHOOK_URL` com `source: "chatbot"`.
- **Plano da API:** a chave usa o plano gratuito do Google AI Studio, sem faturamento. Quando a cota acaba, a API devolve erro em vez de gerar cobrança. Nesse plano o Google pode usar as mensagens para melhorar seus produtos, e a política de privacidade e o aviso do chat dizem isso.

## Briefing

O formulário de `/contato` envia para `src/app/api/lead/route.ts`, que valida com o schema de `src/lib/leads.ts` (o mesmo do cliente) e avisa o estúdio por e-mail pelo Resend.

- Campo honeypot `website`: se vier preenchido, o envio é aceito em silêncio e descartado.
- 3 envios por hora por IP, num limitador separado do chat (`lead_ip`).
- Se a API falhar, o formulário oferece o briefing pronto num link do WhatsApp.
- O evento `lead_submitted` (tipo de serviço, faixa de orçamento, idioma) vai para o Vercel Analytics.

## Currículo sincronizado com o Google Docs

O link CV abre `/api/cv/<locale>`, o PDF exportado do currículo no Google Docs. O Docs é a fonte; o site só lê.

```
edição no Docs ─▶ Drive (files.watch) ─▶ /api/cv/webhook ─▶ QStash (+10 min, dedupe)
                                                               │
               /api/cv/check ◀─────────────────────────────────┘
               ├─ editado há < 10 min → reagenda para o fim da janela
               └─ saiu do arquivo → Redis cv:<locale> = {current, previous} + revalidateTag
/api/cv/<locale> ─▶ Data Cache (persiste entre deploys) ─▶ Drive export só após revalidar
agendamento diário /api/cv/renew ─▶ canal novo do Drive (dura 1 dia) + checagem de recuperação
```

- **Sem chave do Google no projeto:** Workload Identity Federation com o OIDC da Vercel. A service account `mendeshift-drive` só lê os 2 currículos, e o provedor só aceita o ambiente de produção do projeto `mende-shift`.
- **IDs fixos** em `src/lib/cv.ts`: o arquivo é editado, nunca recriado. Se ele for para a lixeira, o Resend manda um e-mail de alerta.
- **Primeiro uso:** depois do deploy, rode o agendamento `cv-renew` uma vez em Vercel → Schedules para abrir os canais.

## Blog

Cada post é uma pasta em `content/blog/<id>/` com `pt.mdx` e `en.mdx`. O frontmatter (`slug`, `title`, `description`, `date`, `tags`, `draft`) é validado com Zod, e post inválido quebra o build. O `slug` é por idioma; `draft: true` aparece só em `pnpm dev`.

- **Dados:** `src/lib/blog.ts` separa funções puras (parse, listagem, fallback de idioma, mapa de slug) da leitura de disco; `src/lib/blog.test.ts` cobre essa camada.
- **Render:** `next-mdx-remote/rsc` com highlight do `rehype-pretty-code` no build, sem JS no cliente.
- **Idioma faltando:** o post é servido no outro idioma com aviso (`LanguageFallbackNotice`), e o seletor de idioma leva ao slug equivalente.
- **Painel:** `/keystatic` edita os posts. Em desenvolvimento grava no disco; em produção faz commits no GitHub e só existe com o GitHub App do Keystatic configurado.
- **Rascunho EN:** quando um `pt.mdx` chega à `main`, o workflow `.github/workflows/blog-en-drafts.yml` cria o `en.mdx` que falta como rascunho.
- **Também tem:** tags com filtro (`/blog?tag=`), RSS, imagem de compartilhamento por post, sitemap e os 3 posts mais recentes na home.

## AI Exploration

`/ai-exploration` abre na tela de pastas; cada pasta tem sala própria em `/ai-exploration/<pasta>` (no sitemap). As pastas e a ordem dos slides ficam em `src/lib/lab-pastas.ts`, e cada slide mora em uma pasta só (há teste). Links antigos `/ai-exploration#<id>` abrem a pasta certa (`lab-hash-redirect.tsx`).

| Pasta | Rota | Conteúdo |
| --- | --- | --- |
| Galeria de IA | `galeria-ia` | Cinco estudos visuais com o prompt de cada imagem para copiar. Títulos, textos alternativos (pt e en) e prompts em `src/lib/lab-studies.ts`; originais em WebP de 6.536 × 4.357 px em `public/portfolio/lab/` |
| Imagens interativas | `imagens-interativas` | Fotos do site com shader WebGL (`ShaderImage`) |
| Projetos 3D | `projetos-3d` | Cenas 3D de Cariacica e de Vitória (seção abaixo) |

A sala (`src/_components/ai-exploration/sala.tsx`) passa os slides com setas, miniaturas e gesto de deslizar. Os slides são montados em `src/app/[locale]/ai-exploration/slides.ts`.

## Projetos 3D: cidades em WebGL

Dois recortes reais reconstruídos em 3D: Campo Grande, em Cariacica (~3 × 2 km, 11.784 prédios e 1.047 vias), e a orla de Vitória (~3,1 × 6,3 km, 22.325 prédios, 2.260 vias, praias, praças e 10.598 árvores). Renderer WebGL 1 próprio, sem Three.js.

- **Cena:** `src/_components/ai-exploration/cidade-cena.tsx`. Prédios em raio-x com telhados, vias com faixa, zebra e semáforos, pontes elevadas com pilares, chão de areia, grama e praça, árvores e bancos. Abre em vista de drone com névoa até o horizonte e faz um passeio com GSAP atrás de um ônibus na avenida principal. Uma vez por volta, a mesma cena aparece de dia por 2 s (branco e cinza). HUD com coordenadas, FPS, marcos e o sensor demográfico (densidade simulada de pedestres por via).
- **Simulação:** carros, ônibus, motos e pessoas andam sobre as ruas reais, com mão de direção, fila, semáforo e pessoas só na calçada; nada atravessa nada.
- **Marcos:** 8 em Cariacica e 9 em Vitória, realçados no vermelho do site. Shopping Vitória, Assembleia Legislativa e Tribunal de Justiça têm modelo próprio (blocos com alturas, cúpula e abóbadas, recortados no contorno do prédio), feito a partir de fotos.
- **Dados e geometria:** `src/lib/cidade.ts` lê o binário, simplifica, monta a geometria dentro do orçamento e roda a simulação; `src/lib/cidade.test.ts` cobre essa camada.
- **Desempenho:** a cena só carrega no slide ativo (import dinâmico) e liga no primeiro gesto do visitante (mouse, toque, rolagem ou tecla); até lá fica o pôster de `public/portfolio/lab/`. A geometria é montada num Web Worker (`cidade-worker.ts`). Teto de triângulos de 50 mil no celular e 100 mil no desktop, até 200 draw calls, e modo leve se o quadro cair abaixo de 30 FPS. Sem WebGL ou com movimento reduzido, fica o pôster. No build local, o Lighthouse de `/ai-exploration/projetos-3d` deu 89 no celular e 99 no desktop.
- **Créditos:** "© OpenStreetMap contributors" (ODbL) e "Overture Maps (Google Open Buildings, Microsoft)" aparecem na própria cena.

### Gerar os dados de novo

O binário sai de `scripts/cidade-osm.mjs`, que roda à mão, fora do build. Ruas, áreas e árvores vêm do OpenStreetMap; prédios, do Overture Maps (o OSM tem poucos prédios mapeados nesses bairros).

```bash
node scripts/cidade-osm.mjs cariacica                              # baixa ruas e prédios do OSM
node scripts/cidade-osm.mjs vitoria recorte.osm predios.geojson    # recorte salvo + prédios do Overture
```

Os prédios do Overture saem da CLI oficial (`pip install overturemaps`, `overturemaps download --bbox=… -f geojson --type=building`). O formato do binário está descrito no topo do script.

## Cases em túnel

Na home e em `/projetos`, os cases aparecem num túnel em fragment shader (`src/_components/work-tunnel.tsx`) cujas paredes são as capas dos projetos. A rolagem avança a câmera, o hover destaca o case e o clique abre a página dele. Os links também vão no HTML do servidor, e quem não tem WebGL ou pediu menos movimento vê a lista comum (`work-views.tsx`).

## Visão de IA e construção pelos agentes

- **Pessoa · IA** (`src/_components/ai-view.tsx`): controle fixo embaixo em todas as páginas. Em "IA", uma onda de pontos cobre a página e abre o leitor com o Markdown real do site (`/llms.txt`).
- **Agentic build** (`src/_components/agentic-build.tsx`): na primeira descida da sessão, as seções abaixo do hero começam vazias e os agentes "mendebot" constroem cada peça quando ela chega à tela.

## SEO e domínio

`metadataBase`, sitemap, robots e JSON-LD leem `NEXT_PUBLIC_SITE_URL`, então trocar o domínio é mudar essa variável na Vercel e fazer novo deploy, sem commit. O passo a passo de domínio próprio, Search Console e Google Business Profile está em [docs/go-live-dominio-seo.md](docs/go-live-dominio-seo.md).
