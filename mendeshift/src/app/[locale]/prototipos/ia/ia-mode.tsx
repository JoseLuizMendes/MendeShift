"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ProtoPicker } from "../proto-picker";

/**
 * PROTÓTIPO — Visão de IA (plano 09-Plano-IA, Frente 1). Não é código de produção.
 *
 * Por cima da home real: controle "Pessoa · IA" fixo embaixo. Em "IA", uma
 * transição cobre a página e abre o leitor com o Markdown real do site
 * (/llms.txt, gerado das mesmas fontes das páginas). Três variantes da
 * transição, no eixo "quanto a troca aparece":
 *  1. Onda de pontos — retícula que nasce do controle e cobre a tela (molde HydraDB)
 *  2. Varredura — a retícula desce linha a linha, como um terminal lendo a página
 *  3. Corte seco — troca quase instantânea, sem retícula
 * Sem clarão (DNA): os pontos cobrem a página com o fundo, nunca acendem.
 */

const NAMES = ["Onda de pontos", "Varredura", "Corte seco"];
const CELL = 12;
const BG = "#0b0c0f";
const FG = "#e9e9ea";
const ACCENT = "#ff4d4f";

type Order = (x: number, y: number, w: number, h: number, ox: number, oy: number) => number;
const ORDERS: (Order | null)[] = [
  // distância ao controle, com ruído: arco que sai do botão
  (x, y, w, h, ox, oy) => Math.hypot(x - ox, y - oy) / Math.hypot(w, h) + Math.random() * 0.12,
  // de cima para baixo, linha a linha
  (_x, y, _w, h) => y / h + Math.random() * 0.04,
  null,
];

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
    requestAnimationFrame(frame);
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

export function IaModeProto() {
  const [variant, setVariant] = useState(0);
  const [view, setView] = useState<"pessoa" | "ia">("pessoa");
  const [md, setMd] = useState("");
  const [copied, setCopied] = useState<"" | "md" | "agente">("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const toggle = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  useEffect(() => {
    fetch("/llms.txt").then((r) => r.text()).then(setMd).catch(() => {});
  }, []);

  const onChange = useCallback((i: number) => {
    setVariant(i);
    setView("pessoa");
  }, []);

  useEffect(() => {
    document.documentElement.style.overflow = view === "ia" ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [view]);

  const go = async (next: "pessoa" | "ia") => {
    if (busy.current || next === view) return;
    const order = ORDERS[variant];
    const c = canvas.current;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!order || !c || reduce) {
      setView(next);
      return;
    }
    busy.current = true;
    const r = toggle.current!.getBoundingClientRect();
    const origin: [number, number] = [r.left + r.width / 2, r.top + r.height / 2];
    await runWave(c, order, origin, 1, 520);
    setView(next);
    await new Promise((res) => requestAnimationFrame(() => res(null)));
    await runWave(c, order, origin, -1, 460);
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

  return (
    <>
      <style>{CSS}</style>
      <ProtoPicker names={NAMES} onChange={onChange} position="top" />

      {view === "ia" && (
        <div className="iam-reader" data-variant={variant}>
          <header className="iam-bar">
            <span className="iam-mark">MENDESHIFT<i>.</i></span>
            <span>GET /</span>
            <span className="iam-dim">Accept: text/markdown</span>
            <span className="iam-spacer" />
            <span className="iam-dim">{kb} KB · ~{(tokens(md) / 1000).toFixed(1)}k tokens</span>
            <button type="button" onClick={() => copy("md")}>{copied === "md" ? "Copiado" : "Copiar"}</button>
            <a href="/llms.txt" target="_blank" rel="noreferrer">Raw ↗</a>
          </header>
          <ol className="iam-code">
            {lines.map((l, i) => (
              <li key={i}><span className="iam-n">{i + 1}</span><code>{l ? highlight(l) : " "}</code></li>
            ))}
          </ol>
          <button type="button" className="iam-agent" onClick={() => copy("agente")}>
            {copied === "agente" ? "Contexto copiado" : "Copiar contexto para o seu agente"}
          </button>
        </div>
      )}

      <canvas ref={canvas} className="iam-wave" aria-hidden="true" />

      <div ref={toggle} role="group" aria-label="Ver como" className="iam-toggle">
        <button type="button" aria-pressed={view === "pessoa"} onClick={() => go("pessoa")}>Pessoa</button>
        <button type="button" aria-pressed={view === "ia"} onClick={() => go("ia")}>IA</button>
      </div>
    </>
  );
}

const CSS = `
.iam-toggle{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:90;display:flex;padding:3px;gap:2px;
  background:${BG};border:1px solid color-mix(in oklab,${FG} 18%,transparent);font:500 11px/1 var(--font-mono),ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase}
.iam-toggle button{height:26px;padding:0 14px;color:color-mix(in oklab,${FG} 60%,transparent);background:transparent;border:0;cursor:pointer;transition:color 150ms ease-out,background-color 150ms ease-out}
.iam-toggle button[aria-pressed=true]{background:${FG};color:${BG}}
.iam-toggle button:focus-visible{outline:2px solid ${ACCENT};outline-offset:2px}
.iam-wave{position:fixed;inset:0;width:100vw;height:100vh;z-index:85;pointer-events:none}
.iam-reader{position:fixed;inset:0;z-index:80;background:${BG};color:${FG};overflow:auto;font:400 12.5px/1.75 var(--font-mono),ui-monospace,monospace;padding-bottom:96px}
.iam-bar{position:sticky;top:0;display:flex;align-items:center;gap:14px;padding:14px clamp(16px,3vw,40px);background:${BG};
  border-bottom:1px solid color-mix(in oklab,${FG} 12%,transparent);font-size:11px;letter-spacing:.06em;text-transform:none}
.iam-bar button,.iam-bar a{height:24px;padding:0 10px;border:1px solid color-mix(in oklab,${FG} 22%,transparent);background:transparent;color:${FG};font:inherit;cursor:pointer;display:inline-flex;align-items:center;text-decoration:none}
.iam-bar button:active{transform:scale(.97)}
.iam-mark{font:400 18px/1 var(--font-display),sans-serif;letter-spacing:.02em}
.iam-mark i{color:${ACCENT};font-style:normal}
.iam-dim{color:color-mix(in oklab,${FG} 50%,transparent)}
.iam-spacer{flex:1}
.iam-code{list-style:none;margin:0;padding:20px clamp(16px,3vw,40px);max-width:1100px}
.iam-code li{display:grid;grid-template-columns:48px 1fr;gap:16px}
.iam-n{color:color-mix(in oklab,${FG} 28%,transparent);text-align:right;user-select:none}
.iam-code code{white-space:pre-wrap;word-break:break-word;font:inherit}
.iam-h{color:${FG};font-weight:600}
.iam-q{color:color-mix(in oklab,${FG} 70%,transparent)}
.iam-a{color:${ACCENT}}
.iam-li{color:color-mix(in oklab,${FG} 85%,transparent)}
.iam-agent{position:fixed;right:clamp(16px,3vw,40px);bottom:20px;z-index:81;height:32px;padding:0 14px;background:${ACCENT};color:${BG};border:0;
  font:600 11px/1 var(--font-mono),ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
.iam-agent:active{transform:scale(.97)}
.iam-reader[data-variant="2"]{animation:iam-in 180ms ease-out}
@keyframes iam-in{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion: reduce){.iam-reader{animation:none!important}}
@media (max-width:640px){.iam-bar .iam-dim:nth-of-type(2){display:none}.iam-code li{grid-template-columns:32px 1fr;gap:10px}.iam-agent{left:16px;right:16px;bottom:60px}}
`;
