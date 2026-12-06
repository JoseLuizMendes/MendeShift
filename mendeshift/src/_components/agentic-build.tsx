"use client";

import { useEffect } from "react";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";

import { afterLoadIdle, prefersReducedMotion } from "@/lib/motion";

gsap.registerPlugin(SplitText);

/**
 * Agentic build (skill Life_Mode `skills/proprias/agentic-build`).
 *
 * Na primeira descida da sessão, as seções abaixo do hero começam vazias e os
 * agentes "mendebot" constroem cada peça quando ela chega na tela: o agente vai
 * até o canto, arrasta a seleção e a peça surge com ela. Título se escreve letra
 * por letra; parágrafo, palavra por palavra; imagem, botão e item se revelam
 * junto com a caixa. O estado final é o site de sempre.
 *
 * Garantias:
 * - A peça vazia ocupa o espaço (opacity), então nada salta, e segue no DOM para
 *   leitor de tela e buscador.
 * - Nada fica vazio: peça que espera demais na fila, que passa rápido pela tela
 *   ou que aparece rolando para cima surge sozinha.
 * - O que já está na tela quando o efeito liga (recarga no meio da página) fica.
 * - Os cards 3D do processo (.process-puzzle) têm a própria montagem e ficam de fora.
 * - Com "reduzir movimento", ou depois da primeira descida (sessionStorage), não roda.
 * - Camada dos agentes é `position: fixed`, `pointer-events: none`, sem blur (00-DNA §2).
 */

const SECTIONS = "#work, #about, #services, #process, #contact, #writing, #colophon";
const PICK = "h1, h2, h3, img, figure, p, li, a, button";
const FOLDERS = ".directory-icon";
const DONE_KEY = "mendeshift:agentic-build";
/** Espera máxima na fila antes de a peça surgir sem agente (s). */
const MAX_WAIT = 1.2;
const PENDING = "ab-pending";

const AGENTS = [
  { label: "mendebot · layout", accent: false },
  { label: "mendebot · interface", accent: true },
  { label: "mendebot · conteúdo", accent: false },
  { label: "mendebot · mídia", accent: false },
];

const LABEL: Record<string, string> = {
  H1: "título", H2: "título", H3: "título", IMG: "imagem", FIGURE: "mídia",
  P: "texto", LI: "item", A: "link", BUTTON: "botão", SPAN: "pasta",
};

const ARROW =
  '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path d="M1 1l6.5 15 2.2-6.3L16 7.5z"/></svg>';

/** Só texto simples vira escrita: React não mexe nele depois de montado e o split volta inteiro. */
const INLINE = new Set(["SPAN", "EM", "STRONG", "B", "I", "A", "BR", "SUP", "SUB", "SMALL", "CODE"]);
const HEADINGS = new Set(["H1", "H2", "H3"]);

type Build = { el: Element; name: string; p: number; fromX: number; fromY: number; typed: boolean };
type Agent = {
  cur: HTMLDivElement; box: HTMLDivElement; tag: HTMLSpanElement;
  x: number; y: number; shown: boolean; idleSince: number;
  task: Build | null;
};

const ease = gsap.parseEase("power3.inOut");
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function usable(el: Element) {
  const r = el.getBoundingClientRect();
  return r.width > 8 && r.height > 8 && !el.closest('[aria-hidden="true"], [hidden]');
}

function typeable(el: Element) {
  if (!HEADINGS.has(el.tagName) && el.tagName !== "P" && el.tagName !== "LI") return false;
  const text = el.textContent?.trim() ?? "";
  if (!text || text.length > 420) return false;
  return Array.from(el.querySelectorAll("*")).every((d) => INLINE.has(d.tagName) && !d.querySelector("img, svg, canvas"));
}

export function AgenticBuild() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    try {
      if (sessionStorage.getItem(DONE_KEY)) return;
    } catch {}

    // Monta depois do load, fora da hidratação: mede cada peça das seções.
    return afterLoadIdle(() => {
      const pending = new Set<Element>();
      const targets: Element[] = [];
      document.querySelectorAll(SECTIONS).forEach((section) => {
        const all = Array.from(section.querySelectorAll(PICK)).filter((el) => usable(el) && !el.closest(".portfolio-directory, .process-puzzle"));
        targets.push(...all.filter((el) => !all.some((o) => o !== el && o.contains(el))));
        targets.push(...Array.from(section.querySelectorAll(FOLDERS)).filter(usable));
      });
      // Só esvazia o que ainda está abaixo da tela: o que a pessoa já vê, fica.
      for (const el of targets) {
        if (el.getBoundingClientRect().top > window.innerHeight) {
          el.classList.add(PENDING);
          pending.add(el);
        }
      }
      if (!pending.size) return;

      const layer = document.createElement("div");
      layer.className = "ab-layer";
      layer.setAttribute("aria-hidden", "true");
      const caret = document.createElement("i");
      caret.className = "ab-caret";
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
      layer.append(caret);

      const splits = new Set<SplitText>();
      const tweens = new Set<gsap.core.Tween>();
      let typing: { chars: Element[]; shown: number } | null = null;

      /** Peça pronta: volta ao estado normal do site. */
      const settle = (el: Element) => {
        pending.delete(el);
        el.classList.remove(PENDING);
        (el as HTMLElement).style.removeProperty("clip-path");
      };

      /** Surge sem agente: corte reto da esquerda para a direita, sem blur nem clarão. */
      const reveal = (el: Element, instant = false) => {
        if (!pending.has(el)) return;
        pending.delete(el);
        io.unobserve(el);
        const node = el as HTMLElement;
        if (instant) return settle(el);
        node.style.clipPath = "inset(0 100% 0 0)";
        node.classList.remove(PENDING);
        const t = gsap.to(node, {
          clipPath: "inset(0 0% 0 0)", duration: 0.45, ease: "power2.out",
          onComplete: () => { tweens.delete(t); settle(el); },
        });
        tweens.add(t);
      };

      /** Escrita: título letra a letra, texto palavra a palavra. O split volta ao original no fim. */
      const write = (el: Element) => {
        const heading = HEADINGS.has(el.tagName);
        const split = SplitText.create(el, { type: heading ? "words,chars" : "words", aria: "auto" });
        splits.add(split);
        const pieces = (heading ? split.chars : split.words) as Element[];
        gsap.set(pieces, { opacity: 0 });
        el.classList.remove(PENDING);
        const state = { chars: pieces, shown: 0 };
        typing = state;
        const step = heading ? Math.min(0.045, 1.1 / pieces.length) : Math.min(0.035, 0.9 / pieces.length);
        const t = gsap.to(state, {
          shown: pieces.length, duration: step * pieces.length, ease: "none",
          onUpdate: () => {
            const n = Math.ceil(state.shown);
            for (let i = 0; i < n; i++) (pieces[i] as HTMLElement).style.opacity = "1";
          },
          onComplete: () => {
            tweens.delete(t);
            if (typing === state) typing = null;
            split.revert();
            splits.delete(split);
            settle(el);
          },
        });
        tweens.add(t);
      };

      const queue: { el: Element; at: number }[] = [];
      let lastY = window.scrollY, dir = 1, reachedEnd = false, finished = false;
      const readDir = () => {
        const y = window.scrollY;
        if (y !== lastY) { dir = y > lastY ? 1 : -1; lastY = y; }
      };
      const io = new IntersectionObserver((entries) => {
        readDir();
        for (const e of entries) {
          const el = e.target;
          if (!pending.has(el)) continue;
          if (e.isIntersecting) {
            // subindo, a pessoa volta para o que já passou: aparece direto
            if (dir < 0) reveal(el);
            else if (!queue.some((q) => q.el === el)) queue.push({ el, at: gsap.ticker.time });
          } else if (e.boundingClientRect.bottom < 0) {
            reveal(el, true); // passou rápido demais
          }
        }
      }, { threshold: [0, 0.3] });
      pending.forEach((el) => io.observe(el));

      const inView = (r: DOMRect) => r.bottom > 0 && r.top < window.innerHeight;

      const assign = (agent: Agent, now: number) => {
        while (queue.length) {
          const { el } = queue.shift()!;
          if (!pending.has(el)) continue;
          io.unobserve(el);
          const r = el.getBoundingClientRect();
          if (!inView(r)) { reveal(el, true); continue; }
          if (!agent.shown) {
            // entra pela borda mais próxima do alvo
            agent.x = r.left < window.innerWidth / 2 ? -24 : window.innerWidth + 8;
            agent.y = r.top;
            agent.shown = true;
            agent.cur.style.opacity = "1";
          }
          const name = LABEL[el.tagName] ?? "bloco";
          const task: Build = { el, name, p: 0, fromX: agent.x, fromY: agent.y, typed: typeable(el) };
          agent.task = task;
          // fila grande (scroll rápido) = agentes mais rápidos
          const dur = Math.max(0.45, 1.1 - queue.length * 0.08);
          const t = gsap.to(task, { p: 1, duration: dur, ease: "none", onComplete: () => { tweens.delete(t); } });
          tweens.add(t);
          return;
        }
        if (agent.shown && now - agent.idleSince > 1.4) {
          agent.shown = false;
          agent.cur.style.opacity = "0";
        }
      };

      const finish = () => {
        finished = true;
        try {
          sessionStorage.setItem(DONE_KEY, "1");
        } catch {}
        gsap.ticker.remove(tick);
        io.disconnect();
        pending.forEach((el) => reveal(el, true));
        gsap.to(layer, { opacity: 0, duration: 0.4, onComplete: () => layer.remove() });
      };

      const tick = (time: number) => {
        readDir();
        const doc = document.documentElement;
        if (!reachedEnd && window.scrollY + window.innerHeight >= doc.scrollHeight - 4) reachedEnd = true;

        // quem espera demais surge sozinho: a página nunca fica vazia esperando agente
        while (queue.length && time - queue[0].at > MAX_WAIT) reveal(queue.shift()!.el);

        // cursor de texto no fim do que já foi escrito
        const state = typing as { chars: Element[]; shown: number } | null;
        if (state && state.shown > 0) {
          const last = state.chars[Math.min(state.chars.length, Math.ceil(state.shown)) - 1];
          const r = last.getBoundingClientRect();
          caret.style.visibility = "visible";
          caret.style.height = `${r.height}px`;
          caret.style.transform = `translate3d(${r.right + 2}px, ${r.top}px, 0)`;
        } else {
          caret.style.visibility = "hidden";
        }

        // concluiu: chegou no rodapé, fila vazia e todos os agentes já saíram (o que sobrar surge no finish)
        if (reachedEnd && !queue.length && agents.every((a) => !a.task && !a.shown)) return finish();

        for (const agent of agents) {
          const t = agent.task;
          if (!t) {
            assign(agent, time);
            continue;
          }
          const r = t.el.getBoundingClientRect();
          // 0–0.4: vai ao canto; 0.4–0.9: arrasta a seleção e a peça surge com ela; 0.9–1: solta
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
            if (pending.has(t.el)) {
              if (t.typed) {
                pending.delete(t.el);
                write(t.el);
              } else {
                const node = t.el as HTMLElement;
                node.classList.remove(PENDING);
                const off = `${((1 - drag) * 100).toFixed(2)}%`;
                node.style.clipPath = `inset(0 ${off} ${off} 0)`;
              }
            } else if (!t.typed) {
              const off = `${((1 - drag) * 100).toFixed(2)}%`;
              (t.el as HTMLElement).style.clipPath = `inset(0 ${off} ${off} 0)`;
            }
          }
          agent.cur.style.transform = `translate3d(${agent.x}px, ${agent.y}px, 0)`;
          if (t.p >= 1) {
            if (!t.typed) settle(t.el);
            agent.box.style.visibility = "hidden";
            agent.task = null;
            agent.idleSince = time;
          }
        }
      };
      gsap.ticker.add(tick);

      return () => {
        if (finished) return;
        gsap.ticker.remove(tick);
        io.disconnect();
        tweens.forEach((t) => t.kill());
        splits.forEach((s) => s.revert());
        pending.forEach((el) => settle(el));
        targets.forEach((el) => {
          el.classList.remove(PENDING);
          (el as HTMLElement).style.removeProperty("clip-path");
        });
        layer.remove();
      };
    });
  }, []);

  return null;
}
