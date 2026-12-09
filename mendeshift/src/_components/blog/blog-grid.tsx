import type { ReactNode } from "react";

/**
 * Grade do blog: linhas finas de 1px e pontos nos cruzamentos.
 * `aside` vai na coluna da esquerda (filtros ou dados do artigo).
 */
export function BlogGrid({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  return (
    <div className="blog-grid" data-blog-grid>
      <span className="blog-dot" style={{ left: 0 }} aria-hidden="true" />
      <span className="blog-dot blog-dot-mid" aria-hidden="true" />
      <span className="blog-dot" style={{ left: "100%" }} aria-hidden="true" />
      <div className="blog-grid-aside">{aside}</div>
      <div className="blog-grid-main">{children}</div>
    </div>
  );
}
