"use client";

import { useEffect, useState } from "react";

/**
 * Leitura do artigo: linha de progresso no topo, subtítulo atual no sumário
 * e o texto ainda não lido mais apagado. Com movimento reduzido, só o
 * progresso e o sumário (sem apagar texto).
 */
export function ArticleReader({
  headings,
  label,
}: {
  headings: { id: string; text: string }[];
  label: string;
}) {
  const [current, setCurrent] = useState<string | null>(headings[0]?.id ?? null);

  useEffect(() => {
    const bar = document.querySelector<HTMLElement>(".blog-progress");
    const body = document.querySelector<HTMLElement>("[data-article-body]");
    if (!body) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const blocks = [...body.children] as HTMLElement[];
    const hs = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => el !== null);
    let raf = 0;

    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      const r = body.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / r.height));
      if (bar) bar.style.transform = `scaleX(${p})`;
      let on = hs[0]?.id ?? null;
      for (const h of hs) if (h.getBoundingClientRect().top < vh * 0.35) on = h.id;
      setCurrent(on);
      if (!reduce) for (const b of blocks) b.classList.toggle("is-ahead", b.getBoundingClientRect().top > vh * 0.88);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [headings]);

  if (headings.length === 0) return null;
  return (
    <nav aria-label={label} className="blog-toc">
      <ul>
        {headings.map((h) => (
          <li key={h.id}>
            <a href={`#${h.id}`} aria-current={current === h.id ? "location" : undefined}>
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
