/**
 * Conteúdo da página /experience (trajetória do fundador).
 * Fonte: currículo do Zeca no Drive (curriculo_jose_luiz_pt / _en, lidos em 2026-12-07).
 * O cliente da TOTVS não é nomeado (decisão do Zeca, 2026-12-07).
 * Chamados resolvidos: WomDesk, agente do Zeca, consulta de 2026-12-07 (63). O número cresce:
 * atualizar junto com o currículo.
 */

export type Stat = { value: number; prefix?: string; suffix?: string; label: string };
export type Milestone = { year: string; title: string; detail: string };

export type TrajectoryData = {
  hero: { eyebrow: string; title: string; lead: string; portraitAlt: string };
  now: {
    eyebrow: string;
    title: string;
    period: string;
    lead: string;
    stats: Stat[];
    results: { title: string; detail: string }[];
  };
  timeline: { eyebrow: string; title: string; items: Milestone[] };
  prodest: {
    eyebrow: string;
    title: string;
    period: string;
    lead: string;
    stats: Stat[];
    results: string[];
  };
  projects: { eyebrow: string; title: string; lead: string; slugs: string[]; open: string };
  stack: { eyebrow: string; title: string; groups: { label: string; items: string[] }[] };
  next: { eyebrow: string; title: string; text: string };
  actions: { projects: string; contact: string; back: string };
};

const PROJECT_SLUGS = ["dr-gabriel-cavalcante-web", "belessence", "bipday", "wedding-platform"];

const pt: TrajectoryData = {
  hero: {
    eyebrow: "Fundador / Trajetória",
    title: "Trajetória do fundador",
    lead: "Sou José Luiz Mendes, engenheiro de software. Na TOTVS, cuido de uma plataforma de logística em produção. No MendeShift, desenho e construo sites e sistemas web.",
    portraitAlt: "José Luiz Mendes no estúdio",
  },
  now: {
    eyebrow: "01 / Agora",
    title: "TOTVS — Integrações e APIs",
    period: "Jun/2026 — hoje · Vila Velha, ES",
    lead: "Sou responsável pela conta de um cliente corporativo de transportes e logística: a plataforma web, a automação dos processos e a integração com o ERP Protheus. Cuido de cargas, pedidos, agendas e dos painéis que a gestão usa para acompanhar a operação.",
    stats: [
      { value: 63, label: "chamados resolvidos" },
      { value: 6, label: "etapas no funil de status (eram 4)" },
    ],
    results: [
      { title: "Pedidos que sumiam", detail: "Pedidos ligados só por contrato não entravam na plataforma, sem erro e sem log. Mudei a regra da consulta e eles voltaram." },
      { title: "Duplicados na listagem", detail: "A paginação repetia registros e gerava chamado toda vez. Corrigi na origem. Não voltou a acontecer." },
      { title: "Mapa da roteirização", detail: "O mapa saiu do ar por uma falha de cobrança do Google Maps. Resolvi e troquei a lista de endereços por um pino por pedido." },
      { title: "Painéis confiáveis", detail: "O painel e a tela de cargas mostravam números diferentes. Achei a regra de soma errada e corrigi." },
      { title: "Interface além do chamado", detail: "Quando o pedido era só uma regra, aproveitei para melhorar a tela. A gestão do cliente cita essas telas como referência." },
    ],
  },
  timeline: {
    eyebrow: "02 / Linha do tempo",
    title: "Do primeiro lugar ao estúdio",
    items: [
      { year: "2021", title: "Ensino médio", detail: "1º lugar no ES e 17º no Brasil, no Colégio Sagrado Coração de Maria." },
      { year: "2024", title: "PRODEST e FAESA", detail: "Analista de sistemas no Governo do ES e início de Ciência da Computação." },
      { year: "2025", title: "Pré-mestrado em IA", detail: "Pré-mestrado internacional em Inteligência Artificial pela Faculdade Hub." },
      { year: "2026", title: "TOTVS", detail: "Integrações e APIs em produção. Certificações da Vercel (Next.js), do Google (cibersegurança) e da TOTVS (LGPD)." },
      { year: "2026", title: "MendeShift", detail: "O estúdio: sites e sistemas web de ponta a ponta, do esboço ao lançamento." },
    ],
  },
  prodest: {
    eyebrow: "03 / Governo do ES",
    title: "PRODEST — Analista de sistemas",
    period: "Out/2024 — Jun/2026 · Vitória, ES",
    lead: "Na agência de TI do Espírito Santo trabalhei em cinco sistemas que atendem mais de 1 milhão de servidores e cidadãos, com qualidade de código, modernização de sistemas antigos e APIs em C# e .NET.",
    stats: [
      { value: 95, suffix: " mil", label: "vínculos no SIARHES" },
      { value: 40, prefix: "−", suffix: "%", label: "no prazo de entrega (15 → 9 dias)" },
      { value: 100, suffix: "%", label: "dos repositórios com nota A no SonarQube" },
    ],
    results: [
      "Mapeei as integrações do SIARHES, o sistema de RH do estado. O plano de modernização foi adotado por Santa Catarina como modelo.",
      "Liderei a qualidade de código do Portal do Servidor até a nota A em todas as categorias do SonarQube.",
      "Corrigi a falha que impedia o envio de e-mails a candidatos de concurso e destravei um processo seletivo estadual.",
      "Montei testes de unidade e de integração no Seleção ES, a nova plataforma de concursos.",
    ],
  },
  projects: {
    eyebrow: "04 / Projetos",
    title: "Projetos próprios",
    lead: "Projetos que desenhei e construí, do layout ao banco de dados.",
    slugs: PROJECT_SLUGS,
    open: "Ver case",
  },
  stack: {
    eyebrow: "05 / Ferramentas",
    title: "Com o que eu construo",
    groups: [
      { label: "Front-end", items: ["React", "Next.js", "TypeScript", "Tailwind CSS", "GSAP", "Vue.js"] },
      { label: "Back-end", items: ["Node.js", "C# / .NET", "Java / Spring Boot", "APIs REST", "Zod"] },
      { label: "Dados", items: ["PostgreSQL", "SQL Server", "Prisma", "Drizzle"] },
      { label: "Integrações", items: ["Protheus / ADVPL", "n8n", "Webhooks", "Mercado Pago", "Shopify"] },
      { label: "Qualidade", items: ["Vitest", "Jest", "Playwright", "SonarQube"] },
      { label: "Entrega", items: ["Docker", "CI/CD", "GitHub Actions", "Azure DevOps", "Vercel"] },
    ],
  },
  next: {
    eyebrow: "06 / Para onde vou",
    title: "Sites que prendem a atenção",
    text: "Meu foco é web design de alto padrão: sites bonitos, rápidos e com uma experiência que o visitante lembra. E sistemas inteiros, da tela ao banco. Uso Claude e GPT para tirar o melhor dessas ferramentas a favor de quem me contrata.",
  },
  actions: { projects: "Ver cases", contact: "Iniciar projeto", back: "Voltar para home" },
};

const en: TrajectoryData = {
  hero: {
    eyebrow: "Founder / Background",
    title: "The founder's background",
    lead: "I'm José Luiz Mendes, a software engineer. At TOTVS, I run a logistics platform in production. At MendeShift, I design and build websites and web systems.",
    portraitAlt: "José Luiz Mendes in the studio",
  },
  now: {
    eyebrow: "01 / Now",
    title: "TOTVS — Integrations and APIs",
    period: "Jun 2026 — now · Vila Velha, ES",
    lead: "I own a corporate transportation and logistics client account: the web platform, process automation and the integration with the Protheus ERP. I work on loads, orders, schedules and the dashboards management uses to follow the operation.",
    stats: [
      { value: 63, label: "tickets resolved" },
      { value: 6, label: "stages in the status funnel (was 4)" },
    ],
    results: [
      { title: "Orders that vanished", detail: "Orders linked only by contract never reached the platform, with no error or log. I changed the query rule and they came back." },
      { title: "Duplicates in the list", detail: "Pagination repeated records and opened a support ticket every time. Fixed at the source. It hasn't come back." },
      { title: "Routing map", detail: "The map went down over a Google Maps billing failure. I fixed it and replaced the address list with one pin per order." },
      { title: "Dashboards you can trust", detail: "The dashboard and the loads screen showed different numbers. I found the wrong aggregation rule and fixed it." },
      { title: "UI beyond the ticket", detail: "When a ticket asked only for a rule fix, I also improved the screen. The client's management cites those screens as a reference." },
    ],
  },
  timeline: {
    eyebrow: "02 / Timeline",
    title: "From first place to the studio",
    items: [
      { year: "2021", title: "High school", detail: "1st place in Espírito Santo and 17th in Brazil, at Colégio Sagrado Coração de Maria." },
      { year: "2024", title: "PRODEST and FAESA", detail: "Systems analyst for the Espírito Santo government and the start of a Computer Science degree." },
      { year: "2025", title: "AI pre-master's", detail: "International pre-master's in Artificial Intelligence at Faculdade Hub." },
      { year: "2026", title: "TOTVS", detail: "Integrations and APIs in production. Certified by Vercel (Next.js), Google (cybersecurity) and TOTVS (LGPD)." },
      { year: "2026", title: "MendeShift", detail: "The studio: websites and web systems end to end, from first sketch to launch." },
    ],
  },
  prodest: {
    eyebrow: "03 / State government",
    title: "PRODEST — Systems analyst",
    period: "Oct 2024 — Jun 2026 · Vitória, ES",
    lead: "At Espírito Santo's state IT agency I worked on five systems serving over 1 million public servants and citizens: code quality, legacy modernization and APIs in C# and .NET.",
    stats: [
      { value: 95, suffix: "k", label: "employment records in SIARHES" },
      { value: 40, prefix: "−", suffix: "%", label: "delivery time (15 → 9 days)" },
      { value: 100, suffix: "%", label: "of repositories at SonarQube grade A" },
    ],
    results: [
      "Mapped the integrations of SIARHES, the state HR system. The modernization roadmap was adopted by Santa Catarina as a model.",
      "Led code quality on Portal do Servidor up to grade A in every SonarQube category.",
      "Fixed the failure that blocked emails to exam candidates and unblocked a state-wide selection process.",
      "Built unit and integration test suites for Seleção ES, the new recruitment platform.",
    ],
  },
  projects: {
    eyebrow: "04 / Projects",
    title: "Own projects",
    lead: "Projects I designed and built, from layout to database.",
    slugs: PROJECT_SLUGS,
    open: "View case",
  },
  stack: {
    eyebrow: "05 / Tools",
    title: "What I build with",
    groups: [
      { label: "Front-end", items: ["React", "Next.js", "TypeScript", "Tailwind CSS", "GSAP", "Vue.js"] },
      { label: "Back-end", items: ["Node.js", "C# / .NET", "Java / Spring Boot", "REST APIs", "Zod"] },
      { label: "Data", items: ["PostgreSQL", "SQL Server", "Prisma", "Drizzle"] },
      { label: "Integrations", items: ["Protheus / ADVPL", "n8n", "Webhooks", "Mercado Pago", "Shopify"] },
      { label: "Quality", items: ["Vitest", "Jest", "Playwright", "SonarQube"] },
      { label: "Delivery", items: ["Docker", "CI/CD", "GitHub Actions", "Azure DevOps", "Vercel"] },
    ],
  },
  next: {
    eyebrow: "06 / Where I'm headed",
    title: "Sites that hold attention",
    text: "My focus is high-end web design: beautiful, fast websites with an experience visitors remember. And whole systems, from screen to database. I use Claude and GPT to get the best out of these tools for the people who hire me.",
  },
  actions: { projects: "View cases", contact: "Start a project", back: "Back to home" },
};

export function getTrajectory(locale: string): TrajectoryData {
  return locale === "pt" ? pt : en;
}
