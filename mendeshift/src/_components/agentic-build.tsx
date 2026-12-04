"use client";

import { useEffect } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { prefersReducedMotion } from "@/lib/motion";

gsap.registerPlugin(ScrollTrigger);

/**
 * Agentic build — ILUSTRAÇÃO (skill Life_Mode `skills/proprias/agentic-build`).
 *
 * Cursores-agente passam pelas seções abaixo do hero e "selecionam" os
 * componentes que já existem, como se estivessem montando a página.
 * Não altera nada do site: nenhum nó, classe, estilo ou altura das seções é
 * tocado. Tudo vive numa camada `position: fixed` própria, com
 * `pointer-events: none` e `overflow: hidden`, que não participa do layout.
 * O palco interno usa coordenadas do documento e é deslocado por -scrollY a
 * cada tick, então as caixas acompanham o conteúdo durante o scroll.
 */

const SECTIONS = ["#work", "#about", "#services", "#process", "#contact", "#writing", "#colophon"];
const PICK = "h1, h2, h3, img, figure, p, li, a, button";
const MAX_PER_SECTION = 6;
const GAP = 0.5;

const AGENTS = [
  { id: "layout", label: "agente · layout", accent: false },
  { id: "accent", label: "agente · acento", accent: true },
  { id: "media", label: "agente · mídia", accent: false },
  { id: "copy", label: "agente · texto", accent: false },
] as const;

const ARROW =
  '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path d="M1 1l6.5 15 2.2-6.3L16 7.5z"/></svg>';

const LABEL: Record<string, string> = {
  H1: "título", H2: "título", H3: "título", IMG: "imagem", FIGURE: "mídia",
  P: "texto", LI: "item", A: "link", BUTTON: "botão",
};

function isVisible(el: Element) {
  const r = el.getBoundingClientRect();
  return r.width > 8 && r.height > 8 && !el.closest('[aria-hidden="true"], [hidden]');
}

export function AgenticBuild() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const sections = SECTIONS.map((s) => document.querySelector<HTMLElement>(s)).filter(
      (s): s is HTMLElement => Boolean(s),
    );
    if (!sections.length) return;

    const layer = document.createElement("div");
    layer.className = "ab-layer";
    layer.setAttribute("aria-hidden", "true");
    const stage = document.createElement("div");
    stage.className = "ab-stage";
    layer.appendChild(stage);
    document.body.appendChild(layer);

    const follow = () => {
      stage.style.transform = `translate3d(${-window.scrollX}px, ${-window.scrollY}px, 0)`;
    };
    follow();
    gsap.ticker.add(follow);

    // Coordenadas no documento (independentes do scroll atual).
    const docRect = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height };
    };

    const timelines: gsap.core.Timeline[] = [];

    sections.forEach((section) => {
      const all = Array.from(section.querySelectorAll(PICK)).filter(isVisible);
      // Só o elemento de fora quando um contém o outro.
      const targets = all
        .filter((el) => !all.some((o) => o !== el && o.contains(el)))
        .slice(0, MAX_PER_SECTION);
      if (!targets.length) return;

      const els = AGENTS.map((agent) => {
        const cur = document.createElement("div");
        cur.className = agent.accent ? "ab-cursor ab-accent" : "ab-cursor";
        cur.innerHTML = `${ARROW}<em>${agent.label}</em>`;
        const box = document.createElement("div");
        box.className = agent.accent ? "ab-box ab-accent" : "ab-box";
        box.innerHTML = "<b></b><b></b><b></b><b></b><span></span>";
        stage.append(box, cur);
        return { cur, box, tag: box.querySelector("span")! };
      });

      // Cada agente parte de um canto da seção.
      const starts = [
        [0.02, 0.15], [0.96, 0.85], [0.5, 0.98], [0.2, 0.02],
      ] as const;
      els.forEach(({ cur }, k) => {
        gsap.set(cur, {
          autoAlpha: 0,
          x: () => docRect(section).x + docRect(section).w * starts[k][0],
          y: () => docRect(section).y + docRect(section).h * starts[k][1],
        });
      });

      const tl = gsap.timeline({
        defaults: { ease: "power3.inOut" },
        scrollTrigger: {
          trigger: section,
          start: "top 80%",
          end: "bottom 30%",
          scrub: 0.6,
          invalidateOnRefresh: true,
        },
      });
      tl.to(els.map((e) => e.cur), { autoAlpha: 1, duration: 0.2, stagger: 0.1 }, 0);

      targets.forEach((el, k) => {
        const { cur, box, tag } = els[k % els.length];
        const at = 0.3 + k * GAP;
        const r = () => docRect(el);
        const name = LABEL[el.tagName] ?? "bloco";
        tl.to(cur, { x: () => r().x, y: () => r().y, duration: 0.8 }, at)
          .set(box, { visibility: "visible", x: () => r().x, y: () => r().y, width: 0, height: 0 }, at + 0.8)
          .to(box, {
            width: () => r().w,
            height: () => r().h,
            duration: 0.7,
            onUpdate: () => {
              tag.textContent = `${name} · ${Math.round(box.offsetWidth)}×${Math.round(box.offsetHeight)}`;
            },
          }, at + 0.8)
          .to(cur, { x: () => r().x + r().w, y: () => r().y + r().h, duration: 0.7 }, at + 0.8)
          .set(box, { visibility: "hidden" }, at + 1.9);
      });

      tl.to(els.map((e) => e.cur), { autoAlpha: 0, duration: 0.3, stagger: 0.08 }, 0.3 + targets.length * GAP + 1.6);
      timelines.push(tl);
    });

    // Imagens e fontes mudam medidas depois do primeiro paint.
    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener("load", refresh);

    return () => {
      window.removeEventListener("load", refresh);
      gsap.ticker.remove(follow);
      timelines.forEach((tl) => {
        tl.scrollTrigger?.kill();
        tl.kill();
      });
      layer.remove();
    };
  }, []);

  return null;
}
