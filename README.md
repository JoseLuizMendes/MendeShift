# MendeShift

<p align="center"><img src="assets/art-mendeshift.jpg" width="100%" alt="Brand board do MendeShift: a marca MS com o nome e a frase do estúdio, o site num MacBook e num iPhone, a visão de túnel dos cases e os serviços"/></p>

Site do MendeShift, o estúdio digital de José Luiz Mendes, engenheiro de software em Vitória, ES. Reúne os serviços do estúdio, estudos de caso, artigos técnicos e experimentos de imagem no navegador, em português e inglês.

**[mende-shift.vercel.app](https://mende-shift.vercel.app/)** · [Cases](https://mende-shift.vercel.app/projetos) · [Blog](https://mende-shift.vercel.app/blog) · [AI Exploration](https://mende-shift.vercel.app/ai-exploration) · [Trajetória](https://mende-shift.vercel.app/experience)

## O que tem no site

- **Cases** com o contexto de cada projeto, as decisões de engenharia e composições das interfaces reais.
- **Trajetória** do fundador, com textos e títulos que entram conforme a rolagem (GSAP SplitText e ScrollTrigger).
- **Blog bilíngue** em MDX versionado no repositório, editável pelo painel Keystatic em `/keystatic`, com RSS, tags, imagem de compartilhamento por post e rascunho em inglês gerado automaticamente a partir do post em português.
- **AI Exploration**, galeria com cinco estudos visuais e o prompt de cada imagem para copiar.
- **Assistente de contato** com Gemini, limite por IP e teto diário, que registra o pedido de retorno (lead) quando o visitante deixa nome e contato.
- **Briefing** com validação no servidor, honeypot, limite por IP e WhatsApp de reserva se a API cair.
- **Currículo sempre atual:** o link CV entrega o PDF exportado do Google Docs, atualizado alguns minutos depois de cada edição, sem chave de serviço do Google guardada no projeto.
- **`/llms.txt`** gerado no build com serviços, cases, artigos e FAQ, para assistentes de IA citarem o site.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Framework | Next.js 16 (App Router) · React 19 · TypeScript |
| Estilo | Tailwind CSS 4 |
| Animação | GSAP · Lenis · shaders WebGL |
| Idiomas | next-intl (pt e en) |
| Conteúdo | MDX · Keystatic · next-mdx-remote · rehype-pretty-code |
| Formulários | React Hook Form · Zod |
| E-mail | Resend |
| Fila e cache | Upstash Redis · Upstash QStash |
| IA | Google Gemini |
| Medição | Vercel Analytics · Speed Insights |
| Testes | Vitest |
| Deploy | Vercel |

## Engenharia

- **Dados com teste:** a camada do blog (`src/lib/blog.ts`) separa as funções puras da leitura de disco, e post com frontmatter inválido quebra o build, não a produção.
- **Segurança:** CSP própria para o site e outra para o painel, chaves só no servidor, rate limit com Upstash, validação com Zod no chat e no briefing, e token ou assinatura do QStash nas rotas do currículo.
- **Desempenho:** imagens AVIF/WebP com `srcset`, highlight de código no build (zero JS no cliente) e dicas de compilação do V8 nos chunks de abertura.
- **Custo:** o assistente manda ao Gemini só as instruções, as últimas 4 mensagens e um teto de 400 tokens por resposta. Um teste trava esses limites.

## Rodando localmente

Requer Node.js e pnpm. O app fica em `mendeshift/`.

```bash
cd mendeshift
pnpm install
pnpm dev        # http://localhost:3000
pnpm test       # Vitest
pnpm build
```

Sem variáveis de ambiente o site abre normalmente; chat, briefing e currículo precisam das chaves descritas no [README do app](mendeshift/README.md).

## Licença

[MIT](LICENSE).
