import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getServerTranslations } from "@/i18n/server";

import { getProjectsByLocale } from "@/lib/projects";
import { getTrajectory, type Stat } from "@/lib/trajectory";
import { localeHref } from "@/lib/navigation";
import { pageMetadata } from "@/lib/metadata";
import { ColophonSection } from "@/_components/colophon-section";
import { TrajectoryMotion } from "@/_components/trajectory-motion";
import { Button } from "@/_components/ui/button";
import { BackToHomeLink } from "@/_components/back-to-home-link";
import { Container } from "@/_components/ui/container";
import { Eyebrow, SectionTitle } from "@/_components/ui/section";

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

function StatRow({ stats, locale }: { stats: Stat[]; locale: string }) {
  return (
    <dl className="tj-stats mt-12 grid gap-8 border-t border-border/60 pt-8 sm:grid-cols-3">
      {stats.map((s) => (
        <div key={s.label} data-tj-rise>
          <dd className="font-display text-5xl tracking-tight sm:text-6xl">
            {s.prefix}
            <span data-tj-count={s.value} data-tj-locale={locale}>
              {s.value.toLocaleString(locale === "pt" ? "pt-BR" : "en-US")}
            </span>
            {s.suffix}
          </dd>
          <dt className="mt-2 font-mono text-xs text-muted-foreground">{s.label}</dt>
        </div>
      ))}
    </dl>
  );
}

export default async function ExperiencePage({ params }: Props) {
  const { locale } = await params;
  const d = getTrajectory(locale);
  const projects = getProjectsByLocale(locale).filter((p) => d.projects.slugs.includes(p.slug));
  projects.sort((a, b) => d.projects.slugs.indexOf(a.slug) - d.projects.slugs.indexOf(b.slug));

  return (
    <>
      <div className="noise-overlay" aria-hidden="true" />
      <main id="experience-page-top" className="tj app-shell relative min-h-screen">
        {/* Abertura */}
        <section className="relative overflow-hidden border-b border-border/20 pt-10 sm:pt-12 md:pt-8">
          {/* Retrato como fundo da abertura, sem moldura (ERR-2026-0057). Só a partir do tablet:
              7752×4327 cobrindo ~58% da largura; renderiza pela altura × 1,79 */}
          <figure className="tj-portrait absolute inset-y-0 right-0 hidden w-[62%] md:block" aria-hidden="true">
            <Image
              src="/portfolio/studio-founder.webp"
              alt=""
              fill
              sizes="(max-width: 768px) 0px, 90vw"
              className="object-cover object-[78%_35%]"
              preload
              fetchPriority="high"
              decoding="sync"
            />
            <span className="absolute inset-0 bg-gradient-to-r from-background via-background/40 to-transparent" />
            <span className="tj-shutter" />
          </figure>
          <Container className="md:px-30">
            <div className="relative z-10 py-12 md:max-w-[48%] md:py-28">
              <div>
                <Eyebrow>{d.hero.eyebrow}</Eyebrow>
                <h1 className="portfolio-display mt-4" data-tj-hero>
                  {d.hero.title}
                </h1>
                <p className="mt-6 max-w-xl font-mono text-sm leading-relaxed text-muted-foreground" data-tj-lead>
                  {d.hero.lead}
                </p>
                <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap" data-tj-lead>
                  {/* Locale explícito: o redirect "/"→"/{locale}" descarta o #hash */}
                  <Button href="/#work" className="w-full justify-center sm:w-auto">
                    {d.actions.projects}
                  </Button>
                  <BackToHomeLink variant="secondary" className="w-full justify-center sm:w-auto">
                    {d.actions.back}
                  </BackToHomeLink>
                </div>
              </div>
            </div>
          </Container>
        </section>

        {/* Agora — TOTVS */}
        <section className="border-b border-border/30 py-20 md:py-28">
          <Container className="md:px-30">
            <Eyebrow>{d.now.eyebrow}</Eyebrow>
            <SectionTitle data-tj-type>{d.now.title}</SectionTitle>
            <p className="mt-3 font-mono text-[11px] text-accent">{d.now.period}</p>
            <p className="tj-ink mt-8 max-w-3xl text-xl leading-snug sm:text-2xl" data-tj-ink>
              {d.now.lead}
            </p>
            <StatRow stats={d.now.stats} locale={locale} />
            <ol className="mt-14 grid gap-x-10 md:grid-cols-2">
              {d.now.results.map((r, i) => (
                <li key={r.title} className="border-t border-border/60 py-6" data-tj-rise>
                  <p className="portfolio-mono text-accent">{String(i + 1).padStart(2, "0")}</p>
                  <h3 className="mt-2 font-display text-2xl">{r.title}</h3>
                  <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">{r.detail}</p>
                </li>
              ))}
            </ol>
          </Container>
        </section>

        {/* Linha do tempo */}
        <section className="border-b border-border/30 py-20 md:py-28">
          <Container className="md:px-30">
            <Eyebrow>{d.timeline.eyebrow}</Eyebrow>
            <SectionTitle data-tj-type>{d.timeline.title}</SectionTitle>
            <ol className="tj-timeline relative mt-14" data-tj-timeline>
              <span className="tj-track" aria-hidden="true" />
              <span className="tj-line" aria-hidden="true" />
              {d.timeline.items.map((m) => (
                <li key={m.title} className="tj-mile relative grid gap-2 py-7 pl-10 sm:grid-cols-[8rem_1fr] sm:gap-8" data-tj-mile>
                  <span className="tj-dot" aria-hidden="true" />
                  <span className="font-display text-4xl leading-none tracking-tight text-muted-foreground sm:text-5xl tj-year">
                    {m.year}
                  </span>
                  <div>
                    <h3 className="font-display text-2xl">{m.title}</h3>
                    <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">{m.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Container>
        </section>

        {/* PRODEST */}
        <section className="border-b border-border/30 py-20 md:py-28">
          <Container className="md:px-30">
            <Eyebrow>{d.prodest.eyebrow}</Eyebrow>
            <SectionTitle data-tj-type>{d.prodest.title}</SectionTitle>
            <p className="mt-3 font-mono text-[11px] text-accent">{d.prodest.period}</p>
            <p className="tj-ink mt-8 max-w-3xl text-xl leading-snug sm:text-2xl" data-tj-ink>
              {d.prodest.lead}
            </p>
            <StatRow stats={d.prodest.stats} locale={locale} />
            <ul className="mt-14 grid gap-x-10 md:grid-cols-2">
              {d.prodest.results.map((r) => (
                <li key={r} className="border-t border-border/60 py-6 text-sm leading-relaxed text-muted-foreground" data-tj-rise>
                  {r}
                </li>
              ))}
            </ul>
          </Container>
        </section>

        {/* Projetos */}
        <section className="border-b border-border/30 py-20 md:py-28">
          <Container className="md:px-30">
            <Eyebrow>{d.projects.eyebrow}</Eyebrow>
            <SectionTitle data-tj-type>{d.projects.title}</SectionTitle>
            <p className="mt-6 max-w-2xl font-mono text-sm leading-relaxed text-muted-foreground">{d.projects.lead}</p>
            <ul className="mt-12 grid gap-x-10 sm:grid-cols-2">
              {projects.map((p) => (
                <li key={p.slug} data-tj-rise>
                  <Link
                    href={localeHref(`/projetos/${p.slug}`, locale)}
                    className="tj-project group block border-t border-border/60 transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <span className="flex items-start justify-between gap-4 py-6">
                      <span>
                        <span className="portfolio-mono block text-accent">{p.category}</span>
                        <span className="mt-2 block font-display text-2xl">{p.title}</span>
                        <span className="mt-2 block text-sm text-muted-foreground">{p.shortDesc}</span>
                      </span>
                      <ArrowUpRight aria-label={d.projects.open} className="mt-1 size-5 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Container>
        </section>

        {/* Ferramentas */}
        <section className="border-b border-border/30 py-20 md:py-28">
          <Container className="md:px-30">
            <Eyebrow>{d.stack.eyebrow}</Eyebrow>
            <SectionTitle data-tj-type>{d.stack.title}</SectionTitle>
            <dl className="mt-12 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
              {d.stack.groups.map((g) => (
                <div key={g.label} className="border-t border-border/60 py-5" data-tj-rise>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent">{g.label}</dt>
                  <dd className="mt-3 font-mono text-xs leading-relaxed text-muted-foreground">{g.items.join(" · ")}</dd>
                </div>
              ))}
            </dl>
          </Container>
        </section>

        {/* Para onde vou */}
        <section className="py-20 md:py-28">
          <Container className="md:px-30">
            <Eyebrow>{d.next.eyebrow}</Eyebrow>
            <SectionTitle data-tj-type>{d.next.title}</SectionTitle>
            <p className="tj-ink mt-8 max-w-3xl text-xl leading-snug sm:text-2xl" data-tj-ink>
              {d.next.text}
            </p>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row" data-tj-rise>
              <Button href="/contato" variant="primary" className="w-full justify-center sm:w-auto">
                {d.actions.contact}
              </Button>
              <Button href="/#work" className="w-full justify-center sm:w-auto">
                {d.actions.projects}
              </Button>
            </div>
          </Container>
        </section>

        <TrajectoryMotion />
        <ColophonSection />
      </main>
    </>
  );
}
