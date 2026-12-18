"use client";

import dynamic from "next/dynamic";
import type React from "react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { localeHref } from "@/lib/navigation";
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
 * Os cases aparecem pelo túnel (decisão do Zeca, 2026-12-18). A lista
 * (children) fica só de reserva para quem não tem WebGL ou pediu menos
 * movimento. Enquanto o teste não roda, o espaço do túnel já está reservado
 * e os links vão no HTML do servidor (leitor de tela, busca, sem JS).
 */
export function WorkViews({
  children,
  projects,
  locale,
  hint,
  heading,
}: {
  children: React.ReactNode;
  projects: TunnelProject[];
  locale: string;
  hint: string;
  /** Título da seção para leitor de tela; na reserva, a lista traz o dela. */
  heading: { as: "h1" | "h2"; text: string };
}) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const fail = useCallback(() => setSupported(false), []);

  // Criar um contexto WebGL custa ~40 ms: testa depois do load.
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
  }, [supported]);

  if (supported === false) return children;
  const Heading = heading.as;
  return (
    <>
      <Heading className="sr-only">{heading.text}</Heading>
      {supported ? (
        <WorkTunnel projects={projects} locale={locale} hint={hint} onFail={fail} />
      ) : (
        <div className="work-tunnel">
          <div className="work-tunnel-sticky">
            <ul className="sr-only">
              {projects.map((p) => (
                <li key={p.slug}>
                  <Link href={localeHref(`/projetos/${p.slug}`, locale)}>{p.title} — {p.category}</Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
