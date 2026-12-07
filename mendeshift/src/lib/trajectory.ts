/**
 * Conteúdo da página /experience (trajetória do fundador).
 * Fonte: currículo do Zeca no Drive (curriculo_jose_luiz_pt / _en, lidos em 2026-12-07).
 * O cliente da TOTVS não é nomeado (decisão do Zeca, 2026-12-07).
 * Chamados resolvidos: WomDesk, agente do Zeca, consulta de 2026-12-07 (63). O número cresce:
 * atualizar junto com o currículo.
 * Projetos: imagem, categoria e resumo vêm de lib/projects.ts; aqui só o destaque técnico
 * (currículo e repositórios no GitHub).
 */

export type Stat = { value: number; prefix?: string; suffix?: string; label: string };
export type Milestone = { year: string; title: string; detail: string };
export type Case = { title: string; problem: string; action: string; result: string };
export type System = { name: string; what: string; did: string; result: string; stat?: string };

export type TrajectoryData = {
  hero: {
    eyebrow: string;
    title: string;
    lead: string;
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
    stats: Stat[];
    casesLabel: string;
    cases: Case[];
    labels: { problem: string; action: string; result: string };
    habits: { title: string; text: string }[];
  };
  timeline: { eyebrow: string; title: string; items: Milestone[] };
  prodest: {
    eyebrow: string;
    title: string;
    period: string;
    statement: string;
    stats: Stat[];
    systems: System[];
    labels: { did: string; result: string };
  };
  projects: {
    eyebrow: string;
    title: string;
    lead: string;
    items: { slug: string; detail: string }[];
    open: string;
    self: { eyebrow: string; title: string; text: string; stats: { value: string; label: string }[] };
  };
  stack: { eyebrow: string; title: string; groups: { label: string; items: string[] }[] };
  next: { eyebrow: string; title: string; text: string; portraitAlt: string };
  actions: { projects: string; contact: string };
};

const pt: TrajectoryData = {
  hero: {
    eyebrow: "Fundador / Trajetória",
    title: "José Luiz Mendes",
    lead: "Engenheiro de software. Na TOTVS, cuido de uma plataforma de logística em produção. No MendeShift, desenho e construo sites e sistemas web de ponta a ponta.",
    portraitAlt: "José Luiz Mendes de suéter preto, braços cruzados sobre a mesa, olhando para o lado",
    facts: [
      { label: "Hoje", value: "TOTVS · MendeShift" },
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
    stats: [
      { value: 44, label: "pedidos recuperados (77 itens)" },
      { value: 6, label: "etapas no funil de status (eram 4)" },
    ],
    casesLabel: "O que resolvi",
    labels: { problem: "Problema", action: "O que fiz", result: "Resultado" },
    cases: [
      {
        title: "Pedidos × Protheus",
        problem: "Pedido ligado só por contrato não entrava na plataforma, sem erro e sem log. O time só sabia quando o cliente reclamava.",
        action: "Troquei a regra da consulta para cobrir os dois vínculos, orçamento e contrato.",
        result: "44 pedidos (77 itens, cerca de 1,7% da base) voltaram. A divergência parou.",
      },
      {
        title: "Tela de Pedidos",
        problem: "A paginação da API repetia registros. Parecia pedido duplicado e virava chamado toda vez.",
        action: "Corrigi a duplicação na origem.",
        result: "Nenhuma reincidência desde a correção.",
      },
      {
        title: "Cargas",
        problem: "Venda direta e varejo apareciam separadas. O time somava à mão para ver a operação real.",
        action: "Unifiquei o fluxo das duas, separando só no faturamento.",
        result: "Uma visão só da operação, na tela e no painel.",
      },
      {
        title: "Agendas",
        problem: "O operador não sabia quais veículos já tinham voltado sem conferir à mão ou ligar para o motorista.",
        action: "Fiz a tela identificar sozinha o veículo disponível para uma nova rota.",
        result: "A informação aparece na tela de Processar Agenda.",
      },
      {
        title: "Roteirização",
        problem: "O mapa saiu do ar por uma falha de cobrança na API do Google Maps. A logística ficou sem mapa.",
        action: "Resolvi a cobrança e troquei a lista de endereços em texto por um pino por pedido.",
        result: "Mapa de volta, agora com cada pedido no lugar.",
      },
      {
        title: "Painéis",
        problem: "O painel e a tela de Cargas mostravam números diferentes. A gestão não sabia em qual confiar.",
        action: "Rastreei até a regra de soma, corrigi e troquei códigos de filial por nomes.",
        result: "Números iguais, comparação por regional e evolução diária ano a ano.",
      },
      {
        title: "Da planilha para a plataforma",
        problem: "A operação rodava 100% em planilha antes da plataforma.",
        action: "Apoiei a migração mantendo a lógica de tela que o time já conhecia.",
        result: "Controle de acesso por papel e por filial.",
      },
      {
        title: "Interface além do chamado",
        problem: "Chamado pedia só a correção de uma regra.",
        action: "Aproveitei para modernizar a tela: multisseleção, filtro de não faturados, funil de 4 para 6 etapas.",
        result: "A gestão e a coordenação do cliente citam essas telas como referência.",
      },
    ],
    habits: [
      { title: "Publicação", text: "Publico pacotes do ERP (ADVPL) no horário de almoço dos operadores, com a TI de plantão. Nunca no fim do expediente nem na sexta à tarde." },
      { title: "Incidentes", text: "Investigo incidentes em produção por log e consulta direta ao banco até a causa raiz, e entrego a correção, não só o diagnóstico." },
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
    statement: "Na agência de TI do Espírito Santo, trabalhei em cinco sistemas que atendem mais de 1 milhão de servidores e cidadãos.",
    stats: [
      { value: 95, suffix: " mil", label: "vínculos no SIARHES" },
      { value: 40, prefix: "−", suffix: "%", label: "no prazo de entrega (15 → 9 dias)" },
      { value: 100, suffix: "%", label: "dos repositórios com nota A no SonarQube" },
    ],
    labels: { did: "O que fiz", result: "Resultado" },
    systems: [
      {
        name: "SIARHES",
        what: "Gestão de pessoas do estado: mais de 95 mil vínculos de ativos, aposentados e pensionistas dos três poderes.",
        did: "Conduzi a descoberta e a análise de integrações: entrevistei as áreas envolvidas e mapeei sistemas antigos sem documentação. Desenhei o plano de modernização.",
        result: "O prazo de entrega do RAÍZES, o sistema sucessor, caiu de 15 para 9 dias. Santa Catarina adotou o plano como modelo.",
        stat: "−40%",
      },
      {
        name: "Portal do Servidor",
        what: "O principal portal de autoatendimento dos servidores estaduais.",
        did: "Assumi a liderança técnica da governança de código e eliminei os problemas críticos apontados pela análise.",
        result: "De abaixo do padrão para nota A no SonarQube em todas as categorias, em 100% dos repositórios revisados.",
        stat: "A",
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
      { slug: "belessence", detail: "Loja e agenda do salão no mesmo painel. Um bloqueio no banco impede que duas reservas ocupem o mesmo horário." },
      { slug: "bipday", detail: "App instalável para pessoas com TDAH, com notificações no celular, contas separadas por usuário e rotinas que se repetem." },
      { slug: "wedding-platform", detail: "Pagamentos reais pelo Mercado Pago, confirmação de presença e galeria em que os convidados enviam as fotos." },
    ],
    self: {
      eyebrow: "E este site",
      title: "MendeShift",
      text: "Medido com visitantes reais no Vercel Speed Insights. GSAP e Lenis no lugar de bibliotecas de rolagem prontas, para manter a página leve.",
      stats: [
        { value: "99/100", label: "Real Experience Score" },
        { value: "8 ms", label: "até responder ao primeiro toque" },
        { value: "0", label: "deslocamento de layout" },
      ],
    },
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
    title: "Sites que prendem a atenção. Sistemas inteiros.",
    text: "Meu foco é web design de alto padrão: sites bonitos, rápidos e com uma experiência que o visitante lembra. E sistemas da tela ao banco. Uso Claude e GPT para tirar o melhor dessas ferramentas a favor de quem me contrata.",
    portraitAlt: "Retrato em preto e branco de José Luiz Mendes, de perfil",
  },
  actions: { projects: "Ver projetos", contact: "Iniciar projeto" },
};

const en: TrajectoryData = {
  hero: {
    eyebrow: "Founder / Background",
    title: "José Luiz Mendes",
    lead: "Software engineer. At TOTVS, I run a logistics platform in production. At MendeShift, I design and build websites and web systems end to end.",
    portraitAlt: "José Luiz Mendes in a black sweater, arms crossed on the table, looking aside",
    facts: [
      { label: "Now", value: "TOTVS · MendeShift" },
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
    stats: [
      { value: 44, label: "orders recovered (77 items)" },
      { value: 6, label: "stages in the status funnel (was 4)" },
    ],
    casesLabel: "What I solved",
    labels: { problem: "Problem", action: "What I did", result: "Result" },
    cases: [
      {
        title: "Orders × Protheus",
        problem: "Orders linked only by contract never reached the platform, with no error or log. The team found out when the client complained.",
        action: "I changed the query rule to cover both links, quote and contract.",
        result: "44 orders (77 items, about 1.7% of the base) came back. The mismatch stopped.",
      },
      {
        title: "Orders screen",
        problem: "API pagination repeated records. It looked like duplicate orders and opened a ticket every time.",
        action: "I fixed the duplication at the source.",
        result: "It hasn't happened again.",
      },
      {
        title: "Loads",
        problem: "Direct and retail sales showed up apart. The team added them by hand to see the real operation.",
        action: "I merged both flows, splitting them only at billing.",
        result: "One view of the operation, on screen and on the dashboard.",
      },
      {
        title: "Schedules",
        problem: "Operators couldn't tell which vehicles were back without checking by hand or calling the driver.",
        action: "The screen now flags vehicles available for a new route.",
        result: "The answer is right on the Process Schedule screen.",
      },
      {
        title: "Routing",
        problem: "The map went down over a Google Maps API billing failure. Logistics had no map.",
        action: "I fixed billing and replaced the text address list with one pin per order.",
        result: "The map is back, with every order in place.",
      },
      {
        title: "Dashboards",
        problem: "The dashboard and the Loads screen showed different numbers. Management didn't know which to trust.",
        action: "I traced it to the aggregation rule, fixed it and swapped branch codes for names.",
        result: "Matching numbers, regional comparison and daily year-over-year trends.",
      },
      {
        title: "From spreadsheet to platform",
        problem: "The operation ran 100% on spreadsheets before the platform.",
        action: "I supported the migration while keeping the screen logic the team already knew.",
        result: "Role- and branch-based access control.",
      },
      {
        title: "UI beyond the ticket",
        problem: "A ticket asked only for a rule fix.",
        action: "I also modernized the screen: multi-select, an unbilled filter, a funnel from 4 to 6 stages.",
        result: "The client's management cites those screens as a reference.",
      },
    ],
    habits: [
      { title: "Releases", text: "I ship ERP packages (ADVPL) at the operators' lunch break, with IT on call. Never at closing time or on a Friday afternoon." },
      { title: "Incidents", text: "I investigate production incidents through logs and direct database queries down to the root cause, and deliver the fix, not just the diagnosis." },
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
    period: "Oct 2024 — Jun 2026 · Vitória, Brazil",
    statement: "At Espírito Santo's state IT agency, I worked on five systems serving over 1 million public servants and citizens.",
    stats: [
      { value: 95, suffix: "k", label: "employment records in SIARHES" },
      { value: 40, prefix: "−", suffix: "%", label: "delivery time (15 → 9 days)" },
      { value: 100, suffix: "%", label: "of repositories at SonarQube grade A" },
    ],
    labels: { did: "What I did", result: "Result" },
    systems: [
      {
        name: "SIARHES",
        what: "The state HR system: over 95k records of active, retired and pensioner staff across the three branches.",
        did: "I led discovery and integration analysis, interviewing stakeholders and mapping undocumented legacy systems. I designed the modernization roadmap.",
        result: "Delivery time for RAÍZES, the successor system, fell from 15 to 9 days. Santa Catarina adopted the roadmap as its model.",
        stat: "−40%",
      },
      {
        name: "Portal do Servidor",
        what: "The main self-service portal for state employees.",
        did: "I took technical lead of code governance and removed the critical issues flagged by analysis.",
        result: "From below standard to SonarQube grade A in every category, across 100% of reviewed repositories.",
        stat: "A",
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
      { slug: "belessence", detail: "Store and salon booking in one panel. A database lock keeps two bookings from claiming the same slot." },
      { slug: "bipday", detail: "An installable app for people with ADHD, with phone notifications, per-user accounts and recurring routines." },
      { slug: "wedding-platform", detail: "Real payments through Mercado Pago, RSVP and a gallery where guests upload their photos." },
    ],
    self: {
      eyebrow: "And this site",
      title: "MendeShift",
      text: "Measured with real visitors on Vercel Speed Insights. GSAP and Lenis instead of ready-made scroll libraries, to keep the page light.",
      stats: [
        { value: "99/100", label: "Real Experience Score" },
        { value: "8 ms", label: "to respond to the first tap" },
        { value: "0", label: "layout shift" },
      ],
    },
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
    title: "Sites that hold attention. Whole systems.",
    text: "My focus is high-end web design: beautiful, fast websites with an experience visitors remember. And systems from screen to database. I use Claude and GPT to get the best out of these tools for the people who hire me.",
    portraitAlt: "Black-and-white profile portrait of José Luiz Mendes",
  },
  actions: { projects: "See projects", contact: "Start a project" },
};

export function getTrajectory(locale: string): TrajectoryData {
  return locale === "pt" ? pt : en;
}
