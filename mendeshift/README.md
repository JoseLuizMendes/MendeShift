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
| `scripts/` | Rascunho EN do blog e dicas de compilação do V8 |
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

`/ai-exploration` mostra cinco estudos visuais com miniaturas, setas e gesto de deslizar, e o prompt de cada imagem para copiar. Títulos, textos alternativos (pt e en) e prompts ficam em `src/lib/lab-studies.ts`; os originais, em WebP de 6.536 × 4.357 px, em `public/portfolio/lab/`.

## SEO e domínio

`metadataBase`, sitemap, robots e JSON-LD leem `NEXT_PUBLIC_SITE_URL`, então trocar o domínio é mudar essa variável na Vercel e fazer novo deploy, sem commit. O passo a passo de domínio próprio, Search Console e Google Business Profile está em [docs/go-live-dominio-seo.md](docs/go-live-dominio-seo.md).
