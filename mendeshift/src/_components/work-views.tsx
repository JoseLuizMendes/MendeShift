"use client";

import dynamic from "next/dynamic";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { prefersReducedMotion, afterLoadIdle } from "@/lib/motion";
import type { TunnelProject } from "./work-tunnel";

// O placeholder reserva o mesmo espaço escuro do túnel: nada pula de lugar
// enquanto o chunk resolve, e o túnel nasce do escuro por cima dele.
const WorkTunnel = dynamic(() => import("./work-tunnel").then((m) => m.WorkTunnel), {
  ssr: false,
  loading: () => (
    <div className="work-tunnel" aria-hidden="true">
      <div className="work-tunnel-sticky" />
    </div>
  ),
});

/**
 * Duas formas de ver os cases: a lista atual (padrão, intocada) e o túnel.
 * O controle só aparece com WebGL e sem prefers-reduced-motion; a linha do
 * controle tem altura fixa desde o servidor para não haver salto de layout.
 */
export function WorkViews({
  children,
  projects,
  locale,
  labels,
}: {
  children: React.ReactNode;
  projects: TunnelProject[];
  locale: string;
  labels: { list: string; tunnel: string; hint: string; group: string };
}) {
  const [supported, setSupported] = useState(false);
  const [mode, setMode] = useState<"list" | "tunnel">("list");
  const barRef = useRef<HTMLDivElement>(null);
  const preloaded = useRef(false);

  // Pré-carrega o chunk do túnel e o atlas das capas antes do clique: quando a
  // seção chega perto da tela, ou no primeiro hover/foco no controle. Assim o
  // túnel abre pronto, sem aparecer vazio e "pipocar" depois.
  const preload = () => {
    if (preloaded.current || !supported) return;
    preloaded.current = true;
    void import("./work-tunnel").then((m) => m.preloadTunnel(projects)).catch(() => {
      preloaded.current = false;
    });
  };

  useEffect(() => {
    const bar = barRef.current;
    if (!bar || !supported) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
      idle(() => preload());
    }, { rootMargin: "600px 0px" });
    io.observe(bar);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- preload é estável na prática (ref)
  }, [supported]);

  // Criar um contexto WebGL custa ~40 ms; o controle fica abaixo do hero, então testa depois do load.
  useEffect(
    () =>
      afterLoadIdle(() => {
        const canvas = document.createElement("canvas");
        setSupported(!prefersReducedMotion() && Boolean(canvas.getContext("webgl")) && projects.length > 0);
      }),
    [projects.length],
  );

  useEffect(() => {
    requestAnimationFrame(() => ScrollTrigger.refresh());
  }, [mode]);

  return (
    <>
      <div ref={barRef} className="portfolio-frame work-views-bar" onPointerEnter={preload} onFocus={preload}>
        <div role="group" aria-label={labels.group} className="work-views-toggle portfolio-mono" data-ready={supported ? "" : undefined}>
          <button type="button" aria-pressed={mode === "list"} onClick={() => setMode("list")} disabled={!supported}>
            {labels.list}
          </button>
          <button type="button" aria-pressed={mode === "tunnel"} onClick={() => setMode("tunnel")} disabled={!supported}>
            {labels.tunnel}
          </button>
        </div>
      </div>
      {mode === "tunnel" && supported ? (
        <WorkTunnel projects={projects} locale={locale} hint={labels.hint} />
      ) : (
        children
      )}
    </>
  );
}
