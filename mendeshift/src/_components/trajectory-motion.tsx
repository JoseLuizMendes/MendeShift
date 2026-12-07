"use client";

/**
 * Movimento da página /experience (trajetória). Só anima o que o servidor já
 * renderizou: sem JS, ou com movimento reduzido, a página fica no estado final
 * (todas as linhas abertas, trilho vertical, título sem zoom).
 *
 * Molde: Production Portugal (/about-us), técnica medida em
 * Life_Mode › MendeShift/11-Ref-Production-Portugal.md.
 * - Text wipe: um bloco da cor do texto varre cada linha e, ao recolher pelo outro
 *   lado, deixa o texto à mostra (abertura: stagger 0.035, 0,2 s + 0,25 s; títulos:
 *   stagger 0.08, 0,3 s + 0,5 s).
 * - Abertura: título branco sobre a foto; as linhas chegam se juntando (1,1 s,
 *   power3.out). Desktop: a abertura fica presa, a câmera entra pelo vão do "O" e
 *   a foto some, revelando a seção 01 que já está atrás (sem tela vazia).
 * Ordem de criação = ordem na página: os pinos (abertura, TOTVS, linha do tempo)
 * nascem juntos, de cima para baixo, para o ScrollTrigger medir certo.
 */

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { prefersReducedMotion, whenNear } from "@/lib/motion";

gsap.registerPlugin(ScrollTrigger, SplitText);

type Wipe = { stagger: number; fill: number; reveal: number; rtl?: boolean };

/** Monta o text wipe sobre as linhas já divididas e devolve a timeline pausada. */
function buildWipe(lines: Element[], o: Wipe) {
  const texts: HTMLElement[] = [];
  const bars: HTMLElement[] = [];
  for (const line of lines) {
    const text = document.createElement("span");
    text.className = "tj-wipe-text";
    text.append(...Array.from(line.childNodes));
    const bar = document.createElement("span");
    bar.className = "tj-wipe-bar";
    bar.setAttribute("aria-hidden", "true");
    line.classList.add("tj-wipe-line");
    line.append(text, bar);
    texts.push(text);
    bars.push(bar);
  }
  const fillFrom = o.rtl ? "right center" : "left center";
  const revealFrom = o.rtl ? "left center" : "right center";
  gsap.set(texts, { opacity: 0 });
  return gsap
    .timeline({ paused: true })
    .set(bars, { transformOrigin: fillFrom })
    .to(bars, { scaleX: 1, duration: o.fill, ease: "power3.inOut", stagger: o.stagger })
    .to(texts, { opacity: 1, duration: 0, stagger: o.stagger }, o.fill)
    .set(bars, { transformOrigin: revealFrom }, o.fill)
    .to(bars, { scaleX: 0, duration: o.reveal, ease: "power3.inOut", stagger: o.stagger }, o.fill);
}

const DESKTOP = "(min-width: 1024px)";

export function TrajectoryMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".tj");
    if (!root) return;
    if (prefersReducedMotion()) {
      root.classList.add("tj-static");
      return;
    }
    root.classList.add("tj-js");
    const splits: SplitText[] = [];
    const mm = gsap.matchMedia();
    const cleanups: (() => void)[] = [
      () => root.classList.remove("tj-js"),
      () => mm.revert(),
      () => splits.forEach((s) => s.revert()),
    ];

    // ---- Abertura
    const hero = root.querySelector<HTMLElement>(".tj-hero");
    const photo = hero?.querySelector<HTMLElement>(".tj-hero-photo");
    const media = hero?.querySelector<HTMLElement>(".tj-hero-media");
    const title = hero?.querySelector<HTMLElement>(".tj-hero-title");
    const portal = hero?.querySelector<HTMLElement>(".tj-portal");
    const leadBox = hero?.querySelector<HTMLElement>(".tj-hero-lead");
    const lines = hero ? gsap.utils.toArray<HTMLElement>(".tj-hero-line", hero) : [];
    const firstSection = hero?.nextElementSibling as HTMLElement | null;

    const lead = hero?.querySelector<HTMLElement>("[data-tj-wipe]");
    if (lead) {
      const split = SplitText.create(lead, { type: "lines", aria: "auto" });
      splits.push(split);
      buildWipe(split.lines, { stagger: 0.035, fill: 0.2, reveal: 0.25, rtl: true }).delay(0.3).play();
    }
    // Título: as linhas chegam afastadas e se juntam (Production Portugal, 1,1 s, power3.out).
    if (lines.length) {
      gsap.from(lines, { y: (i) => -(lines.length - i) * 60, duration: 1.1, ease: "power3.out", delay: 0.15 });
    }

    // ---- TOTVS: linhas que abrem uma de cada vez
    const results = root.querySelector<HTMLElement>("[data-tj-results]");
    const rows = results ? gsap.utils.toArray<HTMLElement>("[data-tj-result]", results) : [];
    const bodies = rows.flatMap((r) => {
      const b = r.querySelector<HTMLElement>("[data-tj-body]");
      return b ? [b] : [];
    });

    // ---- Linha do tempo
    const tl = root.querySelector<HTMLElement>(".tj-tl");
    const track = tl?.querySelector<HTMLElement>(".tj-tl-track");

    mm.add(DESKTOP, () => {
      if (hero && photo && media && title && leadBox && firstSection) {
        const H = () => photo.offsetHeight;
        // A seção 01 sobe para trás da abertura presa: quando a câmera atravessa o "O" e a foto some,
        // o conteúdo já está ali (sem tela vazia entre a letra e a seção).
        gsap.set(hero, { position: "relative", zIndex: 10 });
        gsap.set(firstSection, { position: "relative", zIndex: 0, marginTop: () => -H() });

        // Origem do zoom: centro do vão do "O" (offsets não sofrem com transform).
        const line = portal?.parentElement;
        const origin = () =>
          portal && line
            ? `${line.offsetLeft + portal.offsetLeft + portal.offsetWidth / 2}px ${line.offsetTop + portal.offsetTop + portal.offsetHeight * 0.55}px`
            : "50% 50%";
        // Escala para o vão (≈ 40% da largura da letra) passar das bordas da tela.
        const zoom = () =>
          portal ? (2.4 * Math.max(window.innerWidth, window.innerHeight)) / (portal.offsetWidth * 0.4) : 1;

        gsap
          .timeline({
            defaults: { ease: "none" },
            scrollTrigger: { trigger: hero, start: "top top", end: "+=130%", pin: true, scrub: true, invalidateOnRefresh: true },
          })
          .to(leadBox, { y: -40, opacity: 0, duration: 0.25 }, 0)
          .fromTo(
            title,
            { scale: 1, transformOrigin: origin },
            { scale: zoom, transformOrigin: origin, duration: 1, ease: "power3.in", force3D: false },
            0.05,
          )
          .to(media, { opacity: 0, duration: 0.5 }, 0.4);
      }

      if (results && rows.length > 1 && bodies.length === rows.length && window.innerHeight >= 680) {
        // Todas as linhas abrem com a mesma altura: o bloco preso não muda de tamanho.
        const open = () => Math.max(...bodies.map((b) => b.scrollHeight));
        results.classList.add("is-live");
        gsap.set(bodies, { height: (i) => (i === 0 ? open() : 0) });
        const starts: number[] = [0];
        const acc = gsap.timeline({
          defaults: { ease: "power2.inOut", duration: 1 },
          scrollTrigger: {
            trigger: results,
            start: "center center",
            end: () => `+=${(rows.length - 1) * window.innerHeight * 0.6}`,
            pin: true,
            scrub: 0.4,
            invalidateOnRefresh: true,
            onUpdate: () => {
              const t = acc.time();
              let k = 0;
              starts.forEach((s, i) => {
                if (t >= s) k = i;
              });
              rows.forEach((r, i) => r.classList.toggle("is-on", i === k));
            },
          },
        });
        acc.to({}, { duration: 0.4 });
        for (let i = 1; i < rows.length; i++) {
          starts.push(acc.duration() + 0.5);
          acc.to(bodies[i - 1], { height: 0 }).to(bodies[i], { height: open }, "<").to({}, { duration: 0.6 });
        }
        rows[0].classList.add("is-on");
        return () => {
          results.classList.remove("is-live");
          rows.forEach((r) => r.classList.remove("is-on"));
        };
      }
    });

    // Trilho horizontal: depois dos pinos de cima, na ordem da página.
    mm.add(DESKTOP, () => {
      if (!tl || !track) return;
      const box = track.parentElement;
      if (!box) return;
      const dist = () => {
        const cs = getComputedStyle(box);
        const inner = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        return Math.max(0, track.scrollWidth - inner);
      };
      gsap.to(track, {
        x: () => -dist(),
        ease: "none",
        scrollTrigger: { trigger: tl, start: "top top", end: () => `+=${dist()}`, pin: true, scrub: true, invalidateOnRefresh: true },
      });
    });

    // ---- PRODEST: o índice preso acende o sistema em leitura
    const links = gsap.utils.toArray<HTMLElement>("[data-tj-sys-link]", root);
    gsap.utils.toArray<HTMLElement>("[data-tj-sys]", root).forEach((sys, i) => {
      const st = ScrollTrigger.create({
        trigger: sys,
        start: "top center",
        end: "bottom center",
        onToggle: (self) => links[i]?.classList.toggle("is-on", self.isActive),
      });
      cleanups.push(() => st.kill());
    });

    // ---- Ferramentas: o nome da área desliza com a rolagem; as tecnologias entram em sequência
    gsap.utils.toArray<HTMLElement>("[data-tj-stack]", root).forEach((row) => {
      const label = row.querySelector<HTMLElement>("[data-tj-drift]");
      const dir = Number(label?.dataset.tjDrift ?? 1);
      if (label) {
        gsap.fromTo(
          label,
          { xPercent: -8 * dir },
          { xPercent: 8 * dir, ease: "none", scrollTrigger: { trigger: row, start: "top bottom", end: "bottom top", scrub: true } },
        );
      }
      const chips = row.querySelectorAll<HTMLElement>("[data-tj-chip]");
      gsap.from(chips, {
        y: 18,
        opacity: 0,
        duration: 0.6,
        ease: "power3.out",
        stagger: 0.05,
        scrollTrigger: { trigger: row, start: "top 85%", once: true },
      });
    });

    // ---- Entradas por seção (títulos e blocos), criadas quando a seção chega perto
    const sections = Array.from(root.querySelectorAll<HTMLElement>(":scope > section"));
    for (const section of sections) {
      cleanups.push(
        whenNear(section, () => {
          const local: SplitText[] = [];
          const ctx = gsap.context(() => {
            section.querySelectorAll<HTMLElement>("[data-tj-lines]").forEach((el) => {
              const split = SplitText.create(el, { type: "lines", aria: "auto" });
              local.push(split);
              const wipe = buildWipe(split.lines, { stagger: 0.08, fill: 0.3, reveal: 0.5 });
              ScrollTrigger.create({ trigger: el, start: "top 85%", once: true, onEnter: () => wipe.play() });
            });

            const rise = section.querySelectorAll<HTMLElement>("[data-tj-rise]");
            if (rise.length) {
              gsap.set(rise, { opacity: 0, y: 24 });
              ScrollTrigger.batch(rise, {
                start: "top 92%",
                once: true,
                onEnter: (els) =>
                  gsap.to(els, { opacity: 1, y: 0, duration: 0.8, ease: "power3.out", stagger: 0.07 }),
              });
            }
          }, section);
          return () => {
            ctx.revert();
            local.forEach((s) => s.revert());
          };
        }),
      );
    }

    return () => cleanups.reverse().forEach((c) => c());
  }, []);

  return null;
}
