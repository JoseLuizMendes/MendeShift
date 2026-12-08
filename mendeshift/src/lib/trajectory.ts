/**
 * Conteúdo da página /experience (trajetória do fundador).
 * Fonte: currículo do Zeca no Drive (curriculo_jose_luiz_pt / _en, lidos em 2026-12-07).
 * O cliente da TOTVS não é nomeado (decisão do Zeca, 2026-12-07).
 * Regra do Zeca (2026-12-07): só resultado fechado, no formato problema → como → o que melhorou.
 * Nada de número que cresce (chamados) nem métrica de detalhe (pedidos recuperados, etapas do funil).
 * Projetos: imagem, categoria e resumo vêm de lib/projects.ts; aqui só o destaque técnico
 * (currículo e repositórios no GitHub).
 */

export type Milestone = { year: string; title: string; detail: string; notes?: string[] };
export type Result = { title: string; problem: string; how: string; result: string };
export type System = {
  name: string;
  what: string;
  did: string;
  result: string;
  /** Resultado em destaque (ex.: −40%) e o que ele mede. */
  highlight?: { value: string; label: string };
};

export type TrajectoryData = {
  hero: {
    eyebrow: string;
    /** Título único da abertura; letras passam por trás da pessoa. */
    heading: string;
    /** Palavra do título que fica atrás da pessoa (o resto passa por cima). */
    headingBehind: string;
    title: string;
    portraitAlt: string;
    facts: { label: string; value: string }[];
    /** Título gigante, já quebrado em linhas (a animação move linha a linha). */
    titleLines: string[];
    scroll: string;
  };
  now: {
    eyebrow: string;
    title: string;
    period: string;
    statement: string;
    context: string;
    labels: { problem: string; how: string; result: string };
    results: Result[];
  };
  timeline: { eyebrow: string; title: string; items: Milestone[] };
  prodest: {
    eyebrow: string;
    title: string;
    period: string;
    statement: string;
    systems: System[];
    labels: { did: string; result: string };
  };
  projects: {
    eyebrow: string;
    title: string;
    lead: string;
    items: { slug: string; detail: string }[];
    open: string;
    self: string;
  };
  stack: { eyebrow: string; title: string; groups: { label: string; items: string[] }[] };
  /** Seção final: três cartões que se revezam na grade (esquerda, direita, esquerda). */
  next: { eyebrow: string; items: { tag: string; title: string; text: string }[]; portraitAlt: string };
  actions: { projects: string; contact: string };
};

const pt: TrajectoryData = {
  hero: {
    eyebrow: "Fundador / Trajetória",
    heading: "Do problema à solução em produção.",
    headingBehind: "à",
    title: "José Luiz Mendes",
    portraitAlt: "José Luiz Mendes de casaco preto, parado numa faixa de pedestres molhada enquanto as pessoas passam",
    facts: [
      { label: "Hoje", value: "MendeShift" },
      { label: "Base", value: "Vitória, ES" },
      { label: "Desde", value: "2024" },
    ],
    titleLines: ["José Luiz Mendes,", "engenheiro de software", "e fundador do MendeShift"],
    scroll: "Role",
  },
  now: {
    eyebrow: "01 / Agora",
    title: "TOTVS — Integrações e APIs",
    period: "Jun/2026 — hoje · Vila Velha, ES",
    statement: "Respondo pela conta de um cliente de grande porte em transportes e logística: do problema contado pelo time do cliente até a correção em produção.",
    context: "A plataforma web do cliente, a automação dos processos e a integração com o ERP Protheus. Minha frente principal é fertilizantes: cargas, pedidos e agendas, além dos painéis que a gestão usa para acompanhar a operação.",
    labels: { problem: "O problema", how: "Como resolvi", result: "O que melhorou" },
    results: [
      {
        title: "Pedidos que sumiam",
        problem: "Pedido ligado só por contrato não entrava na plataforma, sem erro e sem log. O time só sabia quando o cliente reclamava.",
        how: "Rastreei a consulta da integração com o Protheus e troquei a regra para cobrir os dois vínculos, orçamento e contrato.",
        result: "Os pedidos que faltavam voltaram e a divergência entre o ERP e a plataforma acabou.",
      },
      {
        title: "Pedidos duplicados",
        problem: "A paginação da API repetia registros. Parecia pedido duplicado e virava chamado toda vez.",
        how: "Corrigi a duplicação na origem, na paginação da API, em vez de esconder o sintoma na tela.",
        result: "Nenhuma reincidência desde a correção.",
      },
      {
        title: "Painéis em que a gestão confia",
        problem: "O painel e a tela de Cargas mostravam números diferentes. A gestão não sabia em qual confiar.",
        how: "Segui a diferença até a regra de soma, corrigi e troquei códigos de filial por nomes.",
        result: "Painel e tela mostram o mesmo número, com comparação por regional e evolução diária ano a ano.",
      },
      {
        title: "O mapa de volta",
        problem: "O mapa da roteirização saiu do ar por uma falha de cobrança na API do Google Maps. A logística ficou sem mapa.",
        how: "Resolvi a cobrança e troquei a lista de endereços em texto por um pino por pedido.",
        result: "Mapa no ar de novo, agora com cada pedido no lugar.",
      },
      {
        title: "Telas que viraram referência",
        problem: "O chamado pedia só a correção de uma regra.",
        how: "Aproveitei a entrega para modernizar a tela: multisseleção, filtro de não faturados e um funil de status mais completo.",
        result: "A gestão e a coordenação do cliente citam essas telas como referência.",
      },
    ],
  },
  timeline: {
    eyebrow: "02 / Linha do tempo",
    title: "Do primeiro lugar ao estúdio",
    items: [
      { year: "2023", title: "Ensino médio", detail: "1º lugar no ES e 17º no Brasil, no Colégio Sagrado Coração de Maria." },
      {
        year: "2024",
        title: "PRODEST e FAESA",
        detail: "Analista de sistemas no Governo do ES e início de Ciência da Computação na FAESA.",
        notes: ["Lógica de Programação — USP", "Engenharia de Prompts"],
      },
      {
        year: "2025",
        title: "Pré-mestrado em IA",
        detail: "Pré-mestrado internacional em Inteligência Artificial pela Faculdade Hub.",
        notes: ["PMI — IA para Negócios"],
      },
      {
        year: "2026",
        title: "TOTVS",
        detail: "Integrações e APIs em produção para um cliente de logística.",
        notes: ["LGPD — TOTVS", "Cibersegurança — Google", "Next.js App Router Fundamentals — Vercel"],
      },
      { year: "2026", title: "MendeShift", detail: "Fundei o estúdio: sites e sistemas web de ponta a ponta, do esboço ao lançamento." },
    ],
  },
  prodest: {
    eyebrow: "03 / Governo do ES",
    title: "PRODEST — Analista de sistemas",
    period: "Out/2024 — Jun/2026 · Vitória, ES",
    statement: "Na agência de TI do Espírito Santo, trabalhei em cinco sistemas que atendem mais de 1 milhão de servidores e cidadãos.",
    labels: { did: "Como resolvi", result: "O que melhorou" },
    systems: [
      {
        name: "SIARHES",
        what: "Gestão de pessoas do estado: mais de 95 mil vínculos de ativos, aposentados e pensionistas dos três poderes.",
        did: "Conduzi a descoberta e a análise de integrações: entrevistei as áreas envolvidas e mapeei sistemas antigos sem documentação. Desenhei o plano de modernização.",
        result: "O prazo de entrega do RAÍZES, o sistema sucessor, caiu de 15 para 9 dias. Santa Catarina adotou o plano como modelo.",
        highlight: { value: "−40%", label: "no prazo de entrega" },
      },
      {
        name: "Portal do Servidor",
        what: "O principal portal de autoatendimento dos servidores estaduais.",
        did: "Assumi a liderança técnica da governança de código e eliminei os problemas críticos apontados pela análise.",
        result: "De abaixo do padrão para nota A no SonarQube em todas as categorias, em 100% dos repositórios revisados.",
        highlight: { value: "Nota A", label: "em 100% dos repositórios revisados" },
      },
      {
        name: "Concursos",
        what: "O envio de e-mails que avisa os candidatos sobre as provas de concurso público.",
        did: "Achei e corrigi a falha crítica no envio. Corrigi também regras que rejeitavam candidatos válidos e geravam escalonamento ao jurídico.",
        result: "Um processo seletivo estadual destravado.",
      },
      {
        name: "Seleção ES",
        what: "A nova geração da plataforma de concursos do estado.",
        did: "Projetei os testes de unidade e de integração e corrigi defeitos no front-end em Vue.js, nos fluxos dos candidatos.",
        result: "Menos incidentes em produção.",
      },
      {
        name: "SECONT e processo",
        what: "A secretaria de auditoria financeira do estado e o dia a dia do time.",
        did: "Criei views SQL e dicionários de dados que reorganizaram as consultas do banco. Implantei CI/CD e Git Flow no Azure DevOps.",
        result: "Minha modelagem em UML virou material de integração do time da próxima geração de um sistema do governo.",
      },
    ],
  },
  projects: {
    eyebrow: "04 / Projetos",
    title: "Projetos próprios",
    lead: "Desenhados e construídos por mim, do layout ao banco de dados, com gente real usando.",
    open: "Ver case",
    items: [
      { slug: "dr-gabriel-cavalcante-web", detail: "Site da clínica e hub da equipe no mesmo sistema: agenda, pacientes, serviços e horários de duas unidades, com testes de unidade e ponta a ponta." },
      { slug: "mendebot", detail: "Bot de Telegram em produção no Google Cloud Run: fila de ofertas no PostgreSQL, publicação por horário e painel web. O site tem uma cabeça de robô em 3D guiada pela rolagem." },
      { slug: "belessence", detail: "Loja e agenda do salão no mesmo painel. Um bloqueio no banco impede que duas reservas ocupem o mesmo horário." },
      { slug: "bipday", detail: "App instalável para pessoas com TDAH, com notificações no celular, contas separadas por usuário e rotinas que se repetem." },
      { slug: "wedding-platform", detail: "Pagamentos reais pelo Mercado Pago, confirmação de presença e galeria em que os convidados enviam as fotos." },
    ],
    self: "E este site: 99/100 no Real Experience Score, 8 ms até responder ao primeiro toque e nenhum deslocamento de layout, medidos com visitantes reais no Vercel Speed Insights.",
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
    eyebrow: "06 / Daqui pra frente",
    items: [
      { tag: "Foco", title: "Sites que prendem a atenção.", text: "Web design de alto padrão: bonito, rápido e com uma experiência que o visitante lembra." },
      { tag: "Sistemas", title: "Da tela ao banco de dados.", text: "Sistemas web inteiros, desenhados e construídos por mim, do layout ao banco." },
      { tag: "Ferramentas", title: "IA a favor de quem me contrata.", text: "Uso Claude e GPT para tirar o melhor dessas ferramentas, do esboço ao lançamento." },
    ],
    portraitAlt: "Retrato em preto e branco de José Luiz Mendes, de perfil",
  },
  actions: { projects: "Ver projetos", contact: "Iniciar projeto" },
};

const en: TrajectoryData = {
  hero: {
    eyebrow: "Founder / Background",
    heading: "From the problem to the fix in production.",
    headingBehind: "to",
    title: "José Luiz Mendes",
    portraitAlt: "José Luiz Mendes in a black coat, standing still on a wet crosswalk as people walk past",
    facts: [
      { label: "Now", value: "MendeShift" },
      { label: "Based in", value: "Vitória, Brazil" },
      { label: "Since", value: "2024" },
    ],
    titleLines: ["José Luiz Mendes,", "software engineer", "and founder of MendeShift"],
    scroll: "Scroll",
  },
  now: {
    eyebrow: "01 / Now",
    title: "TOTVS — Integrations and APIs",
    period: "Jun 2026 — now · Vila Velha, Brazil",
    statement: "I own the account of a large transportation and logistics client: from the problem the client's team describes to the fix in production.",
    context: "The client's web platform, process automation and the integration with the Protheus ERP. My main front is fertilizers: loads, orders and schedules, plus the dashboards management uses to follow the operation.",
    labels: { problem: "The problem", how: "How I solved it", result: "What improved" },
    results: [
      {
        title: "Orders that vanished",
        problem: "Orders linked only by contract never reached the platform, with no error or log. The team found out when the client complained.",
        how: "I traced the Protheus integration query and changed the rule to cover both links, quote and contract.",
        result: "The missing orders came back and the mismatch between the ERP and the platform ended.",
      },
      {
        title: "Duplicate orders",
        problem: "API pagination repeated records. It looked like duplicate orders and opened a ticket every time.",
        how: "I fixed the duplication at the source, in the API pagination, instead of hiding the symptom on screen.",
        result: "It hasn't happened again since the fix.",
      },
      {
        title: "Dashboards management trusts",
        problem: "The dashboard and the Loads screen showed different numbers. Management didn't know which to trust.",
        how: "I followed the gap down to the aggregation rule, fixed it and swapped branch codes for names.",
        result: "Dashboard and screen show the same number, with regional comparison and daily year-over-year trends.",
      },
      {
        title: "The map is back",
        problem: "The routing map went down over a Google Maps API billing failure. Logistics had no map.",
        how: "I fixed billing and replaced the text address list with one pin per order.",
        result: "The map is live again, now with every order in place.",
      },
      {
        title: "Screens that became the reference",
        problem: "The ticket asked only for a rule fix.",
        how: "I used the delivery to modernize the screen: multi-select, an unbilled filter and a fuller status funnel.",
        result: "The client's management and coordinators cite those screens as a reference.",
      },
    ],
  },
  timeline: {
    eyebrow: "02 / Timeline",
    title: "From first place to the studio",
    items: [
      { year: "2023", title: "High school", detail: "1st place in Espírito Santo and 17th in Brazil, at Colégio Sagrado Coração de Maria." },
      {
        year: "2024",
        title: "PRODEST and FAESA",
        detail: "Systems analyst for the Espírito Santo government and the start of a Computer Science degree at FAESA.",
        notes: ["Programming Logic — USP", "Prompt Engineering"],
      },
      {
        year: "2025",
        title: "AI pre-master's",
        detail: "International pre-master's in Artificial Intelligence at Faculdade Hub.",
        notes: ["PMI — AI for Business"],
      },
      {
        year: "2026",
        title: "TOTVS",
        detail: "Integrations and APIs in production for a logistics client.",
        notes: ["LGPD — TOTVS", "Cybersecurity — Google", "Next.js App Router Fundamentals — Vercel"],
      },
      { year: "2026", title: "MendeShift", detail: "I founded the studio: websites and web systems end to end, from first sketch to launch." },
    ],
  },
  prodest: {
    eyebrow: "03 / State government",
    title: "PRODEST — Systems analyst",
    period: "Oct 2024 — Jun 2026 · Vitória, Brazil",
    statement: "At Espírito Santo's state IT agency, I worked on five systems serving over 1 million public servants and citizens.",
    labels: { did: "How I solved it", result: "What improved" },
    systems: [
      {
        name: "SIARHES",
        what: "The state HR system: over 95k records of active, retired and pensioner staff across the three branches.",
        did: "I led discovery and integration analysis, interviewing stakeholders and mapping undocumented legacy systems. I designed the modernization roadmap.",
        result: "Delivery time for RAÍZES, the successor system, fell from 15 to 9 days. Santa Catarina adopted the roadmap as its model.",
        highlight: { value: "−40%", label: "delivery time" },
      },
      {
        name: "Portal do Servidor",
        what: "The main self-service portal for state employees.",
        did: "I took technical lead of code governance and removed the critical issues flagged by analysis.",
        result: "From below standard to SonarQube grade A in every category, across 100% of reviewed repositories.",
        highlight: { value: "Grade A", label: "across 100% of reviewed repositories" },
      },
      {
        name: "Public exams",
        what: "The email pipeline that tells candidates about public exam dates.",
        did: "I found and fixed the critical delivery failure, plus rules that rejected valid candidates and caused legal escalations.",
        result: "A state-wide selection process unblocked.",
      },
      {
        name: "Seleção ES",
        what: "The new generation of the state's recruitment platform.",
        did: "I designed unit and integration test suites and fixed Vue.js front-end defects in candidate flows.",
        result: "Fewer production incidents.",
      },
      {
        name: "SECONT and process",
        what: "The state's financial audit office and the team's daily work.",
        did: "I built SQL views and data dictionaries that restructured database queries, and set up CI/CD and Git Flow on Azure DevOps.",
        result: "My UML models became onboarding material for the team building the next generation of a government system.",
      },
    ],
  },
  projects: {
    eyebrow: "04 / Projects",
    title: "Own projects",
    lead: "Designed and built by me, from layout to database, with real people using them.",
    open: "View case",
    items: [
      { slug: "dr-gabriel-cavalcante-web", detail: "The clinic's website and the team's hub in one system: schedule, patients, services and hours for two locations, with unit and end-to-end tests." },
      { slug: "mendebot", detail: "A Telegram bot in production on Google Cloud Run: an offer queue in PostgreSQL, scheduled publishing and a web panel. Its site has a 3D robot head driven by the scroll." },
      { slug: "belessence", detail: "Store and salon booking in one panel. A database lock keeps two bookings from claiming the same slot." },
      { slug: "bipday", detail: "An installable app for people with ADHD, with phone notifications, per-user accounts and recurring routines." },
      { slug: "wedding-platform", detail: "Real payments through Mercado Pago, RSVP and a gallery where guests upload their photos." },
    ],
    self: "And this site: 99/100 Real Experience Score, 8 ms to respond to the first tap and zero layout shift, measured with real visitors on Vercel Speed Insights.",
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
    eyebrow: "06 / From here on",
    items: [
      { tag: "Focus", title: "Sites that hold attention.", text: "High-end web design: beautiful, fast and with an experience visitors remember." },
      { tag: "Systems", title: "From screen to database.", text: "Whole web systems, designed and built by me, from layout to database." },
      { tag: "Tools", title: "AI working for my clients.", text: "I use Claude and GPT to get the best out of these tools, from first sketch to launch." },
    ],
    portraitAlt: "Black-and-white profile portrait of José Luiz Mendes",
  },
  actions: { projects: "See projects", contact: "Start a project" },
};

export function getTrajectory(locale: string): TrajectoryData {
  return locale === "pt" ? pt : en;
}
