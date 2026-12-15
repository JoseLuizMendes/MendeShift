This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Chatbot & Rate Limiting

O chatbot de contato usa uma API route (`src/app/api/chat/route.ts`) que chama o Gemini
com uma key **server-side** (nunca exposta no browser).

### Variáveis de ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Não | URL pública canônica (ex.: `https://mendeshift.com.br`). Alimenta canonicals, sitemap, robots, og:url e JSON-LD. Sem ela, cai no fallback `https://mendeshift.vercel.app`. Trocar o domínio = mudar esta env na Vercel e redeployar (sem commit). Ver [docs/go-live-dominio-seo.md](docs/go-live-dominio-seo.md). |
| `GEMINI_API_KEY` | Sim (se não usar n8n) | Key do Google AI Studio para o Gemini. |
| `CHATBOT_WEBHOOK_URL` | Não | Se definida, encaminha o chat para um webhook do n8n em vez do Gemini direto. |
| `UPSTASH_REDIS_REST_URL` | Não | URL do Upstash Redis para ativar o rate limiting. |
| `UPSTASH_REDIS_REST_TOKEN` | Não | Token do Upstash Redis. |

### Proteção contra abuso

Quando as credenciais do Upstash Redis estão presentes, a route aplica:

- **Limite por IP:** 5 requisições/hora por IP (sliding window) — barra o usuário abusivo.
- **Teto global diário:** 200 requisições/dia no site inteiro (fixed window) — seguro contra
  ataque distribuído com IPs rotativos, protegendo a cota do Gemini.
- **Limite de conteúdo:** mensagens acima de 2000 caracteres são rejeitadas e apenas as últimas
  10 mensagens do histórico são enviadas ao provedor por turno.

Sem as variáveis do Upstash (ex. dev local) o rate limiting é ignorado e o chat funciona normal.

### Captação de lead pelo chat

Quando o visitante informa nome + contato na conversa, o modelo anexa um bloco
`[[LEAD]]{...}[[/LEAD]]` ao final da resposta (instrução 10 de `src/lib/chat-prompt.ts`).
A route extrai o bloco antes de responder (o usuário nunca o vê) e `src/lib/chat-lead.ts`
notifica o estúdio por e-mail e posta no `CRM_WEBHOOK_URL` com `source: "chatbot"`.

> Dica de custo: mantenha o billing **desligado** no Google AI Studio. Assim, quando a cota
> gratuita acabar, a API retorna erro em vez de gerar fatura — teto natural sem surpresa.

## Captação de Leads (Briefing)

O formulário de briefing (`/contato`) envia leads pela route `src/app/api/lead/route.ts`,
que valida com o schema canônico em `src/lib/leads.ts` e notifica o estúdio por e-mail
via [Resend](https://resend.com).

### Variáveis de ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `RESEND_API_KEY` | Sim | Key do Resend para envio do e-mail de notificação. |
| `LEAD_TO_EMAIL` | Não | E-mail de destino (default: josemendess004@gmail.com). |
| `LEAD_FROM_EMAIL` | Não | Remetente verificado no Resend (default: onboarding@resend.dev). |
| `CRM_WEBHOOK_URL` | Não | Se definida, cada lead (form e chatbot) é postado nela após o e-mail — aponte para um fluxo n8n que encaminhe para Sheets/Notion/WhatsApp. |

### Proteção contra spam

- **Honeypot:** campo escondido `website` — se preenchido (bot), o envio é aceito em silêncio e descartado.
- **Limite por IP:** 3 envios/hora (Upstash, limiter separado do chat — `lead_ip`).
- **Validação zod** no servidor (schema compartilhado com o client).
- **Fallback WhatsApp:** se a API falhar, o formulário oferece link `wa.me` com o briefing serializado.

## Currículo sincronizado com o Google Docs

O link **CV** do header abre `/api/cv/<locale>`, o PDF exportado do currículo no Google Docs.
A fonte é o Docs; o site nunca escreve nele.

```
edição no Docs ─▶ Drive (files.watch) ─▶ /api/cv/webhook ─▶ QStash (+10 min, dedupe)
                                                               │
               /api/cv/check ◀─────────────────────────────────┘
               ├─ editado há < 10 min → reagenda para o fim da janela
               └─ saiu do arquivo → Redis cv:<locale> = {current, previous} + revalidateTag
/api/cv/<locale> ─▶ Data Cache (persiste entre deploys) ─▶ Drive export só após revalidar
cron diário /api/cv/renew ─▶ canal novo do Drive (dura 1 dia) + checagem de recuperação
```

- **Sem chave do Google:** Workload Identity Federation com o OIDC da Vercel (team issuer), pool
  `vercel` no projeto GCP `363096737217`, service account `mendeshift-drive` com leitura nos 2 CVs.
  A condição do provedor só aceita `project:mende-shift:environment:production`.
- **Custo por edição:** avisos do Drive não tocam o Redis; 1 GET + 1 SET no Redis e poucas
  mensagens do QStash por sessão de edição; 1 export do Drive no primeiro download seguinte.
- **IDs fixos** (`src/lib/cv.ts`): editar o arquivo, nunca recriar (regra G14 do Life_Mode).
  Arquivo na lixeira dispara um e-mail de alerta pelo Resend.
- **Primeiro uso:** depois do deploy, rode o cron `/api/cv/renew` uma vez em Vercel → Settings →
  Cron Jobs → Run, para abrir os canais sem esperar o horário.

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `CV_WEBHOOK_TOKEN` | Sim | Segredo aleatório do canal do Drive (`openssl rand -hex 32`). |
| `CRON_SECRET` | Sim | Segredo do cron; a Vercel envia no `Authorization` (`openssl rand -hex 32`). |
| `QSTASH_TOKEN` | Sim | Token do QStash (console do Upstash). |
| `QSTASH_URL` | Não | URL regional do QStash, se o console mostrar uma. |
| `QSTASH_CURRENT_SIGNING_KEY` / `QSTASH_NEXT_SIGNING_KEY` | Sim | Verificam que `/api/cv/check` foi chamado pelo QStash. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Sim | Já usadas pelo rate limit; guardam a versão atual e a anterior. |

## Medição & Presença

- **Vercel Analytics + Speed Insights:** montados no layout. Evento de conversão
  `lead_submitted` (com `serviceType`, `budgetRange`, `locale`) disparado no sucesso do
  briefing — acompanhar em Vercel → Analytics → Events.
- **Domínio próprio + Search Console + Business Profile (ações do dono):** passo a passo
  completo em **[docs/go-live-dominio-seo.md](docs/go-live-dominio-seo.md)** — registro do
  domínio, conexão na Vercel, `NEXT_PUBLIC_SITE_URL`, verificação do Search Console por **DNS TXT**
  (propriedade de Domínio, cobre todos os subdomínios) e criação do perfil no Google Business.
  Junto com o domínio próprio, o Business Profile é a maior alavanca de SEO local
  ("criação de sites em Vitória ES").

## Roadmap

- **Fase 1 (atual) — MVP Agência:** posicionamento de estúdio, `/servicos`, `/contato` com briefing,
  SEO (sitemap, robots, JSON-LD), chatbot com voz de agência.
- **Fase 2 — Credibilidade & pipeline:** integração CRM via `CRM_WEBHOOK_URL` (payload já no
  contrato de `src/lib/leads.ts`), depoimentos reais (`testimonials-section.tsx`, já pronta e
  oculta até ter quotes reais), OG images dinâmicas por case, captação estruturada pelo chatbot
  (`source: "chatbot"`), possível split de `/servicos/[slug]`. Blog nativo: **entregue** (ver seção Blog).
- **Fase 3 — Portal do cliente:** links de proposta privados (signed URLs) → autenticação +
  banco (Neon/Vercel Postgres) + status de projeto + aprovações.
- **Pré-requisito de negócio:** registrar domínio próprio (ex.: mendeshift.com.br) — SEO em
  `vercel.app` tem teto baixo. `metadataBase`, sitemap, robots e JSON-LD já leem de
  `NEXT_PUBLIC_SITE_URL`, então migrar é só setar essa env na Vercel (sem commit). Ver
  [docs/go-live-dominio-seo.md](docs/go-live-dominio-seo.md).

## AI Exploration

A rota `/pt/ai-exploration` reúne cinco estudos visuais criados no ImageGen. A galeria oferece navegação por miniaturas, setas e gesto de deslizar, com o prompt de cada imagem disponível para copiar. O ruído visual é aplicado em CSS sobre a imagem.

Os títulos, textos alternativos em português e inglês e prompts ficam em [`src/lib/lab-studies.ts`](src/lib/lab-studies.ts). Os arquivos de alta resolução ficam em [`public/portfolio/lab/`](public/portfolio/lab/), em WebP de 6.536 × 4.357 px. O navegador recebe uma versão dimensionada para a tela.

## Blog

Blog nativo, MDX versionado no repo — sem CMS, sem banco, tudo estático (SSG).
Usado deliberadamente como vitrine de arquitetura (SOLID, YAGNI, camadas testáveis).

**Como escrever:** um post é uma pasta em `content/blog/<id>/` com um arquivo por
idioma (`en.mdx` e `pt.mdx`). Frontmatter validado por zod (`slug`, `title`,
`description`, `date` `YYYY-MM-DD`, `tags[]`, `draft?`) — post malformado quebra o
build, não a produção. `slug` é **por idioma** (melhor SEO em PT); `draft: true`
aparece só em `pnpm dev`.

**Arquitetura:** `src/lib/blog.ts` é a camada de dados — funções **puras**
(parse, listagem, fallback de idioma, mapa de slug) separadas da leitura de disco.
É o seam testado por `src/lib/blog.test.ts` (Vitest — `pnpm test`). Render via
`next-mdx-remote/rsc`; syntax highlighting em build por `rehype-pretty-code` (shiki),
zero JS no cliente.

**Bilíngue com rede de segurança:** o índice de cada locale mostra só os posts
daquele idioma; um post que existe em um só idioma é servido no outro com um aviso
(`LanguageFallbackNotice`) — nunca trava a publicação. O `language-toggle` mapeia o
slug equivalente via `#lang-alternate`.

**Já tem:** posts, tags + filtro (`/blog?tag=`), RSS (`/blog/feed.xml` e
`/pt/blog/feed.xml`), OG image por post, sitemap, seção "escritos recentes" na home.

**Backlog (fora da v1):** polish de leitura (capa + tempo de leitura + relacionados),
páginas `/blog/tags/[tag]` para SEO, busca, captação de newsletter (Resend/Upstash) →
newsletter ativa (double opt-in, unsubscribe), comunidade/comentários.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
