import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { getServerTranslations } from "@/i18n/server";

import { getProjectsByLocale } from "@/lib/projects";
import { getTrajectory, type Stat } from "@/lib/trajectory";
import { localeHref } from "@/lib/navigation";
import { pageMetadata } from "@/lib/metadata";
import { ColophonSection } from "@/_components/colophon-section";
import { TrajectoryMotion } from "@/_components/trajectory-motion";
import { Button } from "@/_components/ui/button";
import { Container } from "@/_components/ui/container";
import { Eyebrow } from "@/_components/ui/section";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getServerTranslations(locale, "meta");
  return pageMetadata({
    locale,
    path: "/experience",
    title: t("experience_title"),
    description: t("experience_desc"),
  });
}

/** Título de seção: mesma escala do SectionTitle, com as linhas reveladas por máscara. */
function Title({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <h2 className={`font-display text-4xl tracking-tight sm:text-5xl md:text-6xl lg:text-7xl ${className}`} data-tj-lines>
      {children}
    </h2>
  );
}

/** Cabeçalho de seção na grade de 12: rótulo e período em 3 colunas, título e frase em 9. */
function SectionHead({
  eyebrow,
  period,
  title,
  statement,
}: {
  eyebrow: string;
  period?: string;
  title: string;
  statement?: string;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
      <div className="lg:col-span-3">
        <Eyebrow>{eyebrow}</Eyebrow>
        {period ? <p className="mt-3 font-mono text-[11px] text-muted-foreground">{period}</p> : null}
      </div>
      <div className="lg:col-span-9">
        <Title>{title}</Title>
        {statement ? (
          <p className="mt-8 max-w-4xl text-xl leading-snug sm:text-2xl md:text-3xl" data-tj-rise>
            {statement}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function StatRow({ stats, locale }: { stats: Stat[]; locale: string }) {
  return (
    <dl className="mt-16 grid border-t border-border sm:grid-cols-3">
      {stats.map((s, i) => (
        <div
          key={s.label}
          className={`flex flex-col-reverse gap-3 border-b border-border py-8 sm:border-b-0 sm:py-10 ${i > 0 ? "sm:border-l sm:pl-8" : ""}`}
          data-tj-rise
        >
          <dt className="font-mono text-xs text-muted-foreground">{s.label}</dt>
          <dd className="font-display text-6xl leading-none tracking-tight md:text-7xl">
            {s.prefix}
            <span data-tj-count={s.value} data-tj-locale={locale}>
              {s.value.toLocaleString(locale === "pt" ? "pt-BR" : "en-US")}
            </span>
            {s.suffix}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default async function ExperiencePage({ params }: Props) {
  const { locale } = await params;
  const d = getTrajectory(locale);
  const all = getProjectsByLocale(locale);
  const projects = d.projects.items.flatMap((item) => {
    const p = all.find((x) => x.slug === item.slug);
    return p ? [{ ...p, detail: item.detail }] : [];
  });

  return (
    <>
      <div className="noise-overlay" aria-hidden="true" />
      <main id="experience-page-top" className="tj app-shell relative min-h-screen">
        {/* Abertura — molde Production Portugal (About): a foto é o cenário, o texto vive sobre o fundo escuro dela */}
        <section className="relative overflow-hidden border-b border-border/30 lg:min-h-[100svh]">
          <div className="relative aspect-[16/10] w-full overflow-hidden lg:absolute lg:inset-0 lg:aspect-auto">
            {/* 2000×1116 (16:9): na tela cheia cobre pela largura; renderiza até 100vw */}
            <Image
              src="/portfolio/founder-desk.webp"
              alt={d.hero.portraitAlt}
              fill
              sizes="100vw"
              className="tj-hero-img object-cover object-[72%_30%] lg:object-[85%_35%]"
              preload
              fetchPriority="high"
            />
          </div>
          <Container className="relative z-10 flex flex-col lg:min-h-[100svh]">
            <div className="pt-10 pb-12 lg:max-w-[44%] lg:flex-1 lg:pt-36 xl:max-w-[40%]">
              <Eyebrow>{d.hero.eyebrow}</Eyebrow>
              <h1 className="portfolio-display mt-4">{d.hero.title}</h1>
              <p className="mt-6 max-w-md font-mono text-sm leading-relaxed text-muted-foreground">{d.hero.lead}</p>
              <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
                <Button href="/contato" variant="primary" className="w-full justify-center sm:w-auto">
                  {d.actions.contact}
                </Button>
                <a
                  href="#projetos"
                  className="group inline-flex items-center justify-center gap-2 py-3 font-mono text-xs uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
                >
                  {d.actions.projects}
                  <ArrowDown aria-hidden="true" className="size-4 transition-transform group-hover:translate-y-0.5 motion-reduce:transition-none" />
                </a>
              </div>
            </div>
            {/* Faixa de fatos na base — molde Fragment (About, rodapé da abertura) */}
            <dl className="grid grid-cols-3 gap-4 border-t border-foreground/15 py-6">
              {d.hero.facts.map((f) => (
                <div key={f.label}>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">{f.label}</dt>
                  <dd className="mt-2 font-mono text-xs">{f.value}</dd>
                </div>
              ))}
            </dl>
          </Container>
        </section>

        {/* 01 Agora — TOTVS. Molde Fragment (About › About me / Why me) */}
        <section className="border-b border-border/30 py-24 md:py-32">
          <Container>
            <SectionHead eyebrow={d.now.eyebrow} period={d.now.period} title={d.now.title} statement={d.now.statement} />
            <div className="mt-8 grid lg:grid-cols-12 lg:gap-8">
              <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground lg:col-span-6 lg:col-start-4" data-tj-rise>
                {d.now.context}
              </p>
            </div>
            <StatRow stats={d.now.stats} locale={locale} />

            <p className="mt-24 font-mono text-[10px] uppercase tracking-[0.3em] text-accent">{d.now.casesLabel}</p>
            <ol className="mt-6 grid border-t border-border sm:grid-cols-2 lg:grid-cols-4">
              {d.now.cases.map((c, i) => (
                <li
                  key={c.title}
                  className="flex flex-col border-b border-border py-8 sm:px-6 sm:[&:nth-child(2n+1)]:pl-0 lg:[&:nth-child(4n+1)]:pl-0 lg:[&:not(:nth-child(4n+1))]:border-l"
                  data-tj-rise
                >
                  <span className="font-mono text-[11px] text-accent">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="mt-4 font-display text-2xl leading-tight">{c.title}</h3>
                  <dl className="mt-6 space-y-4 text-sm leading-relaxed">
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{d.now.labels.problem}</dt>
                      <dd className="mt-1 text-muted-foreground">{c.problem}</dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{d.now.labels.action}</dt>
                      <dd className="mt-1 text-muted-foreground">{c.action}</dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent">{d.now.labels.result}</dt>
                      <dd className="mt-1">{c.result}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ol>

            <div className="mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-12">
              {d.now.habits.map((h) => (
                <div key={h.title} className="border-t border-accent/60 pt-6 lg:col-span-6" data-tj-rise>
                  <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent">{h.title}</p>
                  <p className="mt-3 max-w-xl text-base leading-relaxed">{h.text}</p>
                </div>
              ))}
            </div>
          </Container>
        </section>

        {/* 02 Linha do tempo — molde Longbow (grade de ponta a ponta) */}
        <section className="border-b border-border/30 py-24 md:py-32">
          <Container>
            <SectionHead eyebrow={d.timeline.eyebrow} title={d.timeline.title} />
            <ol className="mt-16 border-t border-border">
              {d.timeline.items.map((m) => (
                <li key={m.title} className="tj-mile relative grid gap-3 border-b border-border py-8 md:grid-cols-12 md:items-baseline md:gap-8 md:py-10" data-tj-mile>
                  <span className="tj-mark absolute -top-px left-0 h-px w-full bg-accent" aria-hidden="true" />
                  <span className="tj-year font-display text-6xl leading-none tracking-tight md:col-span-3 md:text-7xl">{m.year}</span>
                  <h3 className="font-display text-2xl md:col-span-4 md:text-3xl">{m.title}</h3>
                  <p className="max-w-prose text-sm leading-relaxed text-muted-foreground md:col-span-5">{m.detail}</p>
                </li>
              ))}
            </ol>
          </Container>
        </section>

        {/* 03 PRODEST — molde Fragment (About › Approach: painéis empilhados) */}
        <section className="border-b border-border/30 py-24 md:py-32">
          <Container>
            <SectionHead eyebrow={d.prodest.eyebrow} period={d.prodest.period} title={d.prodest.title} statement={d.prodest.statement} />
            <StatRow stats={d.prodest.stats} locale={locale} />
            <ol className="mt-20 space-y-4">
              {d.prodest.systems.map((s, i) => (
                <li
                  key={s.name}
                  className="tj-panel border border-border bg-card"
                  style={{ "--i": i } as React.CSSProperties}
                >
                  {/* Faixa do título: é o que fica à mostra quando o próximo painel sobe por cima */}
                  <div className="flex items-baseline gap-4 border-b border-border px-6 py-4 sm:px-10">
                    <span className="font-mono text-[11px] text-accent">{String(i + 1).padStart(2, "0")}</span>
                    <h3 className="font-display text-2xl tracking-tight md:text-3xl">{s.name}</h3>
                  </div>
                  <div className="grid gap-8 p-6 sm:p-10 lg:min-h-[18rem] lg:grid-cols-12 lg:gap-10">
                    <div className="flex flex-col justify-between gap-8 lg:col-span-5">
                      <p className="text-lg leading-snug md:text-xl">{s.what}</p>
                      {s.stat ? <p className="font-display text-7xl leading-none text-accent md:text-8xl">{s.stat}</p> : null}
                    </div>
                    <dl className="grid content-start gap-6 border-t border-border pt-6 text-sm leading-relaxed md:grid-cols-2 lg:col-span-7 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
                      <div>
                        <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{d.prodest.labels.did}</dt>
                        <dd className="mt-2 text-muted-foreground">{s.did}</dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent">{d.prodest.labels.result}</dt>
                        <dd className="mt-2 text-base">{s.result}</dd>
                      </div>
                    </dl>
                  </div>
                </li>
              ))}
            </ol>
          </Container>
        </section>

        {/* 04 Projetos — cards com a imagem do case */}
        <section id="projetos" className="scroll-mt-24 border-b border-border/30 py-24 md:py-32">
          <Container>
            <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
              <div className="lg:col-span-3">
                <Eyebrow>{d.projects.eyebrow}</Eyebrow>
              </div>
              <div className="lg:col-span-9">
                <Title>{d.projects.title}</Title>
                <p className="mt-6 max-w-2xl font-mono text-sm leading-relaxed text-muted-foreground">{d.projects.lead}</p>
              </div>
            </div>
            <ul className="mt-16 grid gap-6 md:grid-cols-2">
              {projects.map((p) => (
                <li key={p.slug} className="min-w-0" data-tj-rise>
                  <Link
                    href={localeHref(`/projetos/${p.slug}`, locale)}
                    className="group flex h-full flex-col border border-border bg-card transition-colors hover:border-accent/70 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
                  >
                    {p.previewImage ? (
                      <span className="relative block aspect-[16/10] overflow-hidden border-b border-border">
                        <Image
                          src={p.previewImage}
                          alt={p.previewImageAlt ?? ""}
                          fill
                          sizes="(min-width: 768px) 45vw, 100vw"
                          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        />
                      </span>
                    ) : null}
                    <span className="flex flex-1 flex-col p-6 sm:p-8">
                      <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 font-mono text-[10px] uppercase tracking-[0.25em]">
                        <span className="text-accent">{p.category}</span>
                        {p.metric ? <span className="text-muted-foreground normal-case tracking-normal">{p.metric}</span> : null}
                      </span>
                      <span className="mt-4 flex items-start justify-between gap-4">
                        <span className="font-display text-3xl tracking-tight">{p.title}</span>
                        <ArrowUpRight aria-hidden="true" className="mt-1 size-6 shrink-0 text-muted-foreground transition-[transform,color] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent motion-reduce:transition-none" />
                      </span>
                      <span className="mt-3 block text-sm leading-relaxed">{p.shortDesc}</span>
                      <span className="mt-3 block text-sm leading-relaxed text-muted-foreground">{p.detail}</span>
                      <span className="mt-auto flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-5 font-mono text-[11px] text-muted-foreground">
                        {p.tech.map((t) => (
                          <span key={t}>{t}</span>
                        ))}
                      </span>
                      <span className="sr-only">{d.projects.open}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            {/* Este site — números medidos */}
            <div className="mt-6 grid gap-8 border border-border p-6 sm:p-10 lg:grid-cols-12" data-tj-rise>
              <div className="lg:col-span-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent">{d.projects.self.eyebrow}</p>
                <h3 className="mt-3 font-display text-3xl tracking-tight">{d.projects.self.title}</h3>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">{d.projects.self.text}</p>
              </div>
              <dl className="grid gap-6 sm:grid-cols-3 lg:col-span-8">
                {d.projects.self.stats.map((s) => (
                  <div key={s.label} className="flex flex-col-reverse justify-end gap-3 border-t border-border pt-5">
                    <dt className="font-mono text-xs text-muted-foreground">{s.label}</dt>
                    <dd className="font-display text-5xl leading-none tracking-tight">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </Container>
        </section>

        {/* 05 Ferramentas */}
        <section className="border-b border-border/30 py-24 md:py-32">
          <Container>
            <SectionHead eyebrow={d.stack.eyebrow} title={d.stack.title} />
            <dl className="mt-16 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-6">
              {d.stack.groups.map((g) => (
                <div key={g.label} className="border-t border-border pt-5" data-tj-rise>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent">{g.label}</dt>
                  <dd className="mt-4">
                    <ul className="space-y-2 text-sm">
                      {g.items.map((it) => (
                        <li key={it}>{it}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ))}
            </dl>
          </Container>
        </section>

        {/* 06 Para onde vou — retrato P&B como cenário; o texto fica no lado para onde ele olha */}
        <section className="relative overflow-hidden xl:aspect-[16/9]">
          <div className="relative aspect-[16/10] w-full xl:absolute xl:inset-0 xl:aspect-auto">
            <Image
              src="/portfolio/founder-profile.webp"
              alt={d.next.portraitAlt}
              fill
              sizes="100vw"
              className="object-cover object-[70%_center] xl:object-center"
            />
          </div>
          <Container className="relative z-10 py-16 xl:flex xl:h-full xl:items-center xl:py-0">
            <div className="xl:max-w-[24%]">
              <Eyebrow>{d.next.eyebrow}</Eyebrow>
              <h2 className="mt-4 font-display text-4xl tracking-tight md:text-5xl xl:text-4xl 2xl:text-5xl" data-tj-lines>
                {d.next.title}
              </h2>
              <p className="mt-6 text-sm leading-relaxed text-muted-foreground" data-tj-rise>
                {d.next.text}
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row" data-tj-rise>
                <Button href="/contato" variant="primary" className="w-full justify-center sm:w-auto">
                  {d.actions.contact}
                </Button>
              </div>
            </div>
          </Container>
        </section>

        <TrajectoryMotion />
        <ColophonSection />
      </main>
    </>
  );
}
