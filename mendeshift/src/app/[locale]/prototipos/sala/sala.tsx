"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "gsap";

import { ShaderImage } from "@/_components/shader-image";
import { ProtoPicker } from "../proto-picker";

/**
 * PROTÓTIPO — sala da AI Exploration (plano 09-Plano-IA, Frente 2). Não é código de produção.
 *
 * Uma imagem por vez, de ponta a ponta. Molde: nicolaromei.com/ai-exploration
 * (tempos lidos do código dele em 2026-12-05). Duas variantes, no eixo "intensidade do movimento":
 *  1. Fiel — saída girando e encolhendo (2 s), entrada pelo recorte (1,5 s, 0,75 s depois)
 *  2. Contido — mesma estrutura, sem giro, troca em ~1,2 s
 * O título "pisca" letra a letra só por opacidade: o brilho do original seria clarão (DNA).
 */

export type Slide = {
  id: string;
  title: string;
  alt: string;
  src: string;
  prompt?: string;
  link?: { href: string; label: string };
  shader?: { position?: number; wardrobeSrc?: string };
};

const NAMES = ["Fiel", "Contido"];

type Motion = {
  exit: (dir: 1 | -1) => gsap.TweenVars;
  delay: number;
  enterFrom: (dir: 1 | -1) => gsap.TweenVars;
  enter: gsap.TweenVars;
  textAt: number;
};

const FULL = "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)";
const MOTIONS: Motion[] = [
  {
    exit: (d) => ({ scale: 0.25, rotation: 30, y: d > 0 ? "-200vh" : "200vh", autoAlpha: 0, duration: 2, ease: "power4.inOut" }),
    delay: 0.75,
    enterFrom: (d) => ({
      y: d > 0 ? "100vh" : "-100vh",
      clipPath: d > 0 ? "polygon(20% 20%, 80% 20%, 80% 100%, 20% 100%)" : "polygon(20% 0%, 80% 0%, 80% 80%, 20% 80%)",
    }),
    enter: { y: 0, clipPath: FULL, duration: 1.5, ease: "power4.out" },
    textAt: 0.75,
  },
  {
    exit: (d) => ({ scale: 0.92, y: d > 0 ? "-18vh" : "18vh", autoAlpha: 0, duration: 1.1, ease: "power3.inOut" }),
    delay: 0.25,
    enterFrom: (d) => ({
      y: d > 0 ? "6vh" : "-6vh",
      clipPath: d > 0 ? "polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)" : "polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)",
    }),
    enter: { y: 0, clipPath: FULL, duration: 1.1, ease: "power3.out" },
    textAt: 0.4,
  },
];

/** Título "quebrado" que pisca e assenta (só opacidade). */
function burst(chars: HTMLElement[], at = 0) {
  const tl = gsap.timeline({ delay: at });
  const n = Math.min(140, Math.max(70, chars.length * 6));
  for (let i = 0; i < n; i++) {
    const c = chars[Math.floor(Math.random() * chars.length)];
    tl.to(c, { opacity: Math.random() * 0.15, duration: 0.02, ease: "none" }, Math.random() * 0.9)
      .to(c, { opacity: 1, duration: 0.03, ease: "none" }, ">")
      .to(c, { opacity: 0.1 + Math.random() * 0.25, duration: 0.02, ease: "none" }, ">")
      .to(c, { opacity: 1, duration: 0.04, ease: "none" }, ">");
  }
  tl.to(chars, { opacity: 1, duration: 0.18, stagger: 0.008 });
  return tl;
}

function breakTitle(chars: HTMLElement[]) {
  chars.forEach((c) => gsap.set(c, { opacity: Math.random() < 0.25 ? 0 : 0.2 + Math.random() * 0.8 }));
}

export function SalaProto({
  slides,
  labels,
}: {
  slides: Slide[];
  labels: { intro: string; copy: string; copied: string; back: string; cases: string; prev: string; next: string; kicker: string };
}) {
  const [variant, setVariant] = useState(0);
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const state = useRef({ index: 0, busy: false, last: 0 });

  const slideEls = () => Array.from(root.current?.querySelectorAll<HTMLElement>(".sala-slide") ?? []);
  const charsOf = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>(".sala-char"));
  const linesOf = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>(".sala-line"));

  // Monta o estado inicial (e de novo ao trocar a variante ou repetir).
  const onChange = useCallback((i: number) => {
    setVariant(i);
    const els = Array.from(root.current?.querySelectorAll<HTMLElement>(".sala-slide") ?? []);
    gsap.killTweensOf(els);
    els.forEach((el, j) => gsap.set(el, { autoAlpha: j === 0 ? 1 : 0, y: 0, scale: 1, rotation: 0, clipPath: FULL, zIndex: j === 0 ? 2 : 1 }));
    state.current = { index: 0, busy: false, last: 0 };
    setIndex(0);
    const first = els[0];
    if (first) {
      breakTitle(charsOf(first));
      gsap.fromTo(linesOf(first), { yPercent: 100 }, { yPercent: 0, duration: 1, ease: "power4.out", stagger: 0.05, delay: 0.2 });
      burst(charsOf(first), 0.3);
    }
  }, []);

  const go = useCallback((dir: 1 | -1) => {
    const s = state.current;
    const now = performance.now();
    if (s.busy || now - s.last < 1000) return;
    s.busy = true;
    s.last = now;
    const els = slideEls();
    const cur = els[s.index];
    const nextIndex = (s.index + dir + els.length) % els.length;
    const next = els[nextIndex];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setIndex(nextIndex);

    if (reduce) {
      gsap.to(cur, { autoAlpha: 0, duration: 0.3, zIndex: 1 });
      gsap.fromTo(next, { autoAlpha: 0, zIndex: 2 }, { autoAlpha: 1, duration: 0.3, onComplete: () => { s.index = nextIndex; s.busy = false; } });
      gsap.set(charsOf(next), { opacity: 1 });
      gsap.set(linesOf(next), { yPercent: 0 });
      return;
    }

    const m = MOTIONS[variant];
    gsap.to(cur, {
      ...m.exit(dir),
      zIndex: 1,
      force3D: true,
      onComplete: () => { gsap.set(cur, { y: 0, rotation: 0, scale: 1, clipPath: FULL }); },
    });
    gsap.delayedCall(m.delay, () => {
      gsap.set(next, { ...m.enterFrom(dir), autoAlpha: 1, zIndex: 2, force3D: true });
      gsap.set(linesOf(next), { yPercent: 100 });
      breakTitle(charsOf(next));
      gsap.to(next, {
        ...m.enter,
        force3D: true,
        onStart: () => {
          burst(charsOf(next), m.textAt);
          gsap.to(linesOf(next), { yPercent: 0, duration: 1, ease: "power4.out", stagger: 0.05, delay: m.textAt });
        },
        onComplete: () => {
          s.index = nextIndex;
          s.busy = false;
        },
      });
    });
  }, [variant]);

  // Roda, toque e teclado. A sala ocupa a tela: o scroll da página fica parado.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (Math.abs(e.deltaY) > 4) go(e.deltaY > 0 ? 1 : -1);
    };
    let startY = 0, armed = false;
    const onStart = (e: TouchEvent) => { startY = e.touches[0].clientY; armed = true; };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length > 1 || (window.visualViewport?.scale ?? 1) > 1.01) { armed = false; return; }
      if (e.cancelable) e.preventDefault();
      const d = startY - e.touches[0].clientY;
      if (armed && Math.abs(d) > 50) { armed = false; go(d > 0 ? 1 : -1); }
    };
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowDown", "ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(1); }
      if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); go(-1); }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("keydown", onKey);
    return () => {
      html.style.overflow = prev;
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      window.removeEventListener("keydown", onKey);
    };
  }, [go]);

  const current = slides[index];
  const copy = async () => {
    if (!current.prompt) return;
    try {
      await navigator.clipboard.writeText(current.prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  return (
    <div ref={root} className="sala" data-lenis-prevent aria-roledescription="carrossel" aria-label="AI Exploration">
      <style>{CSS}</style>
      <ProtoPicker names={NAMES} onChange={onChange} position="top" />

      {slides.map((s, i) => (
        <section key={s.id} className="sala-slide" aria-hidden={i !== index} aria-roledescription="slide" aria-label={`${i + 1} / ${slides.length}`}>
          {s.shader ? (
            <ShaderImage className="sala-media" src={s.src} alt={s.alt} sizes="100vw" position={s.shader.position} wardrobeSrc={s.shader.wardrobeSrc} trackParent />
          ) : (
            <Image className="sala-media" src={s.src} alt={s.alt} fill sizes="100vw" priority={i === 0} quality={90} />
          )}
          <div className="sala-scrim" aria-hidden="true" />
          <h2 className="sala-title" aria-label={s.title}>
            <span aria-hidden="true">
              {`(${s.title})`.split("").map((ch, j) => (
                <span key={j} className="sala-char">{ch === " " ? " " : ch}</span>
              ))}
            </span>
          </h2>
        </section>
      ))}

      <div className="sala-ui">
        <nav className="sala-back">
          <span className="sala-mask"><Link className="sala-line" href="/">{labels.back}</Link></span>
          <span className="sala-mask"><Link className="sala-line" href="/projetos">{labels.cases}</Link></span>
        </nav>
        <p className="sala-intro"><span className="sala-mask"><span className="sala-line">{labels.intro}</span></span></p>
        <p className="sala-kicker"><span>{labels.kicker}</span><span>AI EXPLORATION</span></p>
        <div className="sala-action">
          {current.prompt ? (
            <button type="button" onClick={copy}>{copied ? labels.copied : labels.copy}</button>
          ) : current.link ? (
            <Link href={current.link.href}>{current.link.label} ↗</Link>
          ) : null}
        </div>
        <p className="sala-count" aria-live="polite">
          {String(index + 1).padStart(2, "0")} <span>/</span> {String(slides.length).padStart(2, "0")}
        </p>
        <div className="sala-sr">
          <button type="button" onClick={() => go(-1)}>{labels.prev}</button>
          <button type="button" onClick={() => go(1)}>{labels.next}</button>
        </div>
      </div>
    </div>
  );
}

const CSS = `
.sala{position:fixed;inset:0;z-index:70;background:#0b0c0f;overflow:hidden;touch-action:none;color:#f3f3f3}
.sala-slide{position:absolute;inset:0;will-change:transform,clip-path;transform-origin:50% 50%}
.sala-media{position:absolute!important;inset:0;width:100%!important;height:100%!important;object-fit:cover}
.sala-slide .sala-media img,.sala-slide .sala-media canvas{width:100%!important;height:100%!important;object-fit:cover}
.sala-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,12,15,.42) 0%,rgba(11,12,15,0) 22%,rgba(11,12,15,0) 70%,rgba(11,12,15,.5) 100%);pointer-events:none}
.sala-title{position:absolute;inset:0;display:grid;place-items:center;margin:0;padding:0 4vw;text-align:center;pointer-events:none;
  font:400 clamp(44px,8.2vw,150px)/.9 var(--font-display),sans-serif;letter-spacing:.01em;text-transform:uppercase;color:#f3f3f3}
.sala-ui{position:absolute;inset:0;z-index:5;pointer-events:none;font:500 11px/1.35 var(--font-mono),ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase}
.sala-ui a,.sala-ui button{pointer-events:auto}
.sala-mask{display:block;overflow:hidden}
.sala-line{display:block}
.sala-back{position:absolute;left:clamp(14px,2vw,28px);top:clamp(14px,2vw,24px);display:grid;gap:2px}
.sala-back a{color:#f3f3f3;text-decoration:none;opacity:.85}
.sala-back a:hover{opacity:1;text-decoration:underline}
.sala-intro{position:absolute;right:clamp(14px,2vw,28px);top:clamp(14px,2vw,24px);max-width:min(440px,52vw);margin:0;text-align:left}
.sala-kicker{position:absolute;left:clamp(14px,2vw,28px);bottom:clamp(14px,2vw,24px);margin:0;display:grid;gap:2px}
.sala-kicker span:first-child{color:#ff4d4f}
.sala-action{position:absolute;left:50%;bottom:clamp(14px,2vw,24px);transform:translateX(-50%)}
.sala-action button,.sala-action a{height:30px;padding:0 18px;display:inline-flex;align-items:center;background:#f3f3f3;color:#0b0c0f;border:0;font:inherit;text-transform:inherit;letter-spacing:inherit;cursor:pointer;text-decoration:none;
  transition:transform 160ms cubic-bezier(.23,1,.32,1)}
.sala-action button:active,.sala-action a:active{transform:scale(.97)}
.sala-count{position:absolute;right:clamp(14px,2vw,28px);bottom:clamp(14px,2vw,24px);margin:0;display:flex;gap:10px}
.sala-count span{opacity:.5}
.sala-sr button{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.sala-sr button:focus-visible{width:auto;height:30px;clip:auto;left:50%;bottom:64px;transform:translateX(-50%);padding:0 14px;background:#0b0c0f;color:#f3f3f3;border:1px solid #f3f3f3}
.sala :focus-visible{outline:2px solid #ff4d4f;outline-offset:3px}
@media (max-width:640px){.sala-intro{max-width:60vw;font-size:10px}.sala-kicker{bottom:64px}}
`;
