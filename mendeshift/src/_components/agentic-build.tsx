"use client";

import { useEffect } from "react";
import { gsap } from "gsap";

import { prefersReducedMotion } from "@/lib/motion";

/**
 * Agentic build — ILUSTRAÇÃO (skill Life_Mode `skills/proprias/agentic-build`).
 *
 * Agentes "mendebot" passam pelas seções abaixo do hero e selecionam os
 * componentes que já existem, como se estivessem montando a página. Não
 * altera nada do site: tudo vive numa camada `position: fixed` própria,
 * `pointer-events: none`, fora do layout.
 *
 * Construção por TEMPO, não por scrub: cada componente entra numa fila quando
 * aparece na tela e um agente livre o "constrói" em ~1 s. A posição é lida do
 * elemento a cada quadro (getBoundingClientRect), então o agente nunca fica
 * para trás no scroll e termina mesmo no rodapé, onde não há mais o que rolar.
 */

const SECTIONS = "#work, #about, #services, #process, #contact, #writing, #colophon";
const PICK = "h1, h2, h3, img, figure, p, li, a, button";
const MAX_PER_SECTION = 6;

const AGENTS = [
  { label: "mendebot · layout", accent: false },
  { label: "mendebot · interface", accent: true },
  { label: "mendebot · conteúdo", accent: false },
  { label: "mendebot · mídia", accent: false },
];

const LABEL: Record<string, string> = {
  H1: "título", H2: "título", H3: "título", IMG: "imagem", FIGURE: "mídia",
  P: "texto", LI: "item", A: "link", BUTTON: "botão",
};

const ARROW =
  '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path d="M1 1l6.5 15 2.2-6.3L16 7.5z"/></svg>';

type Agent = {
  cur: HTMLDivElement; box: HTMLDivElement; tag: HTMLSpanElement;
  x: number; y: number; shown: boolean; idleSince: number;
  task: { el: Element; name: string; p: number; fromX: number; fromY: number } | null;
};

const ease = gsap.parseEase("power3.inOut");
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function usable(el: Element) {
  const r = el.getBoundingClientRect();
  return r.width > 8 && r.height > 8 && !el.closest('[aria-hidden="true"], [hidden]');
}

export function AgenticBuild() {
  useEffect(() => {
    if (prefersReducedMotion()) return;

    const targets: Element[] = [];
    document.querySelectorAll(SECTIONS).forEach((section) => {
      const all = Array.from(section.querySelectorAll(PICK)).filter(usable);
      targets.push(...all.filter((el) => !all.some((o) => o !== el && o.contains(el))).slice(0, MAX_PER_SECTION));
    });
    if (!targets.length) return;

    const layer = document.createElement("div");
    layer.className = "ab-layer";
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);

    const agents: Agent[] = AGENTS.map((a) => {
      const cur = document.createElement("div");
      cur.className = a.accent ? "ab-cursor ab-accent" : "ab-cursor";
      cur.innerHTML = `${ARROW}<em>${a.label}</em>`;
      const box = document.createElement("div");
      box.className = a.accent ? "ab-box ab-accent" : "ab-box";
      box.innerHTML = "<b></b><b></b><b></b><b></b><span></span>";
      layer.append(box, cur);
      return { cur, box, tag: box.querySelector("span")!, x: 0, y: 0, shown: false, idleSince: 0, task: null };
    });

    const queue: Element[] = [];
    const done = new WeakSet<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting && !done.has(e.target) && !queue.includes(e.target)) queue.push(e.target);
      }
    }, { threshold: 0.3 });
    targets.forEach((t) => io.observe(t));

    const inView = (r: DOMRect) => r.bottom > 0 && r.top < window.innerHeight;

    const assign = (agent: Agent, now: number) => {
      while (queue.length) {
        const el = queue.shift()!;
        done.add(el);
        io.unobserve(el);
        const r = el.getBoundingClientRect();
        if (!inView(r)) continue; // passou rápido demais: segue sem ele
        if (!agent.shown) {
          // entra pela borda mais próxima do alvo
          agent.x = r.left < window.innerWidth / 2 ? -24 : window.innerWidth + 8;
          agent.y = r.top;
          agent.shown = true;
          agent.cur.style.opacity = "1";
        }
        const name = LABEL[el.tagName] ?? "bloco";
        agent.task = { el, name, p: 0, fromX: agent.x, fromY: agent.y };
        // fila grande (scroll rápido) = agentes mais rápidos
        const dur = Math.max(0.5, 1.1 - queue.length * 0.08);
        gsap.to(agent.task, { p: 1, duration: dur, ease: "none" });
        return;
      }
      if (agent.shown && now - agent.idleSince > 1.4) {
        agent.shown = false;
        agent.cur.style.opacity = "0";
      }
    };

    const tick = (time: number) => {
      for (const agent of agents) {
        const t = agent.task;
        if (!t) {
          assign(agent, time);
          continue;
        }
        const r = t.el.getBoundingClientRect();
        // 0–0.4: vai ao canto; 0.4–0.9: arrasta a seleção; 0.9–1: solta
        const go = ease(clamp01(t.p / 0.4));
        const drag = ease(clamp01((t.p - 0.4) / 0.5));
        if (t.p < 0.4) {
          agent.x = t.fromX + (r.left - t.fromX) * go;
          agent.y = t.fromY + (r.top - t.fromY) * go;
          agent.box.style.visibility = "hidden";
        } else {
          const w = r.width * drag, h = r.height * drag;
          agent.x = r.left + w;
          agent.y = r.top + h;
          agent.box.style.visibility = "visible";
          agent.box.style.transform = `translate3d(${r.left}px, ${r.top}px, 0)`;
          agent.box.style.width = `${w}px`;
          agent.box.style.height = `${h}px`;
          agent.tag.textContent = `${t.name} · ${Math.round(w)}×${Math.round(h)}`;
        }
        agent.cur.style.transform = `translate3d(${agent.x}px, ${agent.y}px, 0)`;
        if (t.p >= 1) {
          agent.box.style.visibility = "hidden";
          agent.task = null;
          agent.idleSince = time;
        }
      }
    };
    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      io.disconnect();
      agents.forEach((a) => a.task && gsap.killTweensOf(a.task));
      layer.remove();
    };
  }, []);

  return null;
}
