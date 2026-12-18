"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Visão de IA (plano 09-Plano-IA, Frente 1).
 *
 * Em todas as páginas: controle "Pessoa · IA" fixo embaixo. Em "IA", uma
 * transição cobre a página e abre o leitor com o Markdown real do site
 * (/llms.txt, gerado das mesmas fontes das páginas). Transição: onda de pontos
 * que nasce do controle e cobre a tela (molde HydraDB, com a retícula da casa).
 * Sem clarão (DNA): os pontos cobrem a página com o fundo, nunca acendem.
 * O controle some enquanto a pessoa rola e volta quando ela para.
 */

const CELL = 12;
const BG = "#0b0c0f";
const FG = "#e9e9ea";
const ACCENT = "#ff4d4f";

type Order = (x: number, y: number, w: number, h: number, ox: number, oy: number) => number;
// distância ao controle, com ruído: arco que sai do botão
const ORDER: Order = (x, y, w, h, ox, oy) => Math.hypot(x - ox, y - oy) / Math.hypot(w, h) + Math.random() * 0.12;
const IDLE_MS = 650;

/** Cobre (dir 1) ou descobre (dir -1) a tela em células, na ordem da variante. */
function runWave(canvas: HTMLCanvasElement, order: Order, origin: [number, number], dir: 1 | -1, duration: number) {
  return new Promise<void>((resolve) => {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);
    const cols = Math.ceil(w / CELL), rows = Math.ceil(h / CELL);
    const t0 = new Float32Array(cols * rows);
    const accent = new Uint8Array(cols * rows);
    let max = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      t0[i] = order(c * CELL, r * CELL, w, h, origin[0], origin[1]);
      accent[i] = Math.random() < 0.06 ? 1 : 0;
      max = Math.max(max, t0[i]);
    }
    const DOT = 0.18; // quanto do percurso cada célula leva de vazia a coberta
    const start = performance.now();
    const frame = (now: number) => {
      const k = Math.min(1, (now - start) / duration) * (max + DOT);
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < t0.length; i++) {
        // estado da célula: 0 vazia · 0–0,5 ponto crescendo · 0,5–1 fundo cobrindo · 1 coberta
        const local = Math.min(1, Math.max(0, (k - t0[i]) / DOT));
        const s = dir === 1 ? local : 1 - local;
        if (s <= 0) continue;
        const x = (i % cols) * CELL, y = Math.floor(i / cols) * CELL;
        if (s >= 1) {
          ctx.fillStyle = BG;
          ctx.fillRect(x, y, CELL, CELL);
          continue;
        }
        const d = Math.min(1, s / 0.5) * CELL * 0.42;
        ctx.fillStyle = accent[i] ? ACCENT : FG;
        ctx.fillRect(x + (CELL - d) / 2, y + (CELL - d) / 2, d, d);
        if (s > 0.5) {
          const f = ((s - 0.5) / 0.5) * CELL;
          ctx.fillStyle = BG;
          ctx.fillRect(x + (CELL - f) / 2, y + (CELL - f) / 2, f, f);
        }
      }
      if (now - start < duration) requestAnimationFrame(frame);
      else {
        if (dir === -1) ctx.clearRect(0, 0, w, h);
        resolve();
      }
    };
    // Primeiro quadro já sai na chamada: no descobrir (-1) a tela nasce coberta, sem um quadro da página por baixo.
    frame(start);
  });
}

const tokens = (s: string) => Math.round(s.length / 4); // estimativa comum (~4 caracteres por token)

function highlight(line: string) {
  // realce leve de Markdown: título, citação, item, link
  if (/^#{1,6} /.test(line)) return <span className="iam-h">{line}</span>;
  if (/^> /.test(line)) return <span className="iam-q">{line}</span>;
  const parts = line.split(/(\[[^\]]+\]\([^)]+\)|https?:\/\/\S+)/g);
  return parts.map((p, i) =>
    /^\[|^https?:/.test(p) ? <span key={i} className="iam-a">{p}</span> : <span key={i} className={i === 0 && /^[-*] /.test(p) ? "iam-li" : undefined}>{p}</span>,
  );
}

export function AiView() {
  const pathname = usePathname();
  // As salas da AI Exploration (/ai-exploration/<pasta>) ocupam a tela e tem os próprios controles embaixo.
  // Páginas de fechar negócio (servicos, contato): sem o controle por cima do formulário.
  const hidden = /\/(ai-exploration\/[^/]+|servicos|contato)$/.test(pathname ?? "");
  const [view, setView] = useState<"pessoa" | "ia">("pessoa");
  const [md, setMd] = useState("");
  const [copied, setCopied] = useState<"" | "md" | "agente">("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const toggle = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  useEffect(() => {
    fetch("/llms.txt").then((r) => r.text()).then(setMd).catch(() => {});
  }, []);

  useEffect(() => {
    document.documentElement.style.overflow = view === "ia" ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [view]);

  // Some enquanto rola (página ou leitor), volta quando a pessoa para.
  useEffect(() => {
    const el = toggle.current;
    if (!el) return;
    let timer = 0;
    const onScroll = () => {
      el.dataset.hidden = "";
      clearTimeout(timer);
      timer = window.setTimeout(() => delete el.dataset.hidden, IDLE_MS);
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, []);

  const go = async (next: "pessoa" | "ia") => {
    if (busy.current || next === view) return;
    const c = canvas.current;
    if (!c || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setView(next);
      return;
    }
    busy.current = true;
    const r = toggle.current!.getBoundingClientRect();
    const origin: [number, number] = [r.left + r.width / 2, r.top + r.height / 2];
    // Uma onda só por troca. Para IA os pontos cobrem a página e o leitor (mesmo fundo) fica por baixo;
    // para Pessoa a tela começa coberta, como o leitor, e a onda descobre a página.
    if (next === "ia") {
      await runWave(c, ORDER, origin, 1, 520);
      setView(next);
      await new Promise((res) => requestAnimationFrame(() => res(null)));
      c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    } else {
      const wave = runWave(c, ORDER, origin, -1, 520);
      setView(next);
      await wave;
    }
    busy.current = false;
  };

  const copy = async (kind: "md" | "agente") => {
    const text = kind === "md" ? md : `Use o contexto abaixo, do site do estúdio MendeShift (${location.origin}), para me ajudar a avaliar se ele serve para o meu projeto.\n\n${md}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(""), 1600);
    } catch {}
  };

  const lines = md.split("\n");
  const kb = (new Blob([md]).size / 1024).toFixed(1);

  if (hidden) return null;

  return (
    <>
      <style>{CSS}</style>

      {view === "ia" && (
        <div className="iam-reader">
          <header className="iam-bar">
            <div className="iam-row">
              <span className="iam-mark">MENDESHIFT<i>.</i></span>
              <span className="iam-actions">
                <button type="button" onClick={() => copy("md")}>{copied === "md" ? "Copiado" : "Copiar"}</button>
                <a href="/llms.txt" target="_blank" rel="noreferrer">Raw ↗</a>
              </span>
            </div>
            <p className="iam-meta">
              <span>GET /</span><span>Accept: text/markdown</span><span>{kb} KB</span><span>~{(tokens(md) / 1000).toFixed(1)}k tokens</span>
            </p>
          </header>
          <button type="button" className="iam-agent" onClick={() => copy("agente")}>
            <span aria-hidden="true">→</span> {copied === "agente" ? "Contexto copiado. Cole no seu agente." : "Copiar contexto para o seu agente"}
          </button>
          <ol className="iam-code">
            {lines.map((l, i) => (
              <li key={i}><span className="iam-n">{i + 1}</span><code>{l ? highlight(l) : " "}</code></li>
            ))}
          </ol>
        </div>
      )}

      <canvas ref={canvas} className="iam-wave" aria-hidden="true" />

      <div ref={toggle} role="group" aria-label="Ver como" className="iam-toggle" data-view={view}>
        <span className="iam-thumb" aria-hidden="true" />
        <button type="button" aria-pressed={view === "pessoa"} onClick={() => go("pessoa")}>Pessoa</button>
        <button type="button" aria-pressed={view === "ia"} onClick={() => go("ia")}>IA</button>
      </div>
    </>
  );
}

const CSS = `
.iam-toggle{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));z-index:90;display:grid;grid-template-columns:1fr 1fr;padding:2px;
  background:${BG};border:1px solid color-mix(in oklab,${FG} 16%,transparent);font:500 10px/1 var(--font-mono),ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;
  transform:translate(-50%,0);opacity:1;transition:transform 260ms cubic-bezier(.23,1,.32,1),opacity 200ms ease-out}
.iam-toggle[data-hidden]:not(:focus-within){transform:translate(-50%,calc(100% + 24px));opacity:0;transition-duration:180ms;transition-timing-function:ease-in}
.iam-thumb{position:absolute;top:2px;bottom:2px;left:2px;width:calc(50% - 2px);background:${FG};transition:transform 300ms cubic-bezier(.23,1,.32,1)}
.iam-toggle[data-view=ia] .iam-thumb{transform:translateX(100%)}
.iam-toggle button{position:relative;height:26px;min-width:64px;padding:0 12px;color:color-mix(in oklab,${FG} 55%,transparent);background:transparent;border:0;cursor:pointer;
  font:inherit;letter-spacing:inherit;text-transform:inherit;transition:color 200ms ease-out}
.iam-toggle button[aria-pressed=true]{color:${BG}}
@media (max-width:1023px){.iam-toggle button{height:44px}}
.iam-toggle button:focus-visible{outline:2px solid ${ACCENT};outline-offset:2px}
.iam-wave{position:fixed;inset:0;width:100vw;height:100vh;z-index:85;pointer-events:none}
.iam-reader{position:fixed;inset:0;z-index:80;background:${BG};color:${FG};overflow:auto;overscroll-behavior:contain;font:400 12.5px/1.75 var(--font-mono),ui-monospace,monospace;padding-bottom:96px}
.iam-bar{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:24px;padding:14px clamp(16px,3vw,40px);background:${BG};border-bottom:1px solid color-mix(in oklab,${FG} 10%,transparent)}
.iam-row{display:flex;align-items:center;gap:24px}
.iam-mark{font:400 18px/1 var(--font-display),sans-serif;letter-spacing:.02em}
.iam-mark i{color:${ACCENT};font-style:normal}
.iam-meta{display:flex;gap:14px;margin:0;font-size:10.5px;letter-spacing:.04em;color:color-mix(in oklab,${FG} 50%,transparent);white-space:nowrap;overflow:hidden}
.iam-meta span:first-child{color:${FG}}
.iam-actions{display:flex;gap:6px;margin-left:auto}
.iam-bar{justify-content:space-between}
.iam-actions button,.iam-actions a{height:24px;padding:0 10px;border:1px solid color-mix(in oklab,${FG} 20%,transparent);background:transparent;color:${FG};
  font:500 10px/1 var(--font-mono),ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;display:inline-flex;align-items:center;text-decoration:none;transition:border-color 150ms ease-out}
@media (hover:hover){.iam-actions button:hover,.iam-actions a:hover{border-color:${FG}}}
.iam-actions button:active{transform:scale(.97)}
.iam-agent{display:flex;gap:10px;align-items:center;margin:20px clamp(16px,3vw,40px) 0;padding:0;background:none;border:0;color:${ACCENT};cursor:pointer;
  font:500 11px/1.4 var(--font-mono),ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;text-align:left}
@media (hover:hover){.iam-agent:hover{text-decoration:underline;text-underline-offset:4px}}
.iam-agent:focus-visible,.iam-actions :focus-visible{outline:2px solid ${ACCENT};outline-offset:3px}
.iam-code{list-style:none;margin:0;padding:16px clamp(16px,3vw,40px) 0;max-width:1100px}
.iam-code li{display:grid;grid-template-columns:40px 1fr;gap:16px}
.iam-n{color:color-mix(in oklab,${FG} 26%,transparent);text-align:right;user-select:none}
.iam-code code{white-space:pre-wrap;word-break:break-word;font:inherit}
.iam-h{color:${FG};font-weight:500}
.iam-q{color:color-mix(in oklab,${FG} 70%,transparent)}
.iam-a{color:${ACCENT}}
.iam-li{color:color-mix(in oklab,${FG} 85%,transparent)}
@media (min-width:721px){.iam-row{display:contents}.iam-actions{order:1}}
@media (max-width:720px){
  .iam-bar{display:grid;gap:8px;padding:12px 16px calc(10px)}
  .iam-reader{font-size:12px;line-height:1.7}
  .iam-agent{margin:16px 16px 0}
  .iam-code{padding:12px 16px 0}
  .iam-code li{grid-template-columns:22px 1fr;gap:10px}
  .iam-meta span:nth-child(2){display:none}
}
@media (prefers-reduced-motion: reduce){.iam-toggle,.iam-thumb{transition:none}}
`;
