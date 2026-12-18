"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";

import {
  agentVertices, cidadeGeometry, decodeCidade, rede, spawnAgents, stepAgents, toLatLon, viewProjection, type Orbita,
} from "@/lib/cidade";

/**
 * Cena 3D de Campo Grande, Cariacica (sala AI Exploration), em WebGL próprio, sem Three.js.
 * Molde: post "An Entire City. Just 100 KB" (Hyderabad em Three.js): prédios em linha clara,
 * ruas com brilho, HUD mono e passeio de câmera. Veículos e pessoas são simulação sobre as ruas reais
 * (o HUD diz isso). Com eles a cena anima sem parar, então o laço passa pelo teto do Playbook WebGL §4.1
 * e para com a aba oculta; o modo leve (O5) entra se o quadro cair abaixo de 30 FPS.
 * Só é montada no slide ativo, por import dinâmico (O2); o pôster cobre carga, falha e movimento reduzido.
 */

export type CidadeLabels = {
  sector: string; time: string; coords: string; fps: string; aria: string;
  sim: string; vehicles: string; people: string;
};

// Último ponto do passeio = enquadramento do pôster (public/portfolio/lab/cariacica.webp).
export const FINAL: Orbita = { tx: 60, ty: 40, az: 205, el: 36, dist: 1500 };
const TOUR: Orbita[] = [
  { tx: 0, ty: 0, az: -15, el: 78, dist: 2600 },
  { tx: -260, ty: -80, az: 40, el: 26, dist: 820 },
  { tx: 220, ty: 60, az: 130, el: 22, dist: 700 },
  FINAL,
];
// Celular x computador. [ESTIMATIVA] calibrada com o FPS medido em 2026-12-18 (05-Dev-Log).
const BUDGET = {
  coarse: { buildings: 4500, cars: 160, people: 360, dpr: 1.5 },
  fine: { buildings: 6000, cars: 320, people: 720, dpr: 2 },
};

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
  float a = g * (cls < 1.5 ? 0.6 : 0.35); gl_FragColor = vec4(c * a, a); }`;
// Agentes em pontos redondos: tipo 0 farol (branco), 1 lanterna (acento, mais claro que a rua), 2 pessoa.
// O carro é um cometa: o ponto encolhe e apaga ao longo do rastro.
const AGENT_VS = `
attribute vec4 g; uniform mat4 m; uniform float dpr; varying float a; varying float k;
void main(){ gl_Position = m * vec4(g.xy, g.w < 1.5 ? 1.2 : 1.7, 1.0);
  float fog = clamp(1.0 - gl_Position.w / 4200.0, 0.3, 1.0); a = g.z * fog; k = g.w;
  gl_PointSize = (g.w < 1.5 ? mix(1.5, 5.0, g.z) : 2.6) * dpr; }`;
const AGENT_FS = `precision mediump float; varying float a; varying float k;
void main(){ float o = a * (k > 1.5 ? 0.85 : 1.0) * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
  vec3 c = k < 0.5 ? vec3(1.0, 0.98, 0.92) : k < 1.5 ? vec3(1.0, 0.52, 0.5) : vec3(0.82, 0.86, 0.92);
  gl_FragColor = vec4(c * o, o); }`;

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
  const hud = useRef<Record<"coords" | "fps" | "time" | "sim", HTMLElement | null>>({ coords: null, fps: null, time: null, sim: null });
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
      const budget = matchMedia("(pointer: coarse)").matches ? BUDGET.coarse : BUDGET.fine;
      const geo = cidadeGeometry(city, budget.buildings);
      const net = rede(city);
      let agents = [...spawnAgents(net, budget.cars, true), ...spawnAgents(net, budget.people, false)];
      let verts = agentVertices(net, agents);
      const count = () => {
        const cars = agents.filter((a) => a.car).length;
        if (hud.current.sim) hud.current.sim.textContent = `${cars} ${labels.vehicles} · ${agents.length - cars} ${labels.people}`;
      };
      count();

      const lp = program(gl, LINE_VS, LINE_FS);
      const rp = program(gl, ROAD_VS, ROAD_FS);
      const ap = program(gl, AGENT_VS, AGENT_FS);
      const upload = (data: Float32Array, usage: number) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, usage);
        return b;
      };
      const lineBuf = upload(geo.lines, gl.STATIC_DRAW);
      const roadBuf = upload(geo.ribbons, gl.STATIC_DRAW);
      const agentBuf = upload(verts, gl.DYNAMIC_DRAW);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // cores pré-multiplicadas
      gl.clearColor(0.043, 0.047, 0.059, 1); // #0b0c0f

      // Pixel ratio limitado (O4); o modo leve baixa para 1.
      let maxDpr = budget.dpr;
      let dpr = 1;
      const resize = () => {
        dpr = Math.min(devicePixelRatio || 1, maxDpr);
        el.width = Math.round(el.clientWidth * dpr);
        el.height = Math.round(el.clientHeight * dpr);
        gl.viewport(0, 0, el.width, el.height);
      };
      const bind = (prog: WebGLProgram, b: WebGLBuffer | null, name: string, size: number) => {
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        const loc = gl.getAttribLocation(prog, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
        return loc;
      };
      const cam = { ...TOUR[0] };
      let coords = "";
      const draw = () => {
        const m = viewProjection(cam, el.width / el.height || 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        let loc = bind(rp, roadBuf, "r", 4);
        gl.uniformMatrix4fv(gl.getUniformLocation(rp, "m"), false, m);
        gl.drawArrays(gl.TRIANGLES, 0, geo.ribbons.length / 4);
        gl.disableVertexAttribArray(loc);
        loc = bind(lp, lineBuf, "p", 3);
        gl.uniformMatrix4fv(gl.getUniformLocation(lp, "m"), false, m);
        gl.uniform1f(gl.getUniformLocation(lp, "maxH"), Math.min(geo.maxH, 60));
        gl.drawArrays(gl.LINES, 0, geo.lines.length / 3);
        gl.disableVertexAttribArray(loc);
        loc = bind(ap, agentBuf, "g", 4);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
        gl.uniformMatrix4fv(gl.getUniformLocation(ap, "m"), false, m);
        gl.uniform1f(gl.getUniformLocation(ap, "dpr"), dpr);
        gl.drawArrays(gl.POINTS, 0, verts.length / 4); // carros (cometas) e pessoas
        gl.disableVertexAttribArray(loc);
        const [lat, lon] = toLatLon(city, geo.size, cam.tx, cam.ty);
        const next = `${lat.toFixed(4)}°  ${lon.toFixed(4)}°`;
        if (next !== coords && hud.current.coords) hud.current.coords.textContent = coords = next;
      };
      resize();
      draw();
      setReady(true);
      window.addEventListener("resize", resize);

      // Laço no ticker do GSAP (o mesmo do passeio). FPS medido a cada 0,5 s.
      let frames = 0, since = performance.now(), slow = 0, light = false;
      const tick = (_time: number, deltaTime: number) => {
        if (document.hidden) return;
        stepAgents(net, agents, Math.min(deltaTime / 1000, 0.1));
        agentVertices(net, agents, verts);
        draw();
        frames++;
        const now = performance.now();
        if (now - since < 500) return;
        const fps = (frames * 1000) / (now - since);
        frames = 0;
        since = now;
        if (hud.current.fps) hud.current.fps.textContent = String(Math.round(fps));
        // Modo leve (O5): 2 s seguidos abaixo de 30 FPS → pixel ratio 1 e metade dos agentes.
        slow = fps < 30 ? slow + 1 : 0;
        if (!light && slow >= 4) {
          light = true;
          maxDpr = 1;
          resize();
          agents = agents.filter((_, i) => i % 2 === 0);
          verts = agentVertices(net, agents);
          count();
        }
      };
      gsap.ticker.add(tick);
      tl = gsap.timeline();
      TOUR.slice(1).forEach((stop, i) => tl!.to(cam, { ...stop, duration: i === 0 ? 4.5 : 3.5, ease: "power2.inOut" }));

      cleanupGl = () => {
        gsap.ticker.remove(tick);
        window.removeEventListener("resize", resize);
        [lineBuf, roadBuf, agentBuf].forEach((b) => gl.deleteBuffer(b));
        [lp, rp, ap].forEach((p) => gl.deleteProgram(p));
        gl.getExtension("WEBGL_lose_context")?.loseContext(); // O8
      };
    })().catch(() => {}); // falha de rede ou shader: o pôster fica

    return () => {
      alive = false;
      clearInterval(timer);
      tl?.kill();
      cleanupGl();
    };
  }, [src, labels.vehicles, labels.people]);

  return (
    <div className="cidade">
      <style>{CSS}</style>
      <canvas ref={canvas} className="cidade-canvas" role="img" aria-label={labels.aria} data-ready={ready || undefined} />
      <dl className="cidade-hud" aria-hidden="true">
        <div><dt>{labels.sector}</dt><dd>Cariacica / Campo Grande</dd></div>
        <div><dt>{labels.time}</dt><dd ref={(n) => { hud.current.time = n; }} /></div>
        <div><dt>{labels.coords}</dt><dd ref={(n) => { hud.current.coords = n; }} /></div>
        <div><dt>{labels.sim}</dt><dd ref={(n) => { hud.current.sim = n; }} /></div>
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
.cidade-hud div{display:grid;justify-items:start}
/* Contraste por fundo sólido no near-black do site, sem blur nem transparência (DNA §2; Playbook WebGL M5). */
.cidade-hud dt,.cidade-hud dd{margin:0;padding:1px 4px;background:#0b0c0f}
.cidade-hud dt{color:rgb(243 243 243 / .55)}
.cidade-credit{position:absolute;right:var(--pad,16px);bottom:calc(var(--pad,16px) + 28px);margin:0;padding:1px 4px;background:#0b0c0f;width:fit-content;max-width:calc(100% - 2 * var(--pad,16px));text-align:right;font:500 10px/1.4 var(--font-mono),monospace;color:rgb(243 243 243 / .6)}
.cidade-credit a{color:inherit;text-decoration:none;pointer-events:auto}
@media (max-width:720px){.cidade-hud{top:auto;bottom:132px;transform:none;gap:6px}.cidade-credit{bottom:72px}}
`;
