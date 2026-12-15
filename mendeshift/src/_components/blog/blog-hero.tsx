/**
 * Abertura do blog: a foto é o cenário (largura total, sem moldura).
 * Cópias leves por largura; o original (10708 px) segue no conjunto para telas que precisam dele.
 */
const SRC_SET = [1280, 1920, 2560, 3840]
  .map((w) => `/portfolio/blog-studio-${w}.avif ${w}w`)
  .concat("/portfolio/blog-studio.avif 10708w")
  .join(", ");

export function BlogHero({ title, lead }: { title: string; lead: string }) {
  return (
    <section className="blog-hero">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/portfolio/blog-studio-1920.avif"
        srcSet={SRC_SET}
        sizes="(max-width: 767px) 1003px, (max-width: 1432px) 1432px, 100vw"
        alt=""
        width={10708}
        height={5976}
        fetchPriority="high"
        decoding="async"
        className="blog-hero-img"
      />
      <div className="blog-hero-text">
        <h1 className="blog-hero-title">{title}</h1>
        <p className="blog-hero-lead">{lead}</p>
      </div>
    </section>
  );
}
