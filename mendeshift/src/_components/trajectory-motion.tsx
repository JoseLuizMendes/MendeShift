"use client";

/**
 * Movimento da página /experience (trajetória). Só anima o que o servidor já
 * renderizou: sem JS, ou com movimento reduzido, a página fica no estado final.
 *
 * - Título da abertura: nasce em cinza (CSS) e as letras acendem uma a uma. Nunca
 *   começa invisível, para o LCP contar no primeiro quadro.
 * - Retrato: a cortina é só CSS (globals.css), para não depender da hidratação.
 * - Títulos de seção: letras digitadas quando entram na tela.
 * - Parágrafos grandes: palavras ganham força conforme a rolagem (Sondaven).
 * - Números: contam até o valor.
 * - Linha do tempo: a linha vermelha se desenha com a rolagem e acende cada marco.
 */

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { prefersReducedMotion, whenNear } from "@/lib/motion";

gsap.registerPlugin(ScrollTrigger, SplitText);

export function TrajectoryMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".tj");
    if (!root) return;
    if (prefersReducedMotion()) {
      root.classList.add("tj-static");
      return;
    }

    const cleanups: (() => void)[] = [];

    // Abertura: roda já na hidratação, porque está no primeiro quadro.
    const heroCtx = gsap.context(() => {
      const h1 = root.querySelector<HTMLElement>("[data-tj-hero]");
      if (h1) {
        const split = SplitText.create(h1, { type: "words,chars", aria: "auto" });
        gsap.set(split.chars, { color: "var(--muted-foreground)" });
        gsap.to(split.chars, {
          color: "var(--foreground)",
          duration: 0.01,
          stagger: 0.045,
          ease: "none",
          delay: 0.15,
          onComplete: () => {
            h1.classList.add("tj-typed");
            split.revert();
          },
        });
      }
    }, root);
    cleanups.push(() => heroCtx.revert());

    const sections = Array.from(root.querySelectorAll<HTMLElement>("section")).slice(1);
    for (const section of sections) {
      cleanups.push(
        whenNear(section, () => {
          const ctx = gsap.context(() => {
            section.querySelectorAll<HTMLElement>("[data-tj-type]").forEach((el) => {
              const split = SplitText.create(el, { type: "words,chars", aria: "auto" });
              gsap.set(split.chars, { opacity: 0 });
              gsap.to(split.chars, {
                opacity: 1,
                duration: 0.01,
                stagger: 0.035,
                ease: "none",
                scrollTrigger: { trigger: el, start: "top 88%", once: true },
              });
            });

            section.querySelectorAll<HTMLElement>("[data-tj-ink]").forEach((el) => {
              const split = SplitText.create(el, { type: "words", aria: "auto" });
              gsap.fromTo(
                split.words,
                { opacity: 0.16 },
                {
                  opacity: 1,
                  stagger: 0.1,
                  ease: "none",
                  scrollTrigger: { trigger: el, start: "top 85%", end: "bottom 55%", scrub: true },
                },
              );
            });

            section.querySelectorAll<HTMLElement>("[data-tj-count]").forEach((el) => {
              const end = Number(el.dataset.tjCount);
              const fmt = new Intl.NumberFormat(el.dataset.tjLocale === "pt" ? "pt-BR" : "en-US");
              const state = { v: 0 };
              el.textContent = fmt.format(0);
              gsap.to(state, {
                v: end,
                duration: 1.6,
                ease: "power2.out",
                onUpdate: () => {
                  el.textContent = fmt.format(Math.round(state.v));
                },
                scrollTrigger: { trigger: el, start: "top 90%", once: true },
              });
            });

            const rise = section.querySelectorAll<HTMLElement>("[data-tj-rise]");
            if (rise.length) {
              gsap.set(rise, { opacity: 0, y: 28 });
              ScrollTrigger.batch(rise, {
                start: "top 90%",
                once: true,
                onEnter: (els) =>
                  gsap.to(els, { opacity: 1, y: 0, duration: 0.8, ease: "power3.out", stagger: 0.08 }),
              });
            }

            const timeline = section.querySelector<HTMLElement>("[data-tj-timeline]");
            if (timeline) {
              const line = timeline.querySelector(".tj-line");
              gsap.fromTo(
                line,
                { scaleY: 0 },
                {
                  scaleY: 1,
                  ease: "none",
                  scrollTrigger: { trigger: timeline, start: "top 70%", end: "bottom 70%", scrub: true },
                },
              );
              timeline.querySelectorAll<HTMLElement>("[data-tj-mile]").forEach((mile) => {
                ScrollTrigger.create({
                  trigger: mile,
                  start: "top 70%",
                  onEnter: () => mile.classList.add("is-on"),
                  onLeaveBack: () => mile.classList.remove("is-on"),
                });
              });
            }
          }, section);
          return () => ctx.revert();
        }),
      );
    }

    return () => cleanups.forEach((c) => c());
  }, []);

  return null;
}
