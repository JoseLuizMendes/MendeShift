"use client";

import dynamic from "next/dynamic";
import type React from "react";
import { useEffect, useState } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { prefersReducedMotion } from "@/lib/motion";
import type { TunnelProject } from "./work-tunnel";

const WorkTunnel = dynamic(() => import("./work-tunnel").then((m) => m.WorkTunnel), { ssr: false });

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
  labels: { list: string; tunnel: string; hint: string; viewCase: string; group: string };
}) {
  const [supported, setSupported] = useState(false);
  const [mode, setMode] = useState<"list" | "tunnel">("list");

  useEffect(() => {
    const canvas = document.createElement("canvas");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- capacidade do navegador só existe no cliente
    setSupported(!prefersReducedMotion() && Boolean(canvas.getContext("webgl")) && projects.length > 0);
  }, [projects.length]);

  useEffect(() => {
    requestAnimationFrame(() => ScrollTrigger.refresh());
  }, [mode]);

  return (
    <>
      <div className="portfolio-frame work-views-bar">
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
        <WorkTunnel projects={projects} locale={locale} hint={labels.hint} viewCase={labels.viewCase} />
      ) : (
        children
      )}
    </>
  );
}
