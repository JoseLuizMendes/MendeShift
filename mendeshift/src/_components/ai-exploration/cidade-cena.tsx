"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";

import { cidadeGeometry, decodeCidade, toLatLon, viewProjection, type Orbita } from "@/lib/cidade";

/**
 * Cena 3D de Campo Grande, Cariacica (sala AI Exploration), em WebGL próprio, sem Three.js.
 * Molde: post "An Entire City. Just 100 KB" (Hyderabad em Three.js): prédios em linha clara,
 * ruas com brilho, HUD mono e passeio de câmera. Desenha só durante o passeio (Playbook WebGL O3)
 * e fica parada no último quadro, que é o mesmo do pôster.
 * Só é montada no slide ativo, por import dinâmico (O2); o pôster cobre carga, falha e movimento reduzido.
 */

export type CidadeLabels = { sector: string; time: string; coords: string; fps: string; aria: string };

// Último ponto do passeio = enquadramento do pôster (public/portfolio/lab/cariacica.webp).
export const FINAL: Orbita = { tx: 60, ty: 40, az: 205, el: 36, dist: 1500 };
const TOUR: Orbita[] = [
  { tx: 0, ty: 0, az: -15, el: 78, dist: 2600 },
  { tx: -260, ty: -80, az: 40, el: 26, dist: 820 },
  { tx: 220, ty: 60, az: 130, el: 22, dist: 700 },
  FINAL,
];
// Celular: no máximo este número de prédios (os maiores primeiro). [ESTIMATIVA] calibrar com o FPS medido.
const MAX_BUILDINGS = { coarse: 1500, fine: 6000 };

const LINE_VS = `
attribute vec3 p; uniform mat4 m; uniform float maxH; varying float a;
void main(){ gl_Position = m * vec4(p, 1.0); float fog = clamp(1.0 - gl_Position.w / 4200.0, 0.15, 1.0);
  a = (0.22 + 0.6 * p.z / maxH) * fog; }`;
const LINE_FS = `precision mediump float; varying float a; void main(){ gl_FragColor = vec4(vec3(0.953) * a, a); }`;
const ROAD_VS = `
attribute vec4 r; uniform mat4 m; varying float side; varying float cls;
void main(){ gl_Position = m * vec4(r.xy, 0.0, 1.0); side = r.z; cls = r.w; }`;
// Principais e secundárias no acento (#ff4d4f); as demais em cinza. Brilho = queda suave para a borda, sem bloom.
const ROAD_FS = `precision mediump float; varying float side; varying float cls;
void main(){ float g = exp(-side * side * 5.0); vec3 c = cls < 1.5 ? vec3(1.0, 0.302, 0.31) : vec3(0.54, 0.56, 0.6);
  float a = g * (cls < 1.5 ? 0.9 : 0.45); gl_FragColor = vec4(c * a, a); }`;

function program(gl: WebGLRenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "shader");
  return p;
}

export default function CidadeCena({ src, labels }: { src: string; labels: CidadeLabels }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hud = useRef<{ coords: HTMLElement | null; fps: HTMLElement | null; time: HTMLElement | null }>({ coords: null, fps: null, time: null });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let alive = true;
    let tl: gsap.core.Timeline | undefined;
    let cleanupGl = () => {};
    const clock = () => { if (hud.current.time) hud.current.time.textContent = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" }); };
    clock();
    const timer = window.setInterval(clock, 1000);

    (async () => {
      const gl = el.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
      if (!gl) return; // sem WebGL: o pôster fica (O9)
      const buf = await fetch(src).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)));
      if (!alive) return;
      const city = decodeCidade(buf);
      const coarse = matchMedia("(pointer: coarse)").matches;
      const geo = cidadeGeometry(city, coarse ? MAX_BUILDINGS.coarse : MAX_BUILDINGS.fine);

      const lp = program(gl, LINE_VS, LINE_FS);
      const rp = program(gl, ROAD_VS, ROAD_FS);
      const lineBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geo.lines, gl.STATIC_DRAW);
      const roadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, roadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geo.ribbons, gl.STATIC_DRAW);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // cores pré-multiplicadas
      gl.clearColor(0.043, 0.047, 0.059, 1); // #0b0c0f

      // Pixel ratio limitado (O4): 1,5 no celular, 2 no computador.
      const resize = () => {
        const dpr = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2);
        el.width = Math.round(el.clientWidth * dpr);
        el.height = Math.round(el.clientHeight * dpr);
        gl.viewport(0, 0, el.width, el.height);
      };
      const cam = { ...TOUR[0] };
      const draw = () => {
        const m = viewProjection(cam, el.width / el.height || 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(rp);
        gl.bindBuffer(gl.ARRAY_BUFFER, roadBuf);
        const r = gl.getAttribLocation(rp, "r");
        gl.enableVertexAttribArray(r);
        gl.vertexAttribPointer(r, 4, gl.FLOAT, false, 0, 0);
        gl.uniformMatrix4fv(gl.getUniformLocation(rp, "m"), false, m);
        gl.drawArrays(gl.TRIANGLES, 0, geo.ribbons.length / 4);
        gl.disableVertexAttribArray(r);
        gl.useProgram(lp);
        gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
        const p = gl.getAttribLocation(lp, "p");
        gl.enableVertexAttribArray(p);
        gl.vertexAttribPointer(p, 3, gl.FLOAT, false, 0, 0);
        gl.uniformMatrix4fv(gl.getUniformLocation(lp, "m"), false, m);
        gl.uniform1f(gl.getUniformLocation(lp, "maxH"), Math.min(geo.maxH, 60));
        gl.drawArrays(gl.LINES, 0, geo.lines.length / 3);
        gl.disableVertexAttribArray(p);
        const [lat, lon] = toLatLon(city, geo.size, cam.tx, cam.ty);
        if (hud.current.coords) hud.current.coords.textContent = `${lat.toFixed(4)}°  ${lon.toFixed(4)}°`;
      };
      const onResize = () => { resize(); draw(); };
      resize();
      draw();
      setReady(true);
      window.addEventListener("resize", onResize);

      // Passeio: GSAP anima a câmera e cada atualização desenha um quadro. FPS = quadros ÷ tempo do passeio.
      let frames = 0;
      const t0 = performance.now();
      const fps = () => { if (hud.current.fps) hud.current.fps.textContent = String(Math.round((frames * 1000) / (performance.now() - t0))); };
      tl = gsap.timeline({ onUpdate: () => { frames++; draw(); if (frames % 20 === 0) fps(); }, onComplete: fps });
      TOUR.slice(1).forEach((stop, i) => tl!.to(cam, { ...stop, duration: i === 0 ? 4.5 : 3.5, ease: "power2.inOut" }));

      cleanupGl = () => {
        window.removeEventListener("resize", onResize);
        gl.deleteBuffer(lineBuf);
        gl.deleteBuffer(roadBuf);
        gl.deleteProgram(lp);
        gl.deleteProgram(rp);
        gl.getExtension("WEBGL_lose_context")?.loseContext(); // O8
      };
    })().catch(() => {}); // falha de rede ou shader: o pôster fica

    return () => {
      alive = false;
      clearInterval(timer);
      tl?.kill();
      cleanupGl();
    };
  }, [src]);

  return (
    <div className="cidade">
      <style>{CSS}</style>
      <canvas ref={canvas} className="cidade-canvas" role="img" aria-label={labels.aria} data-ready={ready || undefined} />
      <dl className="cidade-hud" aria-hidden="true">
        <div><dt>{labels.sector}</dt><dd>Cariacica / Campo Grande</dd></div>
        <div><dt>{labels.time}</dt><dd ref={(n) => { hud.current.time = n; }} /></div>
        <div><dt>{labels.coords}</dt><dd ref={(n) => { hud.current.coords = n; }} /></div>
        <div><dt>{labels.fps}</dt><dd ref={(n) => { hud.current.fps = n; }}>—</dd></div>
      </dl>
      {/* Atribuição exigida pelas fontes (ODbL e CC BY 4.0), lista em docs.overturemaps.org/attribution (2026-12-18). */}
      <p className="cidade-credit">
        © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>
        {" · "}<a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noreferrer">Overture Maps</a> (Google Open Buildings, Microsoft)
      </p>
    </div>
  );
}

const CSS = `
.cidade{position:absolute;inset:0}
.cidade-canvas{position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity 400ms ease-out}
.cidade-canvas[data-ready]{opacity:1}
.cidade-hud{position:absolute;right:var(--pad,16px);top:50%;transform:translateY(-50%);margin:0;display:grid;gap:10px;
  font:500 10px/1.3 var(--font-mono),monospace;letter-spacing:.12em;text-transform:uppercase;color:#f3f3f3;font-variant-numeric:tabular-nums;pointer-events:none}
.cidade-hud dt{opacity:.5}.cidade-hud dd{margin:0}
.cidade-credit{position:absolute;right:var(--pad,16px);bottom:calc(var(--pad,16px) + 28px);margin:0;max-width:calc(100% - 2 * var(--pad,16px));text-align:right;font:500 10px/1.4 var(--font-mono),monospace;color:rgb(243 243 243 / .6)}
.cidade-credit a{color:inherit;text-decoration:none;pointer-events:auto}
@media (max-width:720px){.cidade-hud{top:auto;bottom:96px;transform:none}.cidade-credit{bottom:72px}}
`;
