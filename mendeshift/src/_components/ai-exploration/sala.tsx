"use client";

import Image, { getImageProps } from "next/image";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";

import { ShaderImage } from "@/_components/shader-image";
import { prefersReducedMotion } from "@/lib/motion";
import { measure, type Tone } from "./contrast";
import type { CidadeLabels, LocalId } from "./cidade-cena";

// Chunk próprio, baixado só quando o slide da cidade está na tela (Playbook WebGL O2).
const CidadeCena = dynamic(() => import("./cidade-cena"), { ssr: false });

/**
 * Sala da AI Exploration (plano 09-Plano-IA, Frente 2).
 *
 * Uma imagem por vez, de ponta a ponta. Molde: nicolaromei.com/ai-exploration
 * Saída girando e encolhendo (2 s), entrada pelo recorte (1,5 s, 0,75 s depois).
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
  /** Cena 3D por cima do pôster (src). Com movimento reduzido, só o pôster. */
  cidade?: { src: string; local: LocalId; labels: CidadeLabels };
  /** Largura ÷ altura do arquivo. Define o tamanho baixado (ver coverSizes). */
  ratio: number;
};

/**
 * `sizes` de uma imagem em `object-fit: cover` na tela inteira. Em tela mais
 * estreita que a imagem (celular em pé), ela é cortada nas laterais e fica com
 * largura = altura da tela × proporção, não 100vw. Sem isso o navegador baixa
 * a versão pela largura da tela e estica ~3× no celular.
 */
export const coverSizes = (ratio: number) => `(max-aspect-ratio: ${Math.round(ratio * 1000)}/1000) ${Math.ceil(ratio * 100)}vh, 100vw`;

const FULL = "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)";
// Tempos lidos do código do Nicola Romei em 2026-12-05 (padrão escolhido: o mais parecido com o dele).
const EXIT = (d: 1 | -1): gsap.TweenVars => ({ scale: 0.25, rotation: 30, y: d > 0 ? "-200vh" : "200vh", autoAlpha: 0, duration: 2, ease: "power4.inOut" });
const ENTER_DELAY = 0.75;
const ENTER_FROM = (d: 1 | -1): gsap.TweenVars => ({
  y: d > 0 ? "100vh" : "-100vh",
  clipPath: d > 0 ? "polygon(20% 20%, 80% 20%, 80% 100%, 20% 100%)" : "polygon(20% 0%, 80% 0%, 80% 80%, 20% 80%)",
});
const ENTER: gsap.TweenVars = { y: 0, clipPath: FULL, duration: 1.5, ease: "power4.out" };
const TEXT_AT = 0.75;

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

export function Sala({
  slides,
  labels,
  className,
}: {
  slides: Slide[];
  className?: string;
  labels: { intro: string; copy: string; copied: string; back: string; backHref: string; cases: string; casesHref: string; prev: string; next: string; kicker: string; city?: { label: string; href: string } };
}) {
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  // O tom vai direto no DOM: 8 re-renders da sala (um por imagem medida) somavam tempo de bloqueio no celular.
  const sections = useRef<(HTMLElement | null)[]>([]);
  // O próximo slide só monta depois que a página carregou: a foto dele (até 3840 px) disputava a rede e a CPU do 1º.
  const [warm, setWarm] = useState(false);
  // A cena 3D só liga no 1º gesto: até lá o pôster fica parado e a página carrega leve (Lighthouse; plano aprovado pelo Zeca, 2026-12-19).
  const [gesto, setGesto] = useState(false);
  const [seen, setSeen] = useState<ReadonlySet<number>>(() => new Set([0]));
  const root = useRef<HTMLDivElement>(null);
  const state = useRef({ index: 0, busy: false, last: 0 });

  const slideEls = () => Array.from(root.current?.querySelectorAll<HTMLElement>(".sala-slide") ?? []);
  const charsOf = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>(".sala-char"));

  // Estado inicial e entrada do primeiro slide.
  useLayoutEffect(() => {
    const els = Array.from(root.current?.querySelectorAll<HTMLElement>(".sala-slide") ?? []);
    els.forEach((el, j) => gsap.set(el, { autoAlpha: j === 0 ? 1 : 0, clipPath: FULL, zIndex: j === 0 ? 2 : 1 }));
    const first = els[0];
    if (first) {
      breakTitle(charsOf(first));
      burst(charsOf(first), 0.3);
    }
  }, []);

  const go = useCallback((dir: 1 | -1, target?: number) => {
    const s = state.current;
    const now = performance.now();
    if (s.busy || now - s.last < 1000) return;
    s.busy = true;
    s.last = now;
    const els = slideEls();
    const cur = els[s.index];
    const nextIndex = target ?? (s.index + dir + els.length) % els.length;
    const next = els[nextIndex];
    if (nextIndex === s.index) { s.busy = false; return; }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setSeen((prev) => new Set(prev).add(nextIndex));
    setIndex(nextIndex);

    if (reduce) {
      gsap.to(cur, { autoAlpha: 0, duration: 0.3, zIndex: 1 });
      gsap.fromTo(next, { autoAlpha: 0, zIndex: 2 }, { autoAlpha: 1, duration: 0.3, onComplete: () => { s.index = nextIndex; s.busy = false; } });
      gsap.set(charsOf(next), { opacity: 1 });
      return;
    }

    gsap.to(cur, {
      ...EXIT(dir),
      zIndex: 1,
      force3D: true,
      onComplete: () => { gsap.set(cur, { y: 0, rotation: 0, scale: 1, clipPath: FULL }); },
    });
    gsap.delayedCall(ENTER_DELAY, () => {
      gsap.set(next, { ...ENTER_FROM(dir), autoAlpha: 1, zIndex: 2, force3D: true });
      breakTitle(charsOf(next));
      gsap.to(next, {
        ...ENTER,
        force3D: true,
        onStart: () => {
          burst(charsOf(next), TEXT_AT);
        },
        onComplete: () => {
          s.index = nextIndex;
          s.busy = false;
        },
      });
    });
  }, []);

  useEffect(() => {
    const evs = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    const on = () => { setGesto(true); off(); };
    const off = () => evs.forEach((e) => window.removeEventListener(e, on, true));
    evs.forEach((e) => window.addEventListener(e, on, { capture: true, passive: true }));
    return off;
  }, []);

  useEffect(() => {
    const on = () => ("requestIdleCallback" in window ? requestIdleCallback(() => setWarm(true), { timeout: 1500 }) : setWarm(true));
    if (document.readyState === "complete") on();
    else window.addEventListener("load", on, { once: true });
    return () => window.removeEventListener("load", on);
  }, []);

  // Contraste do título: mede cada imagem na proporção da tela (regra geral, §4.3 do plano).
  useEffect(() => {
    let alive = true;
    let timer = 0;
    const imgs = new Map<string, Promise<HTMLImageElement>>();
    // Mede numa miniatura de 640 px (a faixa lida tem 64 px): baixar e decodificar o original travava a página.
    const load = (src: string) => {
      if (!imgs.has(src)) {
        const img = new window.Image();
        img.decoding = "async";
        // A versão 1× do srcset (w=640); `props.src` é a 2× (w=1920).
        const { srcSet, src: fallback } = getImageProps({ src, alt: "", width: 640, height: 640, quality: 75 }).props;
        img.src = srcSet?.split(", ")[0]?.split(" ")[0] || fallback;
        imgs.set(src, img.decode().then(() => img));
      }
      return imgs.get(src)!;
    };
    const idle = () => new Promise<void>((res) => ("requestIdleCallback" in window ? requestIdleCallback(() => res(), { timeout: 400 }) : setTimeout(res, 16)));
    const run = async () => {
      const w = window.innerWidth, h = window.innerHeight;
      // Uma imagem por vez, no tempo ocioso, para não bloquear a interação.
      for (const [i, s] of slides.entries()) {
        await idle();
        if (!alive) return;
        let tone: Tone = { tom: "claro", faixa: false };
        try {
          tone = measure(await load(s.src), w, h);
        } catch {}
        const el = sections.current[i];
        if (!alive || !el) continue;
        el.dataset.tom = tone.tom;
        el.toggleAttribute("data-faixa", tone.faixa);
      }
    };
    run();
    const onResize = () => {
      clearTimeout(timer);
      timer = window.setTimeout(run, 200);
    };
    window.addEventListener("resize", onResize);
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [slides]);

  // Âncora: /ai-exploration/<pasta>#<id> abre aquele slide.
  useEffect(() => {
    const open = () => {
      const i = slides.findIndex((s) => `#${s.id}` === location.hash);
      if (i < 0) return;
      state.current.last = -Infinity; // a trava de 1 s entre trocas não vale para a âncora (em produção a página monta antes de 1 s)
      go(i > state.current.index ? 1 : -1, i);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [go, slides]);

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

  // Prefetch só com intenção (toque, mouse, foco): o automático baixava e processava as rotas
  // logo após o carregamento e travava o celular (tempo de bloqueio no Lighthouse).
  const router = useRouter();
  const intent = (href: string) => {
    const go = () => router.prefetch(href);
    return { prefetch: false as const, onPointerEnter: go, onTouchStart: go, onFocus: go };
  };
  const current = slides[index];
  // Só o slide atual e os vizinhos têm imagem/shader montados: os 8 ficam empilhados no mesmo lugar,
  // então todos "aparecem" para o navegador e baixariam e ligariam o WebGL de uma vez.
  // O anterior só fica montado depois de visitado (já está no cache): no início, o "anterior" do 1º é o
  // último slide, e montá-lo ligaria um shader com duas fotos grandes antes de qualquer interação.
  const near = (i: number) => i === index || ((warm || index > 0) && i === (index + 1) % slides.length) || (seen.has(i) && i === (index - 1 + slides.length) % slides.length);
  const copy = async () => {
    if (!current.prompt) return;
    try {
      await navigator.clipboard.writeText(current.prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  return (
    <div ref={root} className={className ? `sala ${className}` : "sala"} data-lenis-prevent aria-roledescription="carrossel" aria-label="AI Exploration">
      <style>{CSS}</style>
      {slides.map((s, i) => (
        <section key={s.id} ref={(el) => { sections.current[i] = el; }} className="sala-slide" aria-hidden={i !== index} aria-roledescription="slide" aria-label={`${i + 1} / ${slides.length}`}>
          {!near(i) ? null : s.cidade ? (
            <>
              <Image className="sala-media" src={s.src} alt={s.alt} fill sizes={coverSizes(s.ratio)} priority={i === 0} quality={75} />
              {i === index && gesto && !prefersReducedMotion() && <CidadeCena src={s.cidade.src} local={s.cidade.local} labels={s.cidade.labels} />}
            </>
          ) : s.shader ? (
            <ShaderImage className="sala-media" src={s.src} alt={s.alt} sizes={coverSizes(s.ratio)} position={s.shader.position} wardrobeSrc={s.shader.wardrobeSrc} trackParent />
          ) : (
            <Image className="sala-media" src={s.src} alt={s.alt} fill sizes={coverSizes(s.ratio)} priority={i === 0} quality={90} />
          )}
          <div className="sala-scrim" aria-hidden="true" />
          <div className="sala-band" aria-hidden="true" />
          <h2 className="sala-title" aria-label={s.title}>
            <span aria-hidden="true">
              {s.title.split(" ").map((word, w) => (
                <span key={w}>
                  {w > 0 && " "}
                  <span className="sala-word">
                    {word.split("").map((ch, j) => (
                      <span key={j} className="sala-char">{ch}</span>
                    ))}
                  </span>
                </span>
              ))}
            </span>
          </h2>
        </section>
      ))}

      <div className="sala-ui">
        <nav className="sala-back">
          <span className="sala-mask"><Link className="sala-line sala-btn" href={labels.backHref} {...intent(labels.backHref)}>{labels.back}</Link></span>
          <span className="sala-mask"><Link className="sala-line" href={labels.casesHref} {...intent(labels.casesHref)}>{labels.cases}</Link></span>
          {labels.city && <span className="sala-mask"><Link className="sala-line" href={labels.city.href} {...intent(labels.city.href)}>{labels.city.label}</Link></span>}
        </nav>
        <p className="sala-intro"><span className="sala-mask"><span className="sala-line">{labels.intro}</span></span></p>
        <p className="sala-kicker"><span>{labels.kicker}</span><span>AI EXPLORATION</span></p>
        <div className="sala-action">
          {current.prompt ? (
            <button type="button" onClick={copy}>{copied ? labels.copied : labels.copy}</button>
          ) : current.link ? (
            <Link href={current.link.href} {...intent(current.link.href)}>{current.link.label} ↗</Link>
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
.sala{position:fixed;inset:0;z-index:75;background:#0b0c0f;overflow:hidden;touch-action:none;color:#f3f3f3;--pad:clamp(16px,2vw,28px)}
.sala-slide{position:absolute;inset:0;will-change:transform,clip-path;transform-origin:50% 50%}
.sala-media{position:absolute!important;inset:0;width:100%!important;height:100%!important;object-fit:cover}
.sala-slide .sala-media img,.sala-slide .sala-media canvas{width:100%!important;height:100%!important;object-fit:cover}
.sala-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,12,15,.45) 0%,rgba(11,12,15,0) 20%,rgba(11,12,15,0) 72%,rgba(11,12,15,.55) 100%);pointer-events:none}
.sala-title{position:absolute;inset:0;display:grid;place-items:center;margin:0;padding:0 var(--pad);text-align:center;pointer-events:none;text-wrap:balance;
  font:400 clamp(22px,5.2vw,100px)/1.05 var(--font-sala),var(--font-sans),sans-serif;letter-spacing:.01em;text-transform:uppercase;color:#f3f3f3;transition:color 0s}
.sala-word{white-space:nowrap}
.sala-slide[data-tom=escuro] .sala-title{color:#0b0c0f}
.sala-band{position:absolute;left:0;right:0;top:30%;bottom:30%;pointer-events:none;opacity:0;
  background:linear-gradient(180deg,rgba(11,12,15,0) 0%,rgba(11,12,15,.62) 28%,rgba(11,12,15,.62) 72%,rgba(11,12,15,0) 100%)}
.sala-slide[data-faixa] .sala-band{opacity:1}
.sala-ui{position:absolute;inset:0;z-index:5;pointer-events:none;font:500 10px/1.35 var(--font-sans),sans-serif;letter-spacing:.02em;text-transform:uppercase}
.sala-ui a,.sala-ui button{pointer-events:auto}
.sala-mask{display:block;overflow:hidden}
.sala-line{display:block}
.sala-back{position:absolute;left:var(--pad);top:calc(var(--pad) - 6px);display:grid;gap:0}
.sala-back a{display:flex;align-items:center;min-height:24px;color:#f3f3f3;text-decoration:none;opacity:.8;transition:opacity 150ms ease-out}
@media (hover:hover){.sala-back a:hover{opacity:1}
.sala-back{gap:10px}
.sala-back .sala-btn{display:inline-flex;width:fit-content;min-height:44px;padding:0 18px;border:1px solid rgb(243 243 243 / .4);background:rgb(11 12 15 / .55);font:500 11px/1 var(--font-mono),monospace;letter-spacing:.18em;text-transform:uppercase;opacity:1;transition:background-color 150ms ease-out,color 150ms ease-out,border-color 150ms ease-out}
.sala-back .sala-btn:hover{background:#f3f3f3;color:#0b0c0f;border-color:#f3f3f3}
.sala-back .sala-btn:focus-visible{outline:2px solid #f3f3f3;outline-offset:3px}}
.sala-intro{position:absolute;left:50%;top:var(--pad);width:min(420px,34vw);margin:0}
.sala-kicker{position:absolute;left:var(--pad);bottom:var(--pad);margin:0;display:grid;gap:1px}
.sala-kicker span:first-child{color:#ff4d4f}
.sala-action{position:absolute;left:50%;bottom:var(--pad);transform:translateX(-50%)}
.sala-action button,.sala-action a{height:26px;min-width:120px;padding:0 14px;display:inline-flex;align-items:center;justify-content:center;background:#f3f3f3;color:#0b0c0f;border:0;
  font:inherit;text-transform:inherit;letter-spacing:inherit;cursor:pointer;text-decoration:none;transition:transform 160ms cubic-bezier(.23,1,.32,1)}
.sala-action button:active,.sala-action a:active{transform:scale(.97)}
.sala-count{position:absolute;right:var(--pad);bottom:var(--pad);margin:0;display:flex;gap:8px;font-variant-numeric:tabular-nums}
.sala-count span{opacity:.5}
.sala-sr button{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.sala-sr button:focus-visible{width:auto;height:30px;clip:auto;left:50%;bottom:64px;transform:translateX(-50%);padding:0 14px;background:#0b0c0f;color:#f3f3f3;border:1px solid #f3f3f3}
.sala :focus-visible{outline:2px solid #ff4d4f;outline-offset:3px}
@media (max-width:720px){
  .sala{--pad:16px}
  .sala-intro{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
  .sala-count{top:calc(var(--pad) + env(safe-area-inset-top));bottom:auto}
  .sala-back{top:calc(var(--pad) + env(safe-area-inset-top))}
  .sala-kicker,.sala-action{bottom:calc(var(--pad) + env(safe-area-inset-bottom))}
  .sala-action{left:auto;right:var(--pad);transform:none}
}
`;
