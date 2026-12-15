"use client";

import { useEffect } from "react";

/**
 * Movimento do blog, sem biblioteca: a linha da grade se desenha e os posts
 * entram em sequência quando chegam à tela. Só o que ainda está abaixo da
 * dobra no carregamento anima (o que já está visível nunca some e volta).
 * Com movimento reduzido, nada anima.
 */
export function BlogMotion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const below = [...document.querySelectorAll<HTMLElement>("[data-blog-grid], .blog-row")].filter(
      (el) => el.getBoundingClientRect().top > window.innerHeight,
    );
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    let n = 0;
    below.forEach((el) => {
      if (el.classList.contains("blog-row")) el.style.setProperty("--i", String(n++ % 4));
      el.classList.add("is-pending");
      io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return null;
}
