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
 * - Abertura (desktop): a foto fica presa; o painel claro sobe com o título e as
 *   linhas se juntam (1,1 s, power3.out). Depois o painel cobre a tela e a câmera
 *   entra pelo "i" de MendeShift; quando a letra cobre a tela, a abertura some e a
 *   seção 01, que já estava atrás, aparece na hora. No celular, as linhas só sobem.
 * Ordem de criação = ordem na página: os pinos (abertura, TOTVS, linha do tempo)
 * nascem juntos, de cima para baixo, para o ScrollTrigger medir certo.
 */

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { prefersReducedMotion, whenNear } from "@/lib/motion";

gsap.registerPlugin(ScrollTrigger, SplitText, ScrambleTextPlugin);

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

// Os efeitos valem em toda largura; o que muda no celular são as medidas, lidas na hora.
const ALL = "(min-width: 0px)";
// Pino por transform só onde o Lenis conduz a rolagem (roda do mouse). No toque a rolagem é nativa,
// em outra thread, e o pino por transform treme (doc do ScrollTrigger, pinType): lá vai "fixed".
const pinType = (): "fixed" | "transform" =>
  window.matchMedia("(hover: hover) and (pointer: fine)").matches ? "transform" : "fixed";
// No toque a rolagem nativa tem inércia: um gesto rápido atravessava a cena inteira num instante e o
// efeito "quebrava". Lá as cenas presas seguem a rolagem com atraso suave (scrub em segundos) e a
// abertura fica mais longa. No mouse o Lenis já suaviza; mantém o valor de cada cena.
const isTouch = () => !window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const scrubFor = (mouse: true | number) => (isTouch() ? 1 : mouse);

export function TrajectoryMotion() {
  // Abertura: a palavra marcada (data-tj-behind) fica meio atrás de quem está na foto. O JS acha a borda
  // da silhueta na altura da palavra (canal alfa do recorte), leva o centro da palavra até essa borda e
  // limita o recorte a uma caixa em volta dela; o resto do título passa por cima da pessoa.
  // Vale também com movimento reduzido. Sem JS: o recorte cobre tudo (as letras passam por trás).
  useEffect(() => {
    const photo = document.querySelector<HTMLElement>(".tj-hero-photo");
    const word = photo?.querySelector<HTMLElement>("[data-tj-behind]");
    const cut = photo?.querySelector<HTMLImageElement>(".tj-hero-cut");
    const lead = photo?.querySelector<HTMLElement>(".tj-hero-lead");
    if (!photo || !word || !cut) return;
    let alpha: { data: Uint8ClampedArray; w: number; h: number; src: string } | null = null;
    let alive = true;

    const load = () =>
      new Promise<void>((done) => {
        const src = cut.currentSrc || cut.src;
        if (alpha?.src === src) return done();
        const img = new window.Image();
        img.onload = () => {
          const w = 960;
          const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const ctx = c.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            alpha = { data: ctx.getImageData(0, 0, w, h).data, w, h, src };
          }
          done();
        };
        img.onerror = () => done();
        img.src = src;
      });

    // Bordas esquerda e direita da pessoa na altura y (px da cena), com object-fit: cover e o
    // enquadramento do CSS.
    const edgesAt = (y: number): [number, number] | null => {
      if (!alpha) return null;
      const W = photo.clientWidth;
      const H = photo.clientHeight;
      const k = Math.max(W / alpha.w, H / alpha.h);
      const [px, py] = getComputedStyle(cut).objectPosition.split(" ").map((v) => parseFloat(v) / 100);
      const ox = (W - alpha.w * k) * (px ?? 0.5);
      const oy = (H - alpha.h * k) * (py ?? 0.5);
      const row = Math.round((y - oy) / k);
      if (row < 0 || row >= alpha.h) return null;
      const on = (x: number) => (alpha!.data[(row * alpha!.w + x) * 4 + 3] ?? 0) > 128;
      let l = -1;
      for (let x = 0; x < alpha.w; x++) if (on(x)) { l = x; break; }
      if (l < 0) return null;
      let r = l;
      for (let x = alpha.w - 1; x > l; x--) if (on(x)) { r = x; break; }
      return [ox + l * k, ox + r * k];
    };

    const fit = async () => {
      // O título inteiro anda (não só a palavra), para o espaço entre as palavras ficar igual.
      const head = word.closest<HTMLElement>("[data-tj-heading]") ?? word;
      head.style.translate = "";
      // Tela em pé: sem efeito (o CSS esconde o recorte); o título fica longe do rosto. Checado antes
      // de ler o recorte, para o celular não baixar nem decodificar a imagem à toa.
      if (getComputedStyle(cut).display === "none") return;
      await load();
      if (!alive) return;
      const p = photo.getBoundingClientRect();
      const dy = lead ? Number(gsap.getProperty(lead, "y")) || 0 : 0; // título já subiu na rolagem
      let w = word.getBoundingClientRect();
      // Bordas da pessoa em toda a altura da palavra (a mais à esquerda e a mais à direita).
      const y0 = w.top - dy - p.top;
      const rows = [0.15, 0.35, 0.55, 0.75, 0.95].map((f) => edgesAt(y0 + w.height * f)).filter((e) => e !== null);
      if (rows.length) {
        const left = Math.min(...rows.map((e) => e[0]));
        const right = Math.max(...rows.map((e) => e[1]));
        const wl = w.left - p.left;
        // Palavra à esquerda do centro da pessoa: cerca de 2/3 à vista, o fim dela atrás (pt: "à").
        // Palavra à direita: só o começo dela atrás, uns 12% (en: um pedaço do "T" de "to").
        const dx =
          wl + w.width / 2 < (left + right) / 2 ? left - (wl + w.width * 0.68) : right - w.width * 0.2 - wl;
        // O título só anda até 8% para a direita e quase nada para a esquerda, para não colar na borda.
        const lim = p.width * 0.08;
        head.style.translate = `${Math.round(Math.min(lim, Math.max(-p.width * 0.035, dx)))}px 0`;
        w = word.getBoundingClientRect();
      }
      const pad = w.height * 0.08;
      // O recorte não desce até a linha de baixo (senão a pessoa corta o topo das letras dela).
      const line = word.closest<HTMLElement>(".tj-wipe-line") ?? word;
      const below = line.nextElementSibling?.getBoundingClientRect().top;
      const boxBottom = Math.min(w.bottom + pad, below ?? Infinity);
      // Em cima sobra mais: o acento (à, é) sai da caixa da linha, que é curta (leading 0.8).
      const top = Math.max(0, w.top - dy - p.top - w.height * 0.45);
      const leftIn = Math.max(0, w.left - p.left - pad);
      const rightIn = Math.max(0, p.right - w.right - pad);
      const bottom = Math.max(0, p.bottom - (boxBottom - dy));
      cut.style.clipPath = `inset(${top}px ${rightIn}px ${bottom}px ${leftIn}px)`;
    };
    const run = () => void fit();
    if (cut.complete) run();
    else cut.addEventListener("load", run, { once: true });
    void document.fonts?.ready.then(run);
    ScrollTrigger.addEventListener("refresh", run);
    window.addEventListener("resize", run);
    return () => {
      alive = false;
      ScrollTrigger.removeEventListener("refresh", run);
      window.removeEventListener("resize", run);
      cut.style.removeProperty("clip-path");
      word.closest<HTMLElement>("[data-tj-heading]")?.style.removeProperty("translate");
    };
  }, []);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".tj");
    if (!root) return;
    if (prefersReducedMotion()) {
      root.classList.add("tj-static");
      return;
    }
    root.classList.add("tj-js");
    // A barra de endereço do celular aparece e some na rolagem: sem isso cada vez recalcula e pula.
    ScrollTrigger.config({ ignoreMobileResize: true });
    const splits: SplitText[] = [];
    const mm = gsap.matchMedia();
    const cleanups: (() => void)[] = [
      () => root.classList.remove("tj-js"),
      () => mm.revert(),
      () => splits.forEach((s) => s.revert()),
    ];

    // Montagem em etapas: a abertura entra já; o resto vem em tarefas curtas, uma por seção, para o
    // navegador pintar e responder ao toque entre elas (sem uma tarefa longa travando a primeira tela).
    let alive = true;
    const tick = () => new Promise<void>((r) => setTimeout(r, 0));
    void (async () => {
      // ---- Abertura
      const hero = root.querySelector<HTMLElement>(".tj-hero");
      const photo = hero?.querySelector<HTMLElement>(".tj-hero-photo");
      const panel = hero?.querySelector<HTMLElement>(".tj-hero-panel");
      const band = hero?.querySelector<HTMLElement>(".tj-hero-band");
      const title = hero?.querySelector<HTMLElement>(".tj-hero-title");
      const portal = hero?.querySelector<HTMLElement>(".tj-portal");
      const leadBox = hero?.querySelector<HTMLElement>(".tj-hero-lead");
      const lines = hero ? gsap.utils.toArray<HTMLElement>(".tj-hero-line", hero) : [];
      const firstSection = hero?.nextElementSibling as HTMLElement | null;

      const heading = hero?.querySelector<HTMLElement>("[data-tj-heading]");
      if (heading) {
        const split = SplitText.create(heading, { type: "lines", aria: "none" });
        splits.push(split);
        buildWipe(split.lines, { stagger: 0.08, fill: 0.3, reveal: 0.5 }).delay(0.15).play();
      }
      const lead = hero?.querySelector<HTMLElement>("[data-tj-wipe]");
      if (lead) {
        const split = SplitText.create(lead, { type: "lines", aria: "none" });
        splits.push(split);
        buildWipe(split.lines, { stagger: 0.035, fill: 0.2, reveal: 0.25, rtl: true }).delay(0.45).play();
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

      mm.add(ALL, () => {
        if (hero && photo && panel && band && title && leadBox && firstSection) {
          const H = () => photo.offsetHeight;
          const B = () => band.offsetHeight;
          // Folga abaixo da abertura: no celular a barra do navegador some durante a rolagem e a tela
          // cresce, mas a abertura presa guarda a altura antiga. Sem a folga, a página aparece no rodapé.
          const X = () => Math.round(window.innerHeight * 0.3);
          // O painel ocupa a cena inteira, com o título no pé; o recorte mostra só a faixa do título.
          gsap.set(hero, { position: "relative", zIndex: 10 });
          gsap.set(panel, {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: () => -X(),
            paddingBottom: X,
            zIndex: 20,
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
          });
          // As linhas começam afastadas uma altura de linha cada (no celular a fonte é menor).
          gsap.set(lines, { y: (i) => -(lines.length - i) * (lines[0]?.offsetHeight ?? 78) });
          // A seção 01 fica atrás da abertura presa, já no lugar: quando a letra cobre a tela,
          // a abertura some e o conteúdo aparece na hora (sem tela vazia entre a letra e a seção).
          gsap.set(firstSection, { position: "relative", zIndex: 0, marginTop: () => -H() });

          // Origem do zoom: centro do traço do "i" (offsets não sofrem com transform).
          const line = portal?.parentElement;
          const origin = () =>
            portal && line
              ? `${line.offsetLeft + portal.offsetLeft + portal.offsetWidth / 2}px ${line.offsetTop + portal.offsetTop + portal.offsetHeight * 0.6}px`
              : "50% 50%";
          // Escala mínima para o traço (≈ metade da largura da letra) cobrir a tela a partir do ponto de
          // origem: escala além disso é tela preta redesenhada à toa (no celular chegava a 489x e travava).
          const zoom = () => {
            if (!portal || !line) return 1;
            const r = portal.getBoundingClientRect();
            const cx = r.left + r.width / 2;
            const reach = Math.max(cx, window.innerWidth - cx);
            return (1.8 * reach) / (portal.offsetWidth * 0.25);
          };

          gsap
            .timeline({
              defaults: { ease: "none" },
              scrollTrigger: { trigger: hero, start: "top top", end: () => (isTouch() ? "+=260%" : "+=200%"), pin: true, pinType: pinType(), scrub: scrubFor(true), invalidateOnRefresh: true },
            })
            .to(leadBox, { y: () => -H() * 0.35, opacity: 0, duration: 0.6 }, 0.04)
            .fromTo(
              panel,
              { clipPath: () => `inset(${H()}px 0px ${X()}px 0px)` },
              { clipPath: () => `inset(${H() - B()}px 0px ${X()}px 0px)`, duration: 1.1, ease: "power3.out" },
              0.12,
            )
            .fromTo(band, { y: () => B() * 0.5 }, { y: 0, duration: 1.1, ease: "power3.out" }, 0.12)
            .to(lines, { y: 0, duration: 1.1, ease: "power3.out" }, 0.12)
            .to({}, { duration: 0.3 })
            .to(panel, { clipPath: "inset(0px 0px 0px 0px)", duration: 0.7, ease: "power2.inOut" })
            .fromTo(
              title,
              { scale: 1, transformOrigin: origin },
              { scale: zoom, transformOrigin: origin, duration: 1.5, ease: "power4.in", force3D: false },
              "<0.15",
            )
            // A letra já cobre a tela: a abertura some e a seção 01, que estava atrás, aparece.
            .to(hero, { autoAlpha: 0, duration: 0.2 }, ">-0.12");
        }

        // Preso só se a lista com uma linha aberta cabe na tela (no celular o texto quebra mais).
        const fits = () =>
          results && rows.length
            ? rows.reduce((h, r) => h + r.offsetHeight, 0) - bodies.reduce((h, b) => h + b.offsetHeight, 0) +
                Math.max(...bodies.map((b) => b.scrollHeight)) <= window.innerHeight * 0.92
            : false;
        if (results && rows.length > 1 && bodies.length === rows.length && fits()) {
          // Sem mudar altura nenhuma (mudança de altura empurra o resto e conta como CLS): todas as
          // linhas ficam abertas no layout e o fechar é feito com transform e recorte.
          // o[i] = quanto a linha i está aberta (0 a 1); a soma é sempre 1.
          const open = Math.max(...bodies.map((b) => b.scrollHeight));
          const heads = rows.map((r, i) => r.offsetHeight - bodies[i].offsetHeight);
          const o = rows.map((_, i) => (i === 0 ? 1 : 0));
          const apply = () => {
            let lift = 0;
            rows.forEach((r, i) => {
              r.style.transform = `translate3d(0, ${-lift}px, 0)`;
              bodies[i].style.clipPath = `inset(0px 0px ${(1 - o[i]) * open}px 0px)`;
              lift += (1 - o[i]) * open;
            });
          };
          results.classList.add("is-live");
          gsap.set(bodies, { height: open });
          gsap.set(results, { height: heads.reduce((a, b) => a + b, 0) + open });
          apply();
          const starts: number[] = [0];
          const acc = gsap.timeline({
            defaults: { ease: "power2.inOut", duration: 1 },
            onUpdate: apply,
            scrollTrigger: {
              trigger: results,
              start: "center center",
              end: () => `+=${(rows.length - 1) * window.innerHeight * 0.6}`,
              pin: true,
              pinType: pinType(),
              scrub: scrubFor(0.4),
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
            acc.to(o, { [i - 1]: 0, [i]: 1 }).to({}, { duration: 0.6 });
          }
          rows[0].classList.add("is-on");
          return () => {
            results.classList.remove("is-live");
            rows.forEach((r) => {
              r.classList.remove("is-on");
              r.style.transform = "";
            });
            bodies.forEach((b) => (b.style.clipPath = ""));
            gsap.set([...bodies, results], { clearProps: "height" });
          };
        }
      });

      await tick();
      if (!alive) return;
      // Trilho horizontal (sticky, sem pin): depois dos pinos de cima, na ordem da página.
      mm.add(ALL, () => {
        if (!tl || !track) return;
        const box = track.parentElement;
        if (!box) return;
        const dist = () => {
          const cs = getComputedStyle(box);
          const inner = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
          return Math.max(0, track.scrollWidth - inner);
        };
        // Altura da seção = palco (uma tela) + o quanto o trilho anda. O palco fica preso por sticky.
        const stage = tl.querySelector<HTMLElement>(".tj-tl-stage");
        const size = () => gsap.set(tl, { height: (stage?.clientHeight ?? window.innerHeight) + dist() });
        size();
        ScrollTrigger.addEventListener("refreshInit", size);
        gsap.to(track, {
          x: () => -dist(),
          ease: "none",
          scrollTrigger: { trigger: tl, start: "top top", end: "bottom bottom", scrub: scrubFor(true), invalidateOnRefresh: true },
        });
        return () => {
          ScrollTrigger.removeEventListener("refreshInit", size);
          gsap.set(tl, { clearProps: "height" });
        };
      });

      await tick();
      if (!alive) return;
      // ---- 06 Daqui pra frente: grade viva (molde Longbow). A cena fica presa por sticky. Três estados em
      // sequência: cartão à esquerda, à direita, à esquerda. A cada estado as linhas mudam de lugar; entre
      // eles o cartão fecha para cima. As linhas também respiram sozinhas enquanto a cena está na tela.
      const next = root.querySelector<HTMLElement>(".tj-next");
      const nextStage = next?.querySelector<HTMLElement>(".tj-next-stage");
      mm.add({ desk: "(min-width: 1024px)", mob: "(max-width: 1023px)" }, (ctx) => {
        if (!next || !nextStage) return;
        const desk = Boolean(ctx.conditions?.desk);
        const cells = gsap.utils.toArray<HTMLElement>("[data-tj-cell]", next);
        const scr = gsap.utils.toArray<HTMLElement>("[data-tj-scramble]", next);
        const span = () => window.innerHeight * 3.2;
        const size = () => {
          next.style.setProperty("--w", `${nextStage.clientWidth}px`);
          next.style.setProperty("--h", `${window.innerHeight}px`);
          // Cada cartão tem o tamanho do seu quadrado no estado em que aparece; o título cresce até o
          // título e o texto ocuparem o quadrado inteiro, sem sobra no meio.
          const W = nextStage.clientWidth;
          const H = window.innerHeight;
          cells.forEach((c, i) => {
            const [x1, , x3, y1, y2] = K[i + 1] ?? K[0];
            const left = i % 2 === 0;
            const l = left ? 0 : desk ? x3 : x1;
            const r = left ? (desk ? x1 : x3) : 1;
            c.style.setProperty("--cwpx", `${((r - l) * W).toFixed(1)}px`);
            c.style.setProperty("--chpx", `${((y2 - y1) * H).toFixed(1)}px`);
            const inner = c.firstElementChild as HTMLElement | null;
            const h3 = inner?.querySelector("h3");
            const para = inner?.querySelector("p");
            if (!inner || !h3 || !para) return;
            const cs = getComputedStyle(inner);
            const boxH = inner.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
            const boxW = inner.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
            // Folga para o respiro das linhas (y1 e y2 oscilam) não cortar a última linha do texto.
            const gap = Math.max(24, boxH * 0.08) + 0.03 * H;
            let fs = boxW * 0.14;
            for (let n = 0; n < 6; n++) {
              h3.style.fontSize = `${fs.toFixed(1)}px`;
              const free = boxH - para.offsetHeight - gap;
              const ratio = free / h3.offsetHeight;
              if (Math.abs(ratio - 1) < 0.03) break;
              fs = Math.min(boxW * 0.3, fs * Math.sqrt(ratio));
            }
            // Nenhuma palavra do título pode passar da largura do quadrado.
            while (h3.scrollWidth > boxW + 1 && fs > 16) h3.style.fontSize = `${(fs *= 0.95).toFixed(1)}px`;
          });
          gsap.set(next, { height: nextStage.offsetHeight + span() });
        };

        // Posições das linhas [x1, x2, x3, y1, y2] por estado: 0 é a entrada; 1–3 são os cartões.
        // Cartão da esquerda vai de 0 a x1 (desktop) ou x3 (celular); o da direita, de x3 (ou x1) a 1.
        const K = desk
          ? [[0.25, 0.5, 0.75, 0.24, 0.72], [0.32, 0.5, 0.78, 0.16, 0.64], [0.22, 0.46, 0.68, 0.16, 0.68], [0.31, 0.56, 0.76, 0.16, 0.62]]
          : [[0.25, 0.5, 0.75, 0.62, 0.92], [0.2, 0.5, 0.75, 0.55, 0.9], [0.27, 0.55, 0.8, 0.55, 0.9], [0.22, 0.45, 0.75, 0.55, 0.9]];
        const keys = ["x1", "x2", "x3", "y1", "y2"] as const;
        const st: Record<(typeof keys)[number], number> = { x1: K[0][0], x2: K[0][1], x3: K[0][2], y1: K[0][3], y2: K[0][4] };
        const cs = cells.map(() => ({ o: 0, q: 0 }));
        // Respiro: cada linha oscila devagar, em fase própria. Amplitude menor que a folga dos cartões.
        const amp = { x1: 0.012, x2: 0.018, x3: 0.012, y1: 0.006, y2: 0.014 };
        const phase = { x1: 0, x2: 1.7, x3: 3.1, y1: 4.2, y2: 5.3 };
        let t0 = 0;
        const apply = () => {
          const t = gsap.ticker.time - t0;
          keys.forEach((k, i) =>
            next.style.setProperty(`--${k}`, (st[k] + amp[k] * Math.sin(t * (0.45 + i * 0.07) + phase[k])).toFixed(4)),
          );
          cs.forEach((c, i) => {
            cells[i]?.style.setProperty("--o", c.o.toFixed(4));
            cells[i]?.style.setProperty("--q", c.q.toFixed(4));
          });
        };
        size();
        apply();
        ScrollTrigger.addEventListener("refreshInit", size);

        const texts = scr.map((el) => el.textContent ?? "");
        scr.forEach((el) => (el.textContent = "\u00a0"));
        const scrambleIn = (el: HTMLElement | undefined, text: string) =>
          gsap.to(el ?? {}, {
            scrambleText: { text, chars: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/·", speed: 0.6 },
            duration: 0.5,
            ease: "none",
          });
        const cardSplits = cells.map((c) =>
          gsap.utils.toArray<HTMLElement>("[data-tj-up]", c).map((el) => SplitText.create(el, { type: "lines", mask: "lines", aria: "none" })),
        );
        const cardLines = cardSplits.map((sps) => sps.flatMap((sp) => sp.lines));
        cardLines.forEach((ls) => gsap.set(ls, { yPercent: 110 }));

        const tlx = gsap.timeline({
          defaults: { ease: "power2.inOut" },
          onUpdate: apply,
          scrollTrigger: { trigger: next, start: "top top", end: "bottom bottom", scrub: scrubFor(0.6), invalidateOnRefresh: true },
        });
        for (let m = 0; m < scr.length; m++) tlx.add(scrambleIn(scr[m], texts[m] ?? ""), 0.1 + m * 0.2);
        cells.forEach((_, i) => {
          const k = K[i + 1] ?? K[0];
          const at = i === 0 ? 0.2 : tlx.duration();
          tlx
            .to(st, { x1: k[0], x2: k[1], x3: k[2], y1: k[3], y2: k[4], duration: 0.9 }, at)
            .to(cs[i], { o: 1, duration: 0.8, ease: "power3.inOut" }, at + 0.1)
            .to(cardLines[i], { yPercent: 0, stagger: 0.06, duration: 0.6, ease: "power3.out" }, at + 0.5)
            .to({}, { duration: 0.8 });
          if (i < cells.length - 1) {
            const c = tlx.duration();
            tlx
              .to(cardLines[i], { yPercent: -110, stagger: 0.03, duration: 0.4, ease: "power2.in" }, c)
              .to(cs[i], { q: 1, duration: 0.6, ease: "power3.inOut" }, c + 0.15);
          }
        });

        // O respiro só roda com a cena na tela.
        const live = () => apply();
        const watch = ScrollTrigger.create({
          trigger: next,
          start: "top bottom",
          end: "bottom top",
          onToggle: (self) => {
            if (self.isActive) {
              if (!t0) t0 = gsap.ticker.time;
              gsap.ticker.add(live);
            } else gsap.ticker.remove(live);
          },
        });

        return () => {
          gsap.ticker.remove(live);
          watch.kill();
          tlx.scrollTrigger?.kill();
          tlx.kill();
          ScrollTrigger.removeEventListener("refreshInit", size);
          cardSplits.flat().forEach((sp) => sp.revert());
          scr.forEach((el, i) => (el.textContent = texts[i] ?? ""));
          ["--w", "--h", ...keys.map((k) => `--${k}`)].forEach((p) => next.style.removeProperty(p));
          cells.forEach((c) => {
            ["--o", "--q", "--cwpx", "--chpx"].forEach((p) => c.style.removeProperty(p));
            c.querySelector("h3")?.style.removeProperty("font-size");
          });
          gsap.set(next, { clearProps: "height" });
        };
      });

      await tick();
      if (!alive) return;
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

      await tick();
      if (!alive) return;
      // ---- Ferramentas: a linha no centro da tela acende; o painel troca área e projetos com scramble
      const toolRows = gsap.utils.toArray<HTMLElement>("[data-tj-row]", root);
      const ix = (k: string) => root.querySelector<HTMLElement>(`[data-tj-ix="${k}"]`);
      const usedBox = root.querySelector<HTMLElement>("[data-tj-ix-usedbox]");
      const swap = (el: HTMLElement | null, text: string) => {
        if (!el || el.textContent === text) return;
        gsap.to(el, {
          scrambleText: { text, chars: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/·", speed: 0.8 },
          duration: 0.4,
          ease: "none",
          overwrite: true,
        });
      };
      toolRows.forEach((row) => {
        const st = ScrollTrigger.create({
          trigger: row,
          start: "top 55%",
          end: "bottom 55%",
          onToggle: (self) => {
            row.classList.toggle("is-on", self.isActive);
            if (!self.isActive) return;
            const used = row.dataset.used ?? "";
            if (ix("n")) ix("n")!.textContent = row.dataset.n ?? "";
            swap(ix("group"), row.dataset.group ?? "");
            if (usedBox) usedBox.hidden = !used;
            if (used) swap(ix("used"), used);
          },
        });
        cleanups.push(() => {
          st.kill();
          row.classList.remove("is-on");
        });
      });

      await tick();
      if (!alive) return;
      // ---- Projetos: o card sobe ao entrar e a imagem corre dentro da pasta com a rolagem
      gsap.utils.toArray<HTMLElement>("[data-tj-card]", root).forEach((card) => {
        gsap.from(card, {
          y: 90,
          opacity: 0,
          duration: 1.1,
          ease: "power3.out",
          scrollTrigger: { trigger: card, start: "top 92%", once: true },
        });
        const img = card.querySelector<HTMLElement>("[data-tj-parallax]");
        if (img) {
          gsap.fromTo(
            img,
            { yPercent: -7, scale: 1.16 },
            { yPercent: 7, scale: 1.16, ease: "none", scrollTrigger: { trigger: card, start: "top bottom", end: "bottom top", scrub: true } },
          );
        }
      });

      await tick();
      if (!alive) return;
      // ---- Entradas por seção (títulos e blocos), criadas quando a seção chega perto
      const sections = Array.from(root.querySelectorAll<HTMLElement>(":scope > section"));
      for (const section of sections) {
        cleanups.push(
          whenNear(section, () => {
            const local: SplitText[] = [];
            const ctx = gsap.context(() => {
              section.querySelectorAll<HTMLElement>("[data-tj-lines]").forEach((el) => {
                const split = SplitText.create(el, { type: "lines", aria: "none" });
                local.push(split);
                const wipe = buildWipe(split.lines, { stagger: 0.08, fill: 0.3, reveal: 0.5 });
                ScrollTrigger.create({ trigger: el, start: "top 85%", once: true, onEnter: () => wipe.play() });
              });

              // PRODEST: o número conta até o resultado; a nota passa de F até a nota final.
              section.querySelectorAll<HTMLElement>("[data-tj-count]").forEach((el) => {
                const end = Number(el.dataset.tjCount);
                const state = { v: 0 };
                el.textContent = "0";
                gsap.to(state, {
                  v: end,
                  duration: 1.4,
                  ease: "power2.out",
                  onUpdate: () => {
                    el.textContent = String(Math.round(state.v));
                  },
                  scrollTrigger: { trigger: el, start: "top 85%", once: true },
                });
              });
              section.querySelectorAll<HTMLElement>("[data-tj-grade]").forEach((el) => {
                const final = el.dataset.tjGrade ?? "A";
                const steps = ["F", "E", "D", "C", "B", "A"];
                const seq = steps.slice(0, steps.indexOf(final) + 1);
                const state = { i: 0 };
                el.textContent = seq[0];
                gsap.to(state, {
                  i: seq.length - 1,
                  duration: 1.2,
                  ease: "power1.inOut",
                  onUpdate: () => {
                    el.textContent = seq[Math.round(state.i)];
                  },
                  scrollTrigger: { trigger: el, start: "top 85%", once: true },
                });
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
      // Os gatilhos abaixo da abertura nasceram depois da primeira pintura: recalcula as posições uma vez.
      ScrollTrigger.refresh();
    })();

    return () => {
      alive = false;
      cleanups.reverse().forEach((c) => c());
    };
  }, []);

  return null;
}
