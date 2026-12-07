import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getServerTranslations } from "@/i18n/server";

import { getProjectsByLocale } from "@/lib/projects";
import { getTrajectory } from "@/lib/trajectory";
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

/** Título de seção: mesma escala do SectionTitle; as linhas entram por "text wipe". */
function Title({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <h2 className={`font-display text-4xl tracking-tight sm:text-5xl md:text-6xl lg:text-7xl ${className}`} data-tj-lines>
      {children}
    </h2>
  );
}

/** Cabeçalho de seção: rótulo, título e frase no mesmo eixo, a margem esquerda do container. */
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
    <header className="max-w-5xl">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <Eyebrow>{eyebrow}</Eyebrow>
        {period ? <p className="font-mono text-[11px] text-muted-foreground">{period}</p> : null}
      </div>
      <Title className="mt-6">{title}</Title>
      {statement ? (
        <p className="mt-8 max-w-3xl text-xl leading-snug sm:text-2xl md:text-3xl" data-tj-rise>
          {statement}
        </p>
      ) : null}
    </header>
  );
}

/** Última linha do título com a letra-portal marcada: a câmera entra por ela (o "i" de MendeShift). */
function PortalLine({ line }: { line: string }) {
  const at = line.toLowerCase().lastIndexOf("i");
  if (at < 0) return <>{line}</>;
  return (
    <>
      {line.slice(0, at)}
      <span className="tj-portal">{line[at]}</span>
      {line.slice(at + 1)}
    </>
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
        {/* Abertura — molde Production Portugal (About): foto em tela cheia com o parágrafo curto por cima
            (entra por "text wipe"). Na rolagem, o painel claro sobe com o título gigante e as linhas se
            juntam; depois a câmera entra pelo "i" de MendeShift até a letra cobrir a tela e virar a seção 01.
            Técnica medida: Life_Mode, MendeShift/11-Ref-Production-Portugal.md */}
        <div className="tj-hero">
          <section className="tj-hero-photo relative h-[100svh] min-h-[32rem] overflow-hidden">
            <Image
              src="/portfolio/founder-desk.webp"
              alt={d.hero.portraitAlt}
              fill
              sizes="100vw"
              className="tj-hero-img object-cover object-[70%_30%] lg:object-[85%_35%]"
              preload
              fetchPriority="high"
            />
            <Container className="relative z-10 flex h-full flex-col justify-end pb-10 lg:justify-center lg:pb-0">
              <div className="tj-hero-lead max-w-sm lg:max-w-md">
                <Eyebrow>{d.hero.eyebrow}</Eyebrow>
                <p className="mt-4 text-base leading-snug sm:text-lg" data-tj-wipe>
                  {d.hero.lead}
                </p>
              </div>
            </Container>
            <Container className="absolute inset-x-0 bottom-0 z-10 hidden justify-between pb-6 font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground lg:flex">
              <span>{d.hero.scroll}</span>
              <span>{d.hero.facts.map((f) => f.value).join(" · ")}</span>
            </Container>
          </section>
          <section className="tj-hero-panel relative overflow-hidden bg-foreground text-background">
            <Container className="tj-hero-band py-10 lg:py-14">
              <h1 className="tj-hero-title relative font-display uppercase leading-[0.86] tracking-tight lg:text-right">
                {d.hero.titleLines.map((line, i) => (
                  <span key={line} className="tj-hero-line relative block">
                    {i === d.hero.titleLines.length - 1 ? <PortalLine line={line} /> : line}
                  </span>
                ))}
              </h1>
            </Container>
          </section>
        </div>

        {/* 01 Agora — TOTVS. Resultados em linhas que abrem uma de cada vez na rolagem (molde Longbow:
            a grade abre e fecha conforme a página anda). Sem JS, todas ficam abertas. */}
        <section className="tj-now py-24 md:py-32">
          <Container>
            <SectionHead eyebrow={d.now.eyebrow} period={d.now.period} title={d.now.title} statement={d.now.statement} />
            <p className="mt-6 max-w-2xl text-sm leading-relaxed text-muted-foreground" data-tj-rise>
              {d.now.context}
            </p>
            <ol className="tj-results mt-16 border-t border-border" data-tj-results>
              {d.now.results.map((r, i) => (
                <li key={r.title} className="tj-result border-b border-border" data-tj-result>
                  <div className="flex items-baseline gap-6 py-6 md:gap-10">
                    <span className="w-8 shrink-0 font-mono text-[11px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                    <h3 className="tj-result-title font-display text-3xl leading-none tracking-tight md:text-5xl">{r.title}</h3>
                  </div>
                  <div className="tj-result-body overflow-hidden" data-tj-body>
                    <dl className="grid gap-6 pb-10 pl-14 md:grid-cols-3 md:gap-10 md:pl-[4.5rem]">
                      <div>
                        <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{d.now.labels.problem}</dt>
                        <dd className="mt-3 text-sm leading-relaxed text-muted-foreground">{r.problem}</dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{d.now.labels.how}</dt>
                        <dd className="mt-3 text-sm leading-relaxed text-muted-foreground">{r.how}</dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent">{d.now.labels.result}</dt>
                        <dd className="mt-3 text-lg leading-snug md:text-xl">{r.result}</dd>
                      </div>
                    </dl>
                  </div>
                </li>
              ))}
            </ol>
          </Container>
        </section>

        {/* 02 Linha do tempo — trilho horizontal preso na tela (no celular, lista vertical). */}
        <section className="tj-tl overflow-x-clip py-24 md:py-32 lg:flex lg:min-h-[100svh] lg:flex-col lg:justify-center lg:py-20">
          <Container>
            <SectionHead eyebrow={d.timeline.eyebrow} title={d.timeline.title} />
          </Container>
          <Container className="mt-16 lg:mt-20">
            <ol className="tj-tl-track flex flex-col gap-14 lg:w-max lg:flex-row lg:gap-0">
              {d.timeline.items.map((m) => (
                <li key={m.title} className="tj-tl-item shrink-0 lg:w-[clamp(22rem,34vw,34rem)] lg:pr-16">
                  <span className="block font-display text-[clamp(5rem,11vw,10.5rem)] leading-[0.8] tracking-tight">{m.year}</span>
                  <h3 className="mt-6 font-display text-3xl tracking-tight md:text-4xl">{m.title}</h3>
                  <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">{m.detail}</p>
                </li>
              ))}
            </ol>
          </Container>
        </section>

        {/* 03 PRODEST — índice preso à esquerda que acende o sistema em leitura; à direita, um sistema por vez. */}
        <section className="tj-prodest py-24 md:py-32">
          <Container>
            <SectionHead eyebrow={d.prodest.eyebrow} period={d.prodest.period} title={d.prodest.title} statement={d.prodest.statement} />
            <div className="mt-16 grid gap-16 lg:mt-24 lg:grid-cols-12 lg:gap-8">
              <ol className="tj-sys-nav hidden lg:sticky lg:top-28 lg:col-span-4 lg:block lg:self-start" aria-hidden="true">
                {d.prodest.systems.map((s, i) => (
                  <li key={s.name} className="tj-sys-link flex items-baseline gap-4 py-2" data-tj-sys-link>
                    <span className="w-6 font-mono text-[11px]">{String(i + 1).padStart(2, "0")}</span>
                    <span className="font-display text-2xl tracking-tight xl:text-3xl">{s.name}</span>
                  </li>
                ))}
              </ol>
              <ol className="space-y-20 lg:col-span-8 lg:space-y-0">
                {d.prodest.systems.map((s, i) => (
                  <li key={s.name} className="lg:flex lg:min-h-[70vh] lg:flex-col lg:justify-center" data-tj-sys>
                    <p className="font-mono text-[11px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</p>
                    <h3 className="mt-4 font-display text-4xl tracking-tight md:text-6xl">{s.name}</h3>
                    {s.highlight ? (
                      <p className="mt-8 flex flex-wrap items-baseline gap-x-5 gap-y-2">
                        <span className="font-display text-[clamp(4rem,8vw,7.5rem)] leading-[0.85] tracking-tight">{s.highlight.value}</span>
                        <span className="font-mono text-xs text-accent">{s.highlight.label}</span>
                      </p>
                    ) : null}
                    <p className="mt-8 max-w-2xl text-xl leading-snug md:text-2xl">{s.what}</p>
                    <dl className="mt-8 grid max-w-3xl gap-8 md:grid-cols-2">
                      <div>
                        <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{d.prodest.labels.did}</dt>
                        <dd className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.did}</dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent">{d.prodest.labels.result}</dt>
                        <dd className="mt-3 text-base leading-relaxed">{s.result}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ol>
            </div>
          </Container>
        </section>

        {/* 04 Projetos — no padrão do case em destaque da home (foto grande + texto), alternando o lado. */}
        <section id="projetos" className="scroll-mt-24 py-24 md:py-32">
          <Container>
            <SectionHead eyebrow={d.projects.eyebrow} title={d.projects.title} statement={d.projects.lead} />
            <ul className="mt-16 space-y-8 lg:mt-20 lg:space-y-10">
              {projects.map((p, i) => (
                <li key={p.slug} data-tj-rise>
                  <Link
                    href={localeHref(`/projetos/${p.slug}`, locale)}
                    className="group grid overflow-hidden border border-border bg-card transition-colors hover:border-accent focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent lg:grid-cols-12"
                  >
                    {p.previewImage ? (
                      <span className={`relative block aspect-[16/10] overflow-hidden lg:col-span-7 ${i % 2 ? "lg:order-2" : ""}`}>
                        <Image
                          src={p.previewImage}
                          alt={p.previewImageAlt ?? ""}
                          fill
                          sizes="(min-width: 1024px) 55vw, 100vw"
                          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        />
                      </span>
                    ) : null}
                    <span className="flex flex-col justify-center gap-4 p-6 sm:p-10 lg:col-span-5 xl:p-14">
                      <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent">{p.category}</span>
                      <span className="font-display text-4xl leading-none tracking-tight md:text-5xl">{p.title}</span>
                      <span className="text-base leading-relaxed">{p.shortDesc}</span>
                      <span className="text-sm leading-relaxed text-muted-foreground">{p.detail}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">{p.tech.join(" · ")}</span>
                      <span className="portfolio-text-link mt-2 self-start">
                        {d.projects.open} <ArrowUpRight aria-hidden="true" className="size-4" />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-12 max-w-3xl text-sm leading-relaxed text-muted-foreground" data-tj-rise>
              {d.projects.self}
            </p>
          </Container>
        </section>

        {/* 05 Ferramentas — uma linha por área, os nomes em tipografia grande. */}
        <section className="py-24 md:py-32">
          <Container>
            <SectionHead eyebrow={d.stack.eyebrow} title={d.stack.title} />
            <dl className="mt-16 space-y-10 lg:mt-20 lg:space-y-12">
              {d.stack.groups.map((g) => (
                <div key={g.label} className="grid gap-3 lg:grid-cols-12 lg:items-baseline lg:gap-8" data-tj-rise>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground lg:col-span-3">{g.label}</dt>
                  <dd className="font-display text-3xl leading-tight tracking-tight sm:text-4xl lg:col-span-9 xl:text-5xl">
                    {g.items.map((it, k) => (
                      <span key={it}>
                        {k > 0 ? <span className="text-muted-foreground/50"> / </span> : null}
                        <span className="whitespace-nowrap">{it}</span>
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </Container>
        </section>

        {/* 06 Para onde vou — foto de ponta a ponta, texto no lado livre (foto nova: prompt em
            Life_Mode, MendeShift/12-Prompts-Fotos-Experience.md). */}
        <section className="tj-next relative flex min-h-[100svh] items-end overflow-hidden">
          <Image
            src="/portfolio/founder-profile.webp"
            alt={d.next.portraitAlt}
            fill
            sizes="100vw"
            className="object-cover object-[70%_center]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-transparent lg:bg-gradient-to-r lg:via-background/40" aria-hidden="true" />
          <Container className="relative z-10 w-full pt-48 pb-16 lg:pb-24">
            <div className="max-w-xl">
              <Eyebrow>{d.next.eyebrow}</Eyebrow>
              <h2 className="mt-6 font-display text-5xl tracking-tight md:text-6xl lg:text-7xl" data-tj-lines>
                {d.next.title}
              </h2>
              <p className="mt-6 max-w-md text-base leading-relaxed text-muted-foreground" data-tj-rise>
                {d.next.text}
              </p>
              <div className="mt-10" data-tj-rise>
                <Button href="/contato" variant="primary">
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
