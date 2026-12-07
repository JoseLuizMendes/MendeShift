"use client";

/**
 * Movimento da página /experience (trajetória). Só anima o que o servidor já
 * renderizou: sem JS, ou com movimento reduzido, a página fica no estado final.
 *
 * Molde: Production Portugal (/about-us), técnica medida em
 * Life_Mode › MendeShift/11-Ref-Production-Portugal.md.
 * - Text wipe: um bloco da cor do texto varre cada linha e, ao recolher pelo outro
 *   lado, deixa o texto à mostra. Parágrafo da abertura ao carregar (da direita
 *   para a esquerda, stagger 0.035, 0,2 s + 0,25 s); títulos de seção ao entrar
 *   na tela (stagger 0.08, 0,3 s + 0,5 s).
 * - Abertura (desktop): a foto fica presa; o painel claro sobe com o título
 *   gigante, as linhas começam afastadas 78 px e se juntam (1,1 s, power3.out).
 *   No celular, as linhas só sobem 30 px (stagger 0.08).
 */

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { prefersReducedMotion, whenNear } from "@/lib/motion";

gsap.registerPlugin(ScrollTrigger, SplitText);

type Wipe = { stagger: number; fill: number; reveal: number; rtl?: boolean };

/** Monta o text wipe sobre as linhas já divididas e devolve a timeline pausada. */
function buildWipe(lines: Element[], o: Wipe) {
  const texts: HTMLElement[] = [];
  const bars: HTMLElement[] = [];
  for (const line of lines) {
    const text = document.createElement("span");
    text.className = "tj-wipe-text";
    text.append(...Array.from(line.childNodes));
    const bar = document.createElement("span");
    bar.className = "tj-wipe-bar";
    bar.setAttribute("aria-hidden", "true");
    line.classList.add("tj-wipe-line");
    line.append(text, bar);
    texts.push(text);
    bars.push(bar);
  }
  const fillFrom = o.rtl ? "right center" : "left center";
  const revealFrom = o.rtl ? "left center" : "right center";
  gsap.set(texts, { opacity: 0 });
  return gsap
    .timeline({ paused: true })
    .set(bars, { transformOrigin: fillFrom })
    .to(bars, { scaleX: 1, duration: o.fill, ease: "power3.inOut", stagger: o.stagger })
    .to(texts, { opacity: 1, duration: 0, stagger: o.stagger }, o.fill)
    .set(bars, { transformOrigin: revealFrom }, o.fill)
    .to(bars, { scaleX: 0, duration: o.reveal, ease: "power3.inOut", stagger: o.stagger }, o.fill);
}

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

    // ---- Abertura
    const hero = root.querySelector<HTMLElement>(".tj-hero");
    if (hero) {
      const splits: SplitText[] = [];
      const mm = gsap.matchMedia();
      const ctx = gsap.context(() => {
        const lead = hero.querySelector<HTMLElement>("[data-tj-wipe]");
        if (lead) {
          const split = SplitText.create(lead, { type: "lines", aria: "auto" });
          splits.push(split);
          buildWipe(split.lines, { stagger: 0.035, fill: 0.2, reveal: 0.25, rtl: true }).delay(0.3).play();
        }

        const photo = hero.querySelector<HTMLElement>(".tj-hero-photo");
        const panel = hero.querySelector<HTMLElement>(".tj-hero-panel");
        const leadBox = hero.querySelector<HTMLElement>(".tj-hero-lead");
        const lines = gsap.utils.toArray<HTMLElement>(".tj-hero-line", hero);

        mm.add("(min-width: 1024px)", () => {
          if (!photo || !panel) return;
          // O painel passa a morar dentro da cena presa, colado na base da foto.
          gsap.set(hero, { position: "relative", height: () => photo.offsetHeight, overflow: "hidden" });
          gsap.set(panel, { position: "absolute", left: 0, right: 0, bottom: 0, yPercent: 100 });
          gsap.set(lines, { y: (i) => -(lines.length - i) * 78 });
          gsap
            .timeline({
              defaults: { ease: "none" },
              scrollTrigger: { trigger: hero, start: "top top", end: "+=110%", pin: true, scrub: true, invalidateOnRefresh: true },
            })
            .to(leadBox, { y: () => -photo.offsetHeight * 0.35, opacity: 0, duration: 0.6 }, 0.04)
            .to(panel, { yPercent: 0, duration: 1.1, ease: "power3.out" }, 0.12)
            .to(lines, { y: 0, duration: 1.1, ease: "power3.out" }, 0.12)
            .to({}, { duration: 0.3 });
        });

        mm.add("(max-width: 1023px)", () => {
          gsap.from(lines, {
            y: 30,
            opacity: 0,
            duration: 0.8,
            stagger: 0.08,
            ease: "power3.out",
            scrollTrigger: { trigger: panel, start: "top 85%", once: true },
          });
        });
      }, hero);
      cleanups.push(() => {
        mm.revert();
        ctx.revert();
        splits.forEach((s) => s.revert());
      });
    }

    // ---- Seções
    const sections = Array.from(root.querySelectorAll<HTMLElement>(":scope > section"));
    for (const section of sections) {
      cleanups.push(
        whenNear(section, () => {
          const splits: SplitText[] = [];
          const ctx = gsap.context(() => {
            section.querySelectorAll<HTMLElement>("[data-tj-lines]").forEach((el) => {
              const split = SplitText.create(el, { type: "lines", aria: "auto" });
              splits.push(split);
              const tl = buildWipe(split.lines, { stagger: 0.08, fill: 0.3, reveal: 0.5 });
              ScrollTrigger.create({ trigger: el, start: "top 85%", once: true, onEnter: () => tl.play() });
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
