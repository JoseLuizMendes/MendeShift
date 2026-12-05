"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./picker.css";

/**
 * Seletor de variantes do protótipo (contrato do PICKER.md da skill `prototype`):
 * teclas 1–N e ←/→ trocam, R repete, a escolha fica em ?v=N.
 * Some junto com a rota /prototipos quando a variante for escolhida.
 */
export function ProtoPicker({
  names,
  onChange,
  position,
}: {
  names: string[];
  onChange: (index: number, replayKey: number) => void;
  position?: "top";
}) {
  const [current, setCurrent] = useState(0);
  const [replay, setReplay] = useState(0);
  const nav = useRef<HTMLElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const highlight = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = items.current[current];
    if (!el || !highlight.current) return;
    highlight.current.style.width = `${el.offsetWidth}px`;
    highlight.current.style.transform = `translateX(${el.offsetLeft}px)`;
  }, [current]);

  useEffect(() => {
    const requested = parseInt(new URLSearchParams(location.search).get("v") ?? "", 10);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a escolha vem da URL, só existe no cliente
    if (requested >= 1 && requested <= names.length) setCurrent(requested - 1);
    requestAnimationFrame(() => requestAnimationFrame(() => nav.current?.setAttribute("data-ready", "")));
  }, [names.length]);

  useEffect(() => {
    onChange(current, replay);
    const url = new URL(location.href);
    url.searchParams.set("v", String(current + 1));
    history.replaceState(null, "", url);
  }, [current, replay, onChange]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= names.length) setCurrent(num - 1);
      else if (e.key === "r" || e.key === "R") setReplay((n) => n + 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [names.length]);

  return (
    <nav ref={nav} className="proto-picker" aria-label="Prototype variants" data-position={position}>
      <span ref={highlight} className="proto-picker-highlight" aria-hidden="true" />
      {names.map((name, i) => (
        <button
          key={name}
          ref={(el) => {
            items.current[i] = el;
          }}
          type="button"
          className="proto-picker-item"
          data-active={i === current ? "" : undefined}
          aria-current={i === current ? "true" : undefined}
          onClick={() => setCurrent(i)}
        >
          {name}
        </button>
      ))}
      <span className="proto-picker-divider" aria-hidden="true" />
      <button type="button" className="proto-picker-item proto-picker-replay" aria-label="Replay animation (R)" onClick={() => setReplay((n) => n + 1)}>
        ↻
      </button>
    </nav>
  );
}
