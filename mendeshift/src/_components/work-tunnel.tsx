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
 * Túnel polar num único fragment shader. As paredes são as capas dos
 * projetos (atlas em tons de cinza montado no cliente). O scroll pela área
 * do túnel avança a câmera (sticky, sem pin do GSAP). No fim, célula por
 * célula vira a capa do projeto em foco. Sem blur, sem clarão (00-DNA).
 *
 * O índice do projeto de cada célula usa só aritmética (sem hash por seno),
 * para o JS saber exatamente qual projeto está sob o mouse.
 */

export type TunnelProject = {
  slug: string;
  title: string;
  category: string;
  previewImage: string;
};

const SEG = 12;
const RPU = 1.5;
const RINGS = 8;
const RESOLVE_FROM = 0.7;
const RESOLVE_TO = 0.94;
const COLS = 3;

const VERT = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";
const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTravel, uResolve, uSeg, uRpu, uCount;
uniform sampler2D uAtlas, uCover; uniform vec2 uGrid; uniform vec4 uRect; uniform vec3 uBg, uAcc;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// A capa ocupa só o retângulo uRect (px, origem embaixo); fora dele, fundo.
// O texto do case fica no espaço vazio, nunca sobre a imagem (00-DNA §2).
vec3 coverAt(vec2 frag){
  vec2 uv = (frag - uRect.xy) / (uRect.zw - uRect.xy);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return uBg;
  return texture2D(uCover, uv).rgb;
}
void main(){
  vec2 frag = gl_FragCoord.xy;
  vec2 c = (frag - 0.5 * uRes) / min(uRes.x, uRes.y);
  float r = max(length(c), 1e-4);
  float a = atan(c.y, c.x) / 6.2831853 + 0.5;
  float z = (0.42 / r + uTravel) * uRpu;
  float ring = floor(z), fz = fract(z);
  float aa = a * uSeg + fract(ring * 0.618034) * uSeg;
  float seg = mod(floor(aa), uSeg), fa = fract(aa);
  float occ = step(2.0, mod(ring * 5.0 + seg * 11.0, 9.0));
  float gap = 0.035 * (1.0 - uResolve);
  float inside = step(gap, fa) * step(fa, 1.0 - gap) * step(gap * 1.4, fz) * step(fz, 1.0 - gap * 1.4);
  float i = mod(ring * 7.0 + seg * 3.0, uCount);
  vec2 cell = vec2(mod(i, uGrid.x), floor(i / uGrid.x));
  vec2 tuv = vec2((cell.x + fa) / uGrid.x, 1.0 - (cell.y + 1.0 - fz) / uGrid.y);
  vec3 tile = texture2D(uAtlas, tuv).rgb;
  vec2 id = vec2(ring, seg);
  if (h(id + 3.1) < 0.012) tile = mix(uAcc * 0.85, uAcc, tile.r);
  float depth = smoothstep(0.02, 0.42, r);
  vec3 wall = mix(uBg, tile, occ * inside * depth);
  float flip = step(h(id + 11.9) * 0.85 + 0.15 * (1.0 - depth), uResolve);
  gl_FragColor = vec4(mix(wall, coverAt(frag), max(flip, step(0.999, uResolve))), 1.0);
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

/** Atlas em tons de cinza: grade COLS × linhas, uma capa por célula (cover-fit). */
async function buildAtlas(projects: TunnelProject[]) {
  const cw = 512, ch = 384, rows = Math.ceil(projects.length / COLS);
  const canvas = document.createElement("canvas");
  canvas.width = cw * COLS;
  canvas.height = ch * rows;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const imgs = await Promise.all(projects.map((p) => loadImage(optimized(p.previewImage, 828))));
  imgs.forEach((img, i) => {
    const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    ctx.save();
    ctx.beginPath();
    ctx.rect((i % COLS) * cw, Math.floor(i / COLS) * ch, cw, ch);
    ctx.clip();
    ctx.drawImage(img, (i % COLS) * cw + (cw - w) / 2, Math.floor(i / COLS) * ch + (ch - h) / 2, w, h);
    ctx.restore();
  });
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = data.data;
  for (let k = 0; k < d.length; k += 4) {
    const y = d[k] * 0.2126 + d[k + 1] * 0.7152 + d[k + 2] * 0.0722;
    d[k] = d[k + 1] = d[k + 2] = y;
  }
  ctx.putImageData(data, 0, 0);
  return { canvas, rows };
}

export function WorkTunnel({
  projects,
  locale,
  hint,
  viewCase,
}: {
  projects: TunnelProject[];
  locale: string;
  hint: string;
  viewCase: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [active, setActive] = useState(0);
  const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null);
  const [resolved, setResolved] = useState(false);
  const activeRef = useRef(0);
  const router = useRouter();

  useEffect(() => {
    const canvas = canvasRef.current, wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
    if (!gl) return;

    let disposed = false;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);

    const upload = (unit: number, source: TexImageSource) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };

    gl.uniform1f(u("uSeg"), SEG);
    gl.uniform1f(u("uRpu"), RPU);
    gl.uniform1f(u("uCount"), projects.length);
    gl.uniform3fv(u("uBg"), cssColor("--background"));
    gl.uniform3fv(u("uAcc"), cssColor("--accent"));
    gl.uniform1i(u("uAtlas"), 0);
    gl.uniform1i(u("uCover"), 1);

    let coverSize = { w: 16, h: 10 };
    // Retângulo da capa no estado final: à direita no desktop, embaixo no mobile.
    const placeCover = () => {
      const W = canvas.width, H = canvas.height, g = Math.max(16, W * 0.055);
      const wide = canvas.clientWidth >= 760;
      const box = wide
        ? { x0: W * 0.4, y0: g * 1.6, x1: W - g, y1: H - g * 1.6 }
        : { x0: g, y0: g * 2.2, x1: W - g, y1: H * 0.58 };
      const bw = box.x1 - box.x0, bh = box.y1 - box.y0, ar = coverSize.w / coverSize.h;
      const w = Math.min(bw, bh * ar), h = w / ar;
      const x1 = box.x1, y0 = wide ? box.y0 + (bh - h) / 2 : box.y0;
      gl.uniform4f(u("uRect"), x1 - w, y0, x1, y0 + h);
    };

    const covers = new Map<number, { tex: WebGLTexture | null; w: number; h: number }>();
    let shownCover = -1;
    const showCover = async (index: number) => {
      if (!covers.has(index)) {
        const img = await loadImage(optimized(projects[index].previewImage, 1920));
        if (disposed) return;
        covers.set(index, { tex: upload(1, img), w: img.naturalWidth, h: img.naturalHeight });
      }
      if (activeRef.current !== index) return;
      const c = covers.get(index)!;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, c.tex);
      coverSize = { w: c.w, h: c.h };
      placeCover();
      shownCover = index;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u("uRes"), canvas.width, canvas.height);
      placeCover();
    };
    resize();
    window.addEventListener("resize", resize);

    const state = { progress: 0, drift: 0, travel: 0, ready: false, visible: false };
    const ease = gsap.parseEase("power2.inOut");
    const st = ScrollTrigger.create({
      trigger: wrap,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => { state.progress = self.progress; },
    });
    const io = new IntersectionObserver(([e]) => { state.visible = e.isIntersecting; });
    io.observe(wrap);

    buildAtlas(projects).then(({ canvas: atlas, rows }) => {
      if (disposed) return;
      upload(0, atlas);
      gl.uniform2f(u("uGrid"), COLS, rows);
      return showCover(activeRef.current);
    }).then(() => { state.ready = true; }).catch(() => {});

    const tick = (_t: number, delta: number) => {
      if (!state.ready || !state.visible) return;
      if (shownCover !== activeRef.current) void showCover(activeRef.current);
      const p = state.progress;
      const resolve = gsap.utils.clamp(0, 1, (p - RESOLVE_FROM) / (RESOLVE_TO - RESOLVE_FROM));
      state.drift += (delta / 1000) * 0.06 * (1 - resolve);
      state.travel = (ease(Math.min(1, p / RESOLVE_TO)) * RINGS) / RPU + state.drift;
      gl.uniform1f(u("uTravel"), state.travel);
      gl.uniform1f(u("uResolve"), resolve);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      setResolved(resolve > 0.98);
      if (p >= RESOLVE_FROM) setHover(null);
    };
    gsap.ticker.add(tick);

    // Projeto sob o mouse: mesma conta do shader, em JS.
    const pick = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = ev.clientX - rect.left, py = rect.height - (ev.clientY - rect.top);
      const m = Math.min(rect.width, rect.height);
      const cx = (px - rect.width / 2) / m, cy = (py - rect.height / 2) / m;
      const r = Math.hypot(cx, cy);
      if (r < 0.12 || state.progress >= RESOLVE_FROM) return null;
      const a = Math.atan2(cy, cx) / (2 * Math.PI) + 0.5;
      const z = (0.42 / r + state.travel) * RPU;
      const ring = Math.floor(z);
      const aa = a * SEG + (((ring * 0.618034) % 1) + 1) % 1 * SEG;
      const seg = ((Math.floor(aa) % SEG) + SEG) % SEG;
      if (((ring * 5 + seg * 11) % 9) < 2) return null;
      return { index: (ring * 7 + seg * 3) % projects.length, x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    };
    const onMove = (ev: PointerEvent) => {
      const hit = pick(ev);
      setHover(hit);
      canvas.style.cursor = hit ? "pointer" : "default";
      if (hit && hit.index !== activeRef.current) {
        activeRef.current = hit.index;
        setActive(hit.index);
      }
    };
    const onLeave = () => setHover(null);
    const onClick = (ev: PointerEvent) => {
      const hit = pick(ev);
      if (hit) router.push(localeHref(`/projetos/${projects[hit.index].slug}`, locale));
    };
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("click", onClick as EventListener);

    return () => {
      disposed = true;
      gsap.ticker.remove(tick);
      st.kill();
      io.disconnect();
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("click", onClick as EventListener);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [projects, locale, router]);

  const focus = projects[active];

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
        <div className="work-tunnel-focus" data-visible={resolved ? "" : undefined} aria-hidden={!resolved}>
          <p className="portfolio-mono text-accent">{focus.category}</p>
          <p className="portfolio-display">{focus.title}</p>
          <Link className="portfolio-text-link" href={localeHref(`/projetos/${focus.slug}`, locale)} tabIndex={resolved ? 0 : -1}>
            {viewCase} ↗
          </Link>
        </div>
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
