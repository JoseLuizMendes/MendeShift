"use client";

/**
 * Movimento da página /experience (trajetória). Só anima o que o servidor já
 * renderizou: sem JS, ou com movimento reduzido, a página fica no estado final.
 *
 * - Abertura: sem efeito de texto. A foto assenta devagar só com CSS (globals.css).
 * - Títulos de seção: as linhas sobem de dentro de uma máscara ao entrar na tela
 *   (SplitText `mask: "lines"`, `autoSplit` + `onSplit`, conforme a doc do GSAP).
 * - Blocos: sobem em lote (ScrollTrigger.batch).
 * - Números: contam até o valor.
 * - Linha do tempo: cada ano acende e ganha o traço vermelho ao entrar na tela.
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
    root.classList.add("tj-js");

    const cleanups: (() => void)[] = [() => root.classList.remove("tj-js")];

    const sections = Array.from(root.querySelectorAll<HTMLElement>("section")).slice(1);
    for (const section of sections) {
      cleanups.push(
        whenNear(section, () => {
          const splits: SplitText[] = [];
          const ctx = gsap.context(() => {
            section.querySelectorAll<HTMLElement>("[data-tj-lines]").forEach((el) => {
              splits.push(
                SplitText.create(el, {
                  type: "lines",
                  mask: "lines",
                  autoSplit: true,
                  aria: "auto",
                  onSplit: (self) =>
                    gsap.from(self.lines, {
                      yPercent: 105,
                      duration: 0.9,
                      ease: "power3.out",
                      stagger: 0.09,
                      scrollTrigger: { trigger: el, start: "top 88%", once: true },
                    }),
                }),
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
                scrollTrigger: { trigger: el, start: "top 92%", once: true },
              });
            });

            const rise = section.querySelectorAll<HTMLElement>("[data-tj-rise]");
            if (rise.length) {
              gsap.set(rise, { opacity: 0, y: 24 });
              ScrollTrigger.batch(rise, {
                start: "top 92%",
                once: true,
                onEnter: (els) =>
                  gsap.to(els, { opacity: 1, y: 0, duration: 0.8, ease: "power3.out", stagger: 0.07 }),
              });
            }

            section.querySelectorAll<HTMLElement>("[data-tj-mile]").forEach((mile) => {
              ScrollTrigger.create({
                trigger: mile,
                start: "top 80%",
                onEnter: () => mile.classList.add("is-on"),
                onLeaveBack: () => mile.classList.remove("is-on"),
              });
            });
          }, section);
          return () => {
            ctx.revert();
            splits.forEach((s) => s.revert());
          };
        }),
      );
    }

    return () => cleanups.forEach((c) => c());
  }, []);

  return null;
}
