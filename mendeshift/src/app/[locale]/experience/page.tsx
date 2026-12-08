import type { Metadata } from "next";
import type { CSSProperties } from "react";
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
import { Container } from "@/_components/ui/container";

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
  period,
  title,
  statement,
}: {
  period?: string;
  title: string;
  statement?: string;
}) {
  return (
    <header className="max-w-5xl">
      {period ? <p className="mb-6 font-mono text-[11px] text-muted-foreground">{period}</p> : null}
      <Title>{title}</Title>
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

/**
 * Resultado em destaque da PRODEST. "−40%" conta de 0 até o valor; "Nota A" passa pelas notas até
 * chegar no A. O servidor já entrega o valor final (sem JS, é o que aparece).
 */
function Highlight({ value }: { value: string }) {
  const cls = "font-display text-[clamp(4rem,8vw,7.5rem)] leading-[0.85] tracking-tight tabular-nums";
  const pct = value.match(/^([−-])(\d+)%$/);
  if (pct) {
    return (
      <span className={cls}>
        {pct[1]}
        <span data-tj-count={pct[2]}>{pct[2]}</span>%
      </span>
    );
  }
  const grade = value.match(/^(.*\s)([A-F])$/);
  if (grade) {
    return (
      <span className={cls}>
        {grade[1]}
        <span data-tj-grade={grade[2]}>{grade[2]}</span>
      </span>
    );
  }
  return <span className={cls}>{value}</span>;
}

export default async function ExperiencePage({ params }: Props) {
  const { locale } = await params;
  const d = getTrajectory(locale);
  const all = getProjectsByLocale(locale);
  // Índice de ferramentas: cada item do stack com os projetos deste site que o usam (sem a versão).
  const bare = (t: string) => t.replace(/\s+\d+(\.\d+)*$/, "").toLowerCase();
  const tools = d.stack.groups.flatMap((g) =>
    g.items.map((name) => ({
      name,
      group: g.label,
      used: d.projects.items
        .map((it) => all.find((p) => p.slug === it.slug))
        .filter((p) => p?.tech.some((t) => bare(t) === bare(name)))
        .map((p) => p!.title),
    })),
  );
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
            juntam; depois a câmera entra pelo "i" de MendeShift e, quando a letra cobre a tela, a seção 01
            já está atrás dela e aparece na hora (sem tela vazia).
            Técnica medida: Life_Mode, MendeShift/11-Ref-Production-Portugal.md */}
        <div className="tj-hero">
          <section className="tj-hero-photo relative h-[100lvh] min-h-[32rem] overflow-hidden">
            <HeroArt name="founder-city" alt={d.hero.portraitAlt} className="tj-hero-img" />
            {/* Título único na frente da foto; o recorte da pessoa (mesma foto, só a silhueta) fica por cima
                dele, então as letras que cruzam o corpo passam por trás: profundidade sem 3D. */}
            <Container className="tj-hero-lead relative z-10 flex h-full items-end pb-[22svh] lg:items-center lg:pb-0 lg:pt-[12vh]">
              <p
                className="tj-hero-word font-display text-[clamp(4rem,19vw,9rem)] uppercase leading-[0.92] tracking-tight text-foreground lg:text-[clamp(7rem,11.5vw,15rem)]"
                data-tj-heading
              >
                <BehindWord text={d.hero.heading} word={d.hero.headingBehind} />
              </p>
            </Container>
            <HeroArt name="founder-city" cut alt="" className="tj-hero-img tj-hero-cut pointer-events-none z-20" />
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
            <SectionHead period={d.now.period} title={d.now.title} statement={d.now.statement} />
            <p className="mt-6 max-w-2xl text-sm leading-relaxed text-muted-foreground" data-tj-rise>
              {d.now.context}
            </p>
            <ol className="tj-results mt-16 border-t border-border" data-tj-results>
              {d.now.results.map((r, i) => (
                <li key={r.title} className="tj-result border-b border-border" data-tj-result>
                  <div className="flex items-baseline gap-4 py-4 md:gap-10 md:py-6">
                    <span className="w-8 shrink-0 font-mono text-[11px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                    <h3 className="tj-result-title origin-left font-display text-2xl leading-none tracking-tight md:text-5xl">{r.title}</h3>
                  </div>
                  <div className="tj-result-body overflow-hidden" data-tj-body>
                    <div className="grid gap-5 pb-8 pl-12 md:gap-8 md:pb-12 md:pl-[4.5rem] lg:grid-cols-12 lg:gap-10">
                      <p className="lg:col-span-7">
                        <span className="block font-mono text-[10px] uppercase tracking-[0.25em] text-accent">{d.now.labels.result}</span>
                        <span className="mt-3 block text-xl leading-snug text-foreground md:mt-4 md:text-3xl" data-tj-result-text>
                          {r.result}
                        </span>
                      </p>
                      <dl className="grid content-start gap-4 md:gap-6 lg:col-span-5">
                        <div>
                          <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{d.now.labels.problem}</dt>
                          <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{r.problem}</dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{d.now.labels.how}</dt>
                          <dd className="mt-2 text-sm leading-relaxed text-foreground/85">{r.how}</dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </Container>
        </section>

        {/* 02 Linha do tempo — trilho horizontal preso na tela (sem JS, lista vertical). */}
        <section className="tj-tl overflow-x-clip py-24 md:py-32 lg:flex lg:min-h-[100svh] lg:flex-col lg:justify-center lg:py-20">
          <div className="tj-tl-stage">
            <Container>
              <SectionHead title={d.timeline.title} />
            </Container>
            <Container className="mt-16 lg:mt-20">
              <ol className="tj-tl-track flex flex-col gap-14 lg:w-max lg:flex-row lg:gap-0">
                {d.timeline.items.map((m) => (
                  <li key={m.title} className="tj-tl-item shrink-0 lg:w-[clamp(22rem,34vw,34rem)] lg:pr-16">
                    <span className="block font-display text-[clamp(5rem,11vw,10.5rem)] leading-[0.8] tracking-tight">{m.year}</span>
                    <h3 className="mt-6 font-display text-3xl tracking-tight md:text-4xl">{m.title}</h3>
                    <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">{m.detail}</p>
                    {m.notes ? (
                      <ul className="mt-5 space-y-1.5 font-mono text-[11px] text-foreground/80">
                        {m.notes.map((n) => (
                          <li key={n}>
                            <span className="text-accent" aria-hidden="true">+ </span>
                            {n}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ol>
            </Container>
          </div>
        </section>

        {/* 03 PRODEST — índice preso à esquerda que acende o sistema em leitura; à direita, um sistema por vez. */}
        <section className="tj-prodest py-24 md:py-32">
          <Container>
            <SectionHead period={d.prodest.period} title={d.prodest.title} statement={d.prodest.statement} />
            <div className="mt-16 grid gap-16 lg:mt-24 lg:grid-cols-12 lg:gap-8">
              <nav className="hidden lg:sticky lg:top-28 lg:col-span-4 lg:block lg:self-start" aria-label={d.prodest.title}>
                <ol>
                  {d.prodest.systems.map((s, i) => (
                    <li key={s.name}>
                      <a
                        href={`#tj-sys-${i}`}
                        className="tj-sys-link flex items-baseline gap-4 py-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
                        data-tj-sys-link
                      >
                        <span className="w-6 font-mono text-[11px]">{String(i + 1).padStart(2, "0")}</span>
                        <span className="font-display text-2xl tracking-tight xl:text-3xl">{s.name}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
              <ol className="space-y-20 lg:col-span-8 lg:space-y-0">
                {d.prodest.systems.map((s, i) => (
                  <li key={s.name} id={`tj-sys-${i}`} className="scroll-mt-24 lg:flex lg:min-h-[70vh] lg:flex-col lg:justify-center" data-tj-sys>
                    <p className="font-mono text-[11px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</p>
                    <h3 className="mt-4 font-display text-4xl tracking-tight md:text-6xl" data-tj-lines>
                      {s.name}
                    </h3>
                    {s.highlight ? (
                      <p className="mt-8 flex flex-wrap items-baseline gap-x-5 gap-y-2" data-tj-rise>
                        <Highlight value={s.highlight.value} />
                        <span className="font-mono text-xs text-accent">{s.highlight.label}</span>
                      </p>
                    ) : null}
                    <p className="mt-8 max-w-2xl text-xl leading-snug md:text-2xl" data-tj-rise>
                      {s.what}
                    </p>
                    <dl className="mt-8 grid max-w-3xl gap-8 md:grid-cols-2" data-tj-rise>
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
            <SectionHead title={d.projects.title} statement={d.projects.lead} />
            <ul className="mt-16 grid gap-x-8 gap-y-12 md:grid-cols-2 lg:mt-20 lg:gap-y-16">
              {projects.map((p, i) => (
                <li key={p.slug} className={`min-w-0 ${i % 2 ? "md:mt-28" : ""}`} data-tj-card>
                  {/* Pasta: a aba no topo carrega número e categoria (mesmo desenho do glifo de pasta da home). */}
                  <Link href={localeHref(`/projetos/${p.slug}`, locale)} className="tj-folder group">
                    <span className="tj-folder-tab font-mono text-[10px] uppercase tracking-[0.3em]">
                      <span>{String(i + 1).padStart(2, "0")}</span>
                      <span className="truncate">{p.category}</span>
                    </span>
                    {p.previewImage ? (
                      <span className="relative block aspect-[16/10] overflow-hidden">
                        <Image src={p.previewImage} alt={p.previewImageAlt ?? ""} fill sizes="(min-width: 768px) 45vw, 100vw" className="object-cover" data-tj-parallax />
                      </span>
                    ) : null}
                    <span className="flex flex-col gap-4 p-6 sm:p-8">
                      <span className="flex items-start justify-between gap-4">
                        <span className="font-display text-4xl leading-none tracking-tight md:text-5xl">{p.title}</span>
                        <ArrowUpRight aria-hidden="true" className="tj-folder-arrow mt-1 size-7 shrink-0" />
                      </span>
                      <span className="text-base leading-relaxed">{p.shortDesc}</span>
                      <span className="text-sm leading-relaxed text-muted-foreground">{p.detail}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">{p.tech.join(" · ")}</span>
                      <span className="sr-only">{d.projects.open}</span>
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

        {/* 05 Ferramentas — índice tipográfico: cada ferramenta em letra grande; a que está no centro da
            tela acende e o painel ao lado mostra a área e os projetos deste site que a usam (projects.ts). */}
        <section className="tj-index py-24 md:py-32">
          <Container>
            <SectionHead title={d.stack.title} />
            <div className="mt-16 lg:mt-24 lg:grid lg:grid-cols-12 lg:gap-8">
              <ol className="lg:col-span-8" data-tj-index>
                {tools.map((t, i) => (
                  <li
                    key={t.name}
                    className="tj-index-row pb-5 lg:pb-0"
                    data-tj-row
                    data-n={`${String(i + 1).padStart(2, "0")} / ${String(tools.length).padStart(2, "0")}`}
                    data-group={t.group}
                    data-used={t.used.join(" · ")}
                  >
                    <span className="block font-display text-[clamp(2.75rem,8vw,8rem)] uppercase leading-[0.95] tracking-tight">
                      {t.name}
                    </span>
                    <span className="mt-1 block font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground lg:hidden">
                      {t.group}
                      {t.used.length ? ` · ${t.used.join(" · ")}` : ""}
                    </span>
                  </li>
                ))}
              </ol>
              <aside className="hidden lg:col-span-4 lg:block" aria-hidden="true">
                <div className="tj-index-panel sticky top-[38vh]">
                  <p className="font-mono text-xs text-muted-foreground" data-tj-ix="n">
                    01 / {String(tools.length).padStart(2, "0")}
                  </p>
                  <p className="mt-4 font-display text-4xl uppercase tracking-tight xl:text-5xl" data-tj-ix="group">
                    {tools[0]?.group}
                  </p>
                  <div data-tj-ix-usedbox hidden={!tools[0]?.used.length}>
                    <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{d.stack.usedIn}</p>
                    <p className="mt-2 text-lg" data-tj-ix="used">
                      {tools[0]?.used.join(" · ")}
                    </p>
                  </div>
                </div>
              </aside>
            </div>
          </Container>
        </section>

        {/* 06 Daqui pra frente — grade viva no molde do Longbow (#32, medido em db-longbow.webflow.io em
            2026-12-08): linhas com cruzes nos encontros, que respiram sozinhas e mudam de posição a cada
            estado; três cartões se revezam (esquerda, direita, esquerda), cada um nasce de baixo, tem a
            altura do próprio texto e fecha para cima antes do próximo. Foto no fundo, cartões longe do
            rosto. Sem JS: os três cartões em lista. */}
        <div className="tj-next">
          <section className="tj-next-stage relative overflow-hidden" aria-labelledby="tj-next-title">
            <Image
              src="/portfolio/founder-studio.avif"
              alt={d.next.portraitAlt}
              fill
              sizes="(max-aspect-ratio: 2000/1116) 180svh, 100vw"
              className="object-cover object-[45%_center] lg:object-right"
            />
            <div className="tj-grid" aria-hidden="true">
              {["--x1", "--x2", "--x3"].map((v) => (
                <span key={v} className="tj-gl tj-gl-v" style={{ "--x": `var(${v})` } as CSSProperties} />
              ))}
              {["--y1", "--y2"].map((v) => (
                <span key={v} className="tj-gl tj-gl-h" style={{ "--y": `var(${v})` } as CSSProperties} />
              ))}
              {["--x1", "--x2", "--x3"].flatMap((x) =>
                ["--y1", "--y2"].map((y) => (
                  <span key={x + y} className="tj-gx" style={{ "--x": `var(${x})`, "--y": `var(${y})` } as CSSProperties} />
                )),
              )}
            </div>
            <div className="tj-meta">
              <h2 id="tj-next-title" className="sr-only">
                {d.next.eyebrow}
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground" data-tj-scramble>
                {d.hero.facts.map((f) => f.value).join(" · ")}
              </p>
            </div>
            <ol className="tj-cards">
              {d.next.items.map((it, i) => (
                <li key={it.title} className={`tj-cell tj-cell-${i % 2 ? "r" : "l"}`} data-tj-cell>
                  <div className="tj-cell-in">
                    <h3 className="font-display text-[clamp(2.25rem,4vw,4.5rem)] leading-[0.92] tracking-tight" data-tj-up>
                      {it.title}
                    </h3>
                    <p className="mt-5 max-w-[34ch] text-sm leading-relaxed text-muted-foreground lg:text-base" data-tj-up>
                      {it.text}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <TrajectoryMotion />
        <ColophonSection />
      </main>
    </>
  );
}

/* Foto da abertura com direção de arte (<picture>): tela deitada usa a foto horizontal; tela em pé, a
   vertical. Os arquivos são os AVIF finais do Zeca (6688 px, já comprimidos), servidos como estão, sem
   passar pelo otimizador do Next. O recorte (só a silhueta, rembg) tem as mesmas medidas e o mesmo
   enquadramento da foto, então encaixa por cima dela pixel a pixel. */
function HeroArt({ name, cut = false, alt, className }: { name: string; cut?: boolean; alt: string; className: string }) {
  // Cópias leves por largura; o original (6688 px) continua no conjunto para telas que precisam dele.
  // Base e recorte usam as mesmas larguras e o mesmo `sizes`, então o navegador escolhe o par certo.
  const set = (base: string, widths: number[], full: number) =>
    [...widths.map((w) => `/portfolio/${base}-${w}${cut ? "-cut" : ""}.avif ${w}w`), `/portfolio/${base}${cut ? "-cut" : ""}.avif ${full}w`].join(", ");
  return (
    <picture>
      {/* Tela em pé não usa o recorte (o CSS o esconde): um pixel vazio evita baixar a imagem. */}
      {cut ? <source media="(max-aspect-ratio: 1/1)" srcSet="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" /> : null}
      <source
        media="(min-aspect-ratio: 1/1)"
        srcSet={set(name, [1280, 1920, 2560, 3840], 6688)}
        sizes="(max-aspect-ratio: 6688/3764) 178svh, 100vw"
        type="image/avif"
      />
      <img
        src={`/portfolio/${name}-mobile-1080${cut ? "-cut" : ""}.avif`}
        srcSet={set(`${name}-mobile`, [1080, 1440, 1920, 2560], 3764)}
        sizes="(min-aspect-ratio: 3764/6688) 100vw, 57svh"
        alt={alt}
        aria-hidden={cut || undefined}
        width={cut ? undefined : 3764}
        height={cut ? undefined : 6688}
        fetchPriority="high"
        decoding="async"
        className={`${className} absolute inset-0 h-full w-full object-cover object-[60%_center]`}
      />
    </picture>
  );
}

/* Marca a palavra que fica atrás da pessoa: o recorte da silhueta só vale em volta dela (o JS mede). */
function BehindWord({ text, word }: { text: string; word: string }) {
  const m = new RegExp(`(^|\\s)(${word})(?=\\s|$)`, "i").exec(text);
  if (!m) return text;
  const at = m.index + m[1].length;
  return (
    <>
      {text.slice(0, at)}
      <span data-tj-behind>{m[2]}</span>
      {text.slice(at + m[2].length)}
    </>
  );
}
