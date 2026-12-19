"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { localeHref } from "@/lib/navigation";

gsap.registerPlugin(ScrollTrigger);

/**
 * Hyperspace tunnel — segunda forma de ver os cases
 * (skill Life_Mode `skills/proprias/hyperspace-tunnel`).
 *
 * Túnel polar num único fragment shader; as paredes são as capas dos
 * projetos. O scroll pela área do túnel avança a câmera (sticky, sem pin).
 * Hover: os painéis do case ficam em cor, os outros apagam um pouco, e uma
 * etiqueta mostra o nome. Clique: "buraco negro": o centro escurece e
 * engole a tela, girando, e então abre o case. Na abertura, o túnel nasce
 * do escuro (mesmo disco, ao contrário). Sem blur, sem clarão (00-DNA).
 *
 * O índice do projeto de cada célula usa só aritmética (sem hash por seno),
 * para o JS saber exatamente qual projeto está sob o ponteiro.
 */

export type TunnelProject = {
  slug: string;
  title: string;
  category: string;
  previewImage: string;
};

const SEG = 10;
const RPU = 1.5;
const RINGS = 10;
const COLS = 3;

const VERT = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";
const FRAG = `
precision highp float;
uniform vec2 uRes, uGrid; uniform float uTravel, uSeg, uRpu, uCount, uHover, uHole, uIntro;
uniform sampler2D uAtlas; uniform vec3 uBg;
void main(){
  vec2 c = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float r = max(length(c), 1e-4);
  // buraco negro: giro que aumenta perto do centro
  float a = atan(c.y, c.x) / 6.2831853 + 0.5 + uHole * uHole * 0.22 / (r + 0.12);
  float z = (0.42 / r + uTravel) * uRpu;
  float ring = floor(z), fz = fract(z);
  float aa = a * uSeg + fract(ring * 0.618034) * uSeg;
  float seg = mod(floor(aa), uSeg), fa = fract(aa);
  float occ = step(2.0, mod(ring * 5.0 + seg * 11.0, 9.0));
  float inside = step(0.03, fa) * step(fa, 0.97) * step(0.04, fz) * step(fz, 0.96);
  float i = mod(ring * 7.0 + seg * 3.0, uCount);
  vec2 cell = vec2(mod(i, uGrid.x), floor(i / uGrid.x));
  vec3 col = texture2D(uAtlas, vec2((cell.x + fa) / uGrid.x, 1.0 - (cell.y + 1.0 - fz) / uGrid.y)).rgb;
  vec3 gray = vec3(dot(col, vec3(0.2126, 0.7152, 0.0722)));
  float hovering = step(0.0, uHover);
  float isHover = hovering * (1.0 - step(0.5, abs(i - uHover)));
  vec3 tile = mix(gray * (1.0 - 0.45 * hovering), col, isHover);
  float depth = smoothstep(0.02, 0.42, r);
  vec3 outc = mix(uBg, tile, occ * inside * depth);
  // disco escuro: cresce do centro no clique; encolhe na abertura
  // clique: primeiro só acelera; o escuro vem no último terço, sem clarão
  float dark = smoothstep(0.6, 1.0, uHole);
  outc = mix(outc, uBg, dark * 0.85);
  float R = dark * 1.5;
  outc = mix(outc, uBg, 1.0 - smoothstep(R - 0.06, R, r));
  float Ri = uIntro * 1.5;
  outc = mix(uBg, outc, 1.0 - smoothstep(Ri - 0.06, Ri, r));
  gl_FragColor = vec4(outc, 1.0);
}`;

const optimized = (src: string, w: number) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`;

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function cssColor(name: string): [number, number, number] {
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  document.body.appendChild(probe);
  const m = getComputedStyle(probe).color.match(/[\d.]+/g) ?? ["0", "0", "0"];
  probe.remove();
  return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255];
}

/** Atlas em cor: grade COLS × linhas, uma capa por célula (cover-fit). Cache por módulo. */
let atlasPromise: Promise<{ canvas: HTMLCanvasElement; rows: number }> | null = null;

export function preloadTunnel(projects: TunnelProject[]) {
  atlasPromise ??= (async () => {
    const cw = 512, ch = 384, rows = Math.ceil(projects.length / COLS);
    const canvas = document.createElement("canvas");
    canvas.width = cw * COLS;
    canvas.height = ch * rows;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = `rgb(${cssColor("--background").map((v) => Math.round(v * 255)).join(",")})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const imgs = await Promise.all(projects.map((p) => loadImage(optimized(p.previewImage, 640))));
    imgs.forEach((img, i) => {
      const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      const x = (i % COLS) * cw, y = Math.floor(i / COLS) * ch;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, cw, ch);
      ctx.clip();
      ctx.drawImage(img, x + (cw - w) / 2, y + (ch - h) / 2, w, h);
      ctx.restore();
    });
    return { canvas, rows };
  })().catch((err) => {
    atlasPromise = null;
    throw err;
  });
  return atlasPromise;
}

// Libera a GPU um instante depois de desmontar: no Strict Mode (dev) o efeito roda de novo
// no mesmo canvas logo em seguida, e um contexto já perdido faria o túnel cair na lista.
const pendingLose = new WeakMap<HTMLCanvasElement, number>();

export function WorkTunnel({
  projects,
  locale,
  hint,
  onFail,
}: {
  projects: TunnelProject[];
  locale: string;
  hint: string;
  /** WebGL sem contexto ou shader que não compila: quem chamou mostra a lista. */
  onFail: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null);
  const router = useRouter();

  useEffect(() => {
    const canvas = canvasRef.current, wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    clearTimeout(pendingLose.get(canvas));
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
    if (!gl) return onFail();

    let disposed = false;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return onFail();
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);

    const bg = cssColor("--background");
    gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.uniform1f(u("uSeg"), SEG);
    gl.uniform1f(u("uRpu"), RPU);
    gl.uniform1f(u("uCount"), projects.length);
    gl.uniform3fv(u("uBg"), bg);
    gl.uniform1i(u("uAtlas"), 0);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u("uRes"), canvas.width, canvas.height);
    };
    resize();
    gl.clear(gl.COLOR_BUFFER_BIT);
    window.addEventListener("resize", resize);

    const state = { progress: 0, drift: 0, travel: 0, hover: -1, hole: 0, intro: 0, ready: false, visible: true, leaving: false };
    const st = ScrollTrigger.create({
      trigger: wrap,
      start: "top bottom",
      end: "bottom top",
      onUpdate: (self) => { state.progress = self.progress; },
    });
    const io = new IntersectionObserver(([e]) => { state.visible = e.isIntersecting; });
    io.observe(wrap);

    preloadTunnel(projects).then(({ canvas: atlas, rows }) => {
      if (disposed) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, atlas);
      // sem mipmap: fract() nas bordas das células geraria costura
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform2f(u("uGrid"), COLS, rows);
      state.ready = true;
      // abertura: o túnel nasce do escuro
      gsap.to(state, { intro: 1, duration: 0.9, ease: "power2.out" });
    }).catch(() => {});

    const tick = (_t: number, delta: number) => {
      if (!state.ready || !state.visible) return;
      // aceleração contínua: a velocidade cresce com o cubo, até ~25× no fim
      state.drift += (delta / 1000) * (0.07 + state.hole * state.hole * state.hole * 25);
      state.travel = (state.progress * RINGS) / RPU + state.drift;
      gl.uniform1f(u("uTravel"), state.travel);
      gl.uniform1f(u("uHover"), state.hover);
      gl.uniform1f(u("uHole"), state.hole);
      gl.uniform1f(u("uIntro"), state.intro);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    gsap.ticker.add(tick);

    // Projeto sob o ponteiro: mesma conta do shader, em JS.
    const pick = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left, py = rect.height - (clientY - rect.top);
      const m = Math.min(rect.width, rect.height);
      const cx = (px - rect.width / 2) / m, cy = (py - rect.height / 2) / m;
      const r = Math.hypot(cx, cy);
      if (r < 0.12) return null;
      const a = Math.atan2(cy, cx) / (2 * Math.PI) + 0.5;
      const ring = Math.floor((0.42 / r + state.travel) * RPU);
      const aa = a * SEG + ((ring * 0.618034) % 1) * SEG;
      const seg = ((Math.floor(aa) % SEG) + SEG) % SEG;
      if ((ring * 5 + seg * 11) % 9 < 2) return null;
      return { index: (ring * 7 + seg * 3) % projects.length, x: clientX - rect.left, y: clientY - rect.top };
    };
    const hrefOf = (i: number) => localeHref(`/projetos/${projects[i].slug}`, locale);
    let prefetched = -1;
    const onMove = (ev: PointerEvent) => {
      if (state.leaving || ev.pointerType === "touch") return;
      const hit = pick(ev.clientX, ev.clientY);
      setHover(hit);
      state.hover = hit ? hit.index : -1;
      canvas.style.cursor = hit ? "pointer" : "default";
      if (hit && hit.index !== prefetched) {
        prefetched = hit.index;
        router.prefetch(hrefOf(hit.index));
      }
    };
    const onLeave = () => { setHover(null); state.hover = -1; };
    const onClick = (ev: MouseEvent) => {
      if (state.leaving) return;
      const hit = pick(ev.clientX, ev.clientY);
      if (!hit) return;
      const href = hrefOf(hit.index);
      router.prefetch(href);
      state.leaving = true;
      state.hover = hit.index;
      setHover(null);
      canvas.style.cursor = "default";
      // buraco negro: gira, acelera e escurece do centro para fora; então abre o case
      gsap.to(state, { hole: 1, duration: 1.7, ease: "none", onComplete: () => router.push(href) });
    };
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("click", onClick);

    return () => {
      disposed = true;
      gsap.killTweensOf(state);
      gsap.ticker.remove(tick);
      st.kill();
      io.disconnect();
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("click", onClick);
      pendingLose.set(canvas, window.setTimeout(() => gl.getExtension("WEBGL_lose_context")?.loseContext(), 0));
    };
  }, [projects, locale, router, onFail]);

  return (
    <div ref={wrapRef} className="work-tunnel">
      <div className="work-tunnel-sticky">
        <canvas ref={canvasRef} aria-hidden="true" />
        <p className="work-tunnel-hint portfolio-mono">{hint}</p>
        {hover && (
          <p className="work-tunnel-tag portfolio-mono" style={{ transform: `translate(${hover.x + 14}px, ${hover.y + 14}px)` }} aria-hidden="true">
            {projects[hover.index].title} <span>· {projects[hover.index].category}</span>
          </p>
        )}
        <ul className="sr-only">
          {projects.map((p) => (
            <li key={p.slug}>
              <Link href={localeHref(`/projetos/${p.slug}`, locale)}>{p.title} — {p.category}</Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
