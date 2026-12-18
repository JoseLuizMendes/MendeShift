"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";

import {
  agentPose, agentVertices, cidadeGeometry, decodeCidade, modelCapacity, modelVertices, nearestOnNet, project, rede, ROAD_WIDTH, ROOF,
  spawnAgents, stepAgents, toLatLon, toMeters, viewProjection, type Agente, type Orbita,
} from "@/lib/cidade";

/**
 * Cena 3D de Campo Grande, Cariacica (sala AI Exploration), em WebGL próprio, sem Three.js.
 * Molde: o vídeo de referência que o Zeca mandou em 2026-12-18 (cidade em raio-x de linha clara, câmera que desce à rua,
 * veículos e pessoas modelados, marcos com nome, HUD de varredura e, uma vez por volta, o lugar de dia por 2 s numa janela
 * oval alinhada à câmera). Acento no vermelho do site, não no laranja do vídeo (Zeca, 2026-12-18). Prédios translúcidos com
 * grade de andares e colunas; ruas de asfalto com calçada e faixa; veículos e pessoas são simulação sobre as ruas reais (o HUD diz isso).
 * Nada borra, em momento nenhum (pedido do Zeca, 2026-12-18): sem brilho difuso, rastro, separação RGB nem fusão de
 * imagens; noite e dia trocam em corte seco; linhas com borda de 1 px; canvas ampliado só em múltiplo inteiro e sem suavização. A cena anima sem parar, então o laço passa
 * pelo teto do Playbook WebGL §4.1 e para com a aba oculta; o modo leve (O5) entra se o quadro cair abaixo de 30 FPS.
 * Só é montada no slide ativo, por import dinâmico (O2); o pôster cobre carga, falha e movimento reduzido.
 */

export type CidadeLabels = {
  sector: string; time: string; fps: string; aria: string; landmarks: string;
  sim: string; vehicles: string; people: string; aerial: string; illus: string;
};

type Marco = { name: string; osm: string; lat: number; lon: number };

/** Marcos na ordem do passeio: nome e ponto do OpenStreetMap (recorte baixado em 2026-12-18). */
export const MARCOS: Marco[] = [
  { name: "Hospital São Francisco", osm: "way/366601657", lat: -20.339843, lon: -40.390022 },
  { name: "Praça Getúlio Vargas", osm: "way/471649376", lat: -20.341214, lon: -40.388281 },
  { name: "Santuário Bom Pastor", osm: "node/2135506684", lat: -20.3435379, lon: -40.3902404 },
  { name: "Ferrovia Centro-Atlântica", osm: "node/1026347843", lat: -20.3446568, lon: -40.3859955 }, // nó da way/154098085
  { name: "Faculdade Multivix", osm: "way/681681323", lat: -20.344743, lon: -40.381692 },
  { name: "Centro Administrativo da Prefeitura", osm: "way/1345252874", lat: -20.337886, lon: -40.379004 },
  { name: "Faculdade Pio XII", osm: "way/681682015", lat: -20.338537, lon: -40.384741 },
];
/** O ônibus que a câmera acompanha sai deste ponto da avenida (OSM way/37739614). */
const AVENIDA = { name: "Av. Expedito Garcia", lat: -20.338877, lon: -40.392531 };

type Cam = Orbita & { fov: number };
// Começo e fim de cada volta do passeio: o bairro todo visto do alto.
const TOPO: Cam = { tx: 0, ty: 0, az: -15, el: 62, dist: 2300, fov: 40 };
// Câmera atrás do ônibus: alvo 20 m à frente dele, olho a ~6 m do chão.
const RUA = { ahead: 20, el: 9, dist: 40, fov: 52 };
// Celular x computador. [ESTIMATIVA] calibrada com o FPS medido em 2026-12-18 (05-Dev-Log).
// 2.500 prédios no celular = ~31 mil triângulos de parede e telhado + ~10 mil de chão (teto do Playbook §4.1: 50 mil).
const BUDGET = {
  coarse: { buildings: 2500, cars: 140, people: 300, dpr: 1.5 },
  fine: { buildings: 6000, cars: 320, people: 720, dpr: 2 },
};
// Uma vez por volta, com a câmera parada atrás do ônibus, o lugar aparece de dia por 2 s e volta à noite (o vídeo de
// referência faz assim): imagem gerada por IA (Nano Banana, Google Flow, 2026-12-18) a partir deste mesmo quadro.
const DAY_MS = 2000;
const DIA = "/cidade/dia-expedito-garcia.webp";
const NIGHT_RGB = [0.043, 0.047, 0.059]; // #0b0c0f

const FOG = "float fog(float w){ return clamp(1.0 - w / 4200.0, 0.15, 1.0); }";
const vec3 = (c: number[]) => `vec3(${c.map((v) => v.toFixed(3)).join(", ")})`;
const BG = `const vec3 BG = ${vec3(NIGHT_RGB)};`;
const ACC = "const vec3 ACC = vec3(1.0, 0.302, 0.31);"; // #ff4d4f, o acento único do site

// Arestas dos prédios: mais claras no alto; as dos marcos no acento.
const LINE_VS = `${FOG}
attribute vec4 p; uniform mat4 m; uniform float maxH; varying float a; varying float f;
void main(){ gl_Position = m * vec4(p.xyz, 1.0); f = p.w; a = (0.3 + 0.6 * p.z / maxH) * fog(gl_Position.w); }`;
const LINE_FS = `precision mediump float; ${ACC} varying float a; varying float f;
void main(){ float o = min(1.0, a + f * 0.4); gl_FragColor = vec4(mix(vec3(0.953), ACC, f) * o, o); }`;
// Fachadas em raio-x: preenchimento quase preto translúcido (as arestas de trás aparecem, mais apagadas) e grade de
// andares (3 m) e colunas (2,6 m) em linha de 1 px; marcos no acento.
const FACE_VS = `
attribute vec4 p; attribute float u; uniform mat4 m;
varying float z; varying float sh; varying float fl; varying float d; varying float uu;
void main(){ gl_Position = m * vec4(p.xyz, 1.0); fl = step(1.5, p.w); sh = p.w - 2.0 * fl; z = p.z; uu = u; d = gl_Position.w; }`;
const HALF = ROAD_WIDTH.map((w) => (w / 2).toFixed(2)); // meia largura do asfalto, para o shader
const HIGHP = "#extension GL_OES_standard_derivatives : enable\nprecision highp float;";
// Detalhe (grade, faixa) só enquanto cabe em pixels: com fwidth, some antes de serrilhar ou tremer.
const FACE_FS = `${HIGHP}
${BG} ${ACC} ${FOG}
varying float z; varying float sh; varying float fl; varying float d; varying float uu;
void main(){
  float f = fog(d), g = 0.0;
  if (uu > ${ROOF + 1}.0 && gl_FrontFacing) {
    vec2 q = vec2(uu / 2.6, z / 3.0), w = fwidth(q);
    vec2 e = 1.0 - smoothstep(vec2(0.0), w, min(fract(q), 1.0 - fract(q))); // 1 na linha, ~1 px de largura
    g = max(e.x, e.y * 1.2) * (1.0 - smoothstep(0.15, 0.4, max(w.x * 2.6, w.y * 3.0))) * 0.42 * f;
  }
  vec3 fill = mix(BG, vec3(0.035, 0.038, 0.047) * (0.8 + 0.4 * sh) + ACC * 0.07 * fl, f);
  float a = 0.55;
  vec3 grid = mix(vec3(0.62, 0.66, 0.74), ACC, fl);
  gl_FragColor = vec4(grid * g + fill * a * (1.0 - g), g + a * (1.0 - g)); // alfa pré-multiplicado
}`;
// Imagem do dia numa janela oval (e: raios e centro em coordenadas de tela), cortada como object-fit: cover (k), com
// contorno de 1 px no acento. Borda seca: nada borra.
const PHOTO_VS = "attribute vec2 q; varying vec2 s; void main(){ s = q; gl_Position = vec4(q, 0.0, 1.0); }";
const PHOTO_FS = `${HIGHP}
${ACC} uniform sampler2D img; uniform vec2 k; uniform vec3 e; varying vec2 s;
void main(){
  float r = length((s - vec2(0.0, e.z)) / e.xy), px = fwidth(r);
  float in1 = 1.0 - smoothstep(1.0 - px, 1.0, r);
  if (in1 <= 0.0) discard;
  vec2 uv = 0.5 + 0.5 * s * k;
  vec3 c = mix(texture2D(img, vec2(uv.x, 1.0 - uv.y)).rgb, ACC, smoothstep(1.0 - 2.5 * px, 1.0 - 1.5 * px, r));
  gl_FragColor = vec4(c * in1, in1);
}`;
// Chão das ruas numa passada só, opaco: calçada com meio-fio; asfalto com eixo duplo nas principais e
// tracejado branco nas terciárias; dois trilhos na ferrovia. A ordem do buffer resolve o que cobre o quê.
const ROAD_VS = `
attribute vec4 r; attribute float s; uniform mat4 m; varying float ac; varying float cls; varying float walk; varying float al; varying float d;
void main(){ gl_Position = m * vec4(r.xy, 0.0, 1.0); walk = step(9.5, r.w); cls = r.w - 10.0 * walk; ac = r.z; al = s; d = gl_Position.w; }`;
const ROAD_FS = `${HIGHP}
${BG} ${ACC} ${FOG}
varying float ac; varying float cls; varying float walk; varying float al; varying float d;
float hw(float c){ return c < 0.5 ? ${HALF[0]} : c < 1.5 ? ${HALF[1]} : c < 2.5 ? ${HALF[2]} : c < 3.5 ? ${HALF[3]} : 0.5; }
// Linha nítida de meia largura w (m): no mínimo ~1 px, com borda de 1 px.
float line(float x, float w){ float px = fwidth(x); w = max(w, px * 0.6); return 1.0 - smoothstep(w, w + px, abs(x)); }
void main(){
  float a = abs(ac);
  vec3 c;
  if (cls < -0.5) c = BG; // terreno: o próprio fundo
  else if (walk > 0.5) c = vec3(0.066, 0.07, 0.078) + vec3(0.12) * line(a - hw(cls), 0.08); // calçada e meio-fio
  else if (cls > 3.5) c = mix(vec3(0.055, 0.057, 0.062), vec3(0.62), line(a - 0.5, 0.04)); // lastro e trilhos
  else {
    c = vec3(0.05, 0.053, 0.062);
    if (cls < 1.5) c = mix(c, vec3(0.5, 0.53, 0.6), line(a - 0.15, 0.06)); // eixo duplo; o acento fica só nos marcos
    else if (cls < 2.5) c = mix(c, vec3(0.7), line(a, 0.06) * mix(step(fract(al / 9.0), 0.5), 0.5, smoothstep(1.0, 3.0, fwidth(al))));
  }
  gl_FragColor = vec4(mix(BG, c, fog(d)), 1.0); }`;
// Modelos dos veículos e das pessoas. Linhas: k 0 veículo, 1 pessoa. Triângulos: k 1 lanterna, 2 farol, 3 corpo.
const MODEL_VS = `${FOG}
attribute vec4 p; uniform mat4 m; varying float k; varying float f;
void main(){ gl_Position = m * vec4(p.xyz, 1.0); k = p.w; f = fog(gl_Position.w); }`;
const MODEL_FS = `precision mediump float; ${BG} ${ACC} uniform float tri; varying float k; varying float f;
void main(){
  if (tri > 0.5) { vec3 c = k < 1.5 ? ACC * 1.1 : k < 2.5 ? vec3(1.0, 0.97, 0.9) : vec3(0.06, 0.065, 0.075);
    gl_FragColor = vec4(mix(BG, c, f), 1.0); return; }
  float o = (k < 0.5 ? 0.95 : 0.8) * f;
  vec3 c = k < 0.5 ? vec3(0.95) : vec3(0.78, 0.82, 0.9);
  gl_FragColor = vec4(c * o, o); }`;
// Luzes vistas do alto: tipo 0 farol, 1 lanterna, 2 pessoa. Disco de borda seca; perto da câmera some e o modelo assume.
const AGENT_VS = `${FOG}
attribute vec3 g; uniform mat4 m; uniform float dpr; varying float a; varying float k;
void main(){ gl_Position = m * vec4(g.xy, g.z < 1.5 ? 1.0 : 1.6, 1.0);
  a = max(fog(gl_Position.w), 0.3) * step(400.0, gl_Position.w); k = g.z; gl_PointSize = (g.z < 1.5 ? 3.0 : 2.0) * dpr; }`;
const AGENT_FS = `precision mediump float; varying float a; varying float k;
void main(){ if (a <= 0.0 || length(gl_PointCoord - 0.5) > 0.5) discard;
  vec3 c = k < 0.5 ? vec3(1.0, 0.98, 0.92) : k < 1.5 ? vec3(1.0, 0.52, 0.5) : vec3(0.82, 0.86, 0.92);
  gl_FragColor = vec4(c * a, a); }`;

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

/** Mistura de duas câmeras: azimute pelo menor arco e distância em escala log (o mergulho desacelera perto do chão). */
function blend(a: Cam, b: Cam, t: number): Cam {
  const l = (x: number, y: number) => x + (y - x) * t;
  const daz = ((((b.az - a.az) % 360) + 540) % 360) - 180;
  return { tx: l(a.tx, b.tx), ty: l(a.ty, b.ty), az: a.az + daz * t, el: l(a.el, b.el), dist: Math.exp(l(Math.log(a.dist), Math.log(b.dist))), fov: l(a.fov, b.fov) };
}

export default function CidadeCena({ src, labels }: { src: string; labels: CidadeLabels }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hud = useRef<Record<"coords" | "fps" | "time" | "sim" | "cap" | "fov" | "hdg" | "rng", HTMLElement | null>>(
    { coords: null, fps: null, time: null, sim: null, cap: null, fov: null, hdg: null, rng: null });
  const tags = useRef<(HTMLElement | null)[]>([]);
  const rows = useRef<(HTMLElement | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let alive = true;
    let tl: gsap.core.Timeline | undefined;
    let cleanupGl = () => {};
    const clock = () => { if (hud.current.time) hud.current.time.textContent = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" }); };
    clock();
    const ticking = window.setInterval(clock, 1000);

    (async () => {
      const gl = el.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
      if (!gl) return; // sem WebGL: o pôster fica (O9)
      const buf = await fetch(src).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)));
      if (!alive) return;
      const city = decodeCidade(buf);
      const budget = matchMedia("(pointer: coarse)").matches ? BUDGET.coarse : BUDGET.fine;
      const size = cidadeGeometry({ ...city, buildings: [], roads: [] }).size;
      const marcos = MARCOS.map((m) => toMeters(city, size, m.lat, m.lon));
      const geo = cidadeGeometry(city, budget.buildings, marcos);
      const net = rede(city);

      // O ônibus da câmera: na avenida, sempre pela rua mais reta.
      const [heroPath, heroS] = nearestOnNet(net, ...toMeters(city, size, AVENIDA.lat, AVENIDA.lon), 1);
      if (heroPath < 0) throw new Error("avenida fora do recorte");
      const hero: Agente = { car: true, t: 1, path: heroPath, s: heroS, dir: 1, v: 9, u: 9, o: 0, straight: true };
      const placeHero = () => Object.assign(hero, { path: heroPath, s: heroS, dir: heroS < net.paths[heroPath].len / 2 ? 1 : -1 });
      placeHero();
      let agents = [hero, ...spawnAgents(net, budget.cars, true), ...spawnAgents(net, budget.people, false)];
      let verts = agentVertices(net, agents);
      const [lineCap, triCap] = modelCapacity(agents);
      const mLines = new Float32Array(lineCap), mTris = new Float32Array(triCap);
      const count = () => {
        const cars = agents.filter((a) => a.car).length;
        if (hud.current.sim) hud.current.sim.textContent = `${cars} ${labels.vehicles} · ${agents.length - cars} ${labels.people}`;
      };
      count();

      // fwidth (linhas nítidas sem serrilhar): extensão do WebGL 1 presente em praticamente todo aparelho; sem ela, o pôster fica.
      if (!gl.getExtension("OES_standard_derivatives")) throw new Error("sem OES_standard_derivatives");
      const progs = {
        line: program(gl, LINE_VS, LINE_FS), face: program(gl, FACE_VS, FACE_FS), road: program(gl, ROAD_VS, ROAD_FS),
        model: program(gl, MODEL_VS, MODEL_FS), agent: program(gl, AGENT_VS, AGENT_FS), photo: program(gl, PHOTO_VS, PHOTO_FS),
      };
      // Imagem do dia: carrega em paralelo; se não chegar a tempo, a volta segue de noite.
      const tex = gl.createTexture();
      let texReady = false;
      const photo = new Image();
      photo.onload = () => {
        if (!alive) return;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photo);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
          gl.texParameteri(gl.TEXTURE_2D, k, v);
        texReady = true;
      };
      photo.src = DIA;
      const upload = (data: Float32Array, usage: number) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, usage);
        return b;
      };
      const bufs = {
        line: upload(geo.lines, gl.STATIC_DRAW), face: upload(geo.faces, gl.STATIC_DRAW), road: upload(geo.ribbons, gl.STATIC_DRAW),
        agent: upload(verts, gl.DYNAMIC_DRAW), quad: upload(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW), mLine: upload(mLines, gl.DYNAMIC_DRAW), mTri: upload(mTris, gl.DYNAMIC_DRAW),
      };
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // cores pré-multiplicadas
      gl.polygonOffset(1, 1); // faces um pouco atrás: as arestas por cima delas sempre aparecem

      // Pixel ratio limitado (O4); o modo leve baixa para 1. A tela amplia o canvas só em múltiplo inteiro (CSS pixelated):
      // a linha fica com 2 px de largura, mas nunca borrada.
      let maxDpr = budget.dpr, dpr = 1, light = false;
      let W = 1, H = 1;
      const resize = () => {
        const dev = devicePixelRatio || 1;
        dpr = dev / Math.ceil(dev / maxDpr - 1e-6);
        W = el.clientWidth;
        H = el.clientHeight;
        el.width = Math.round(W * dpr);
        el.height = Math.round(H * dpr);
      };

      const uniforms = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
      const uni = (p: WebGLProgram, name: string) => {
        const m = uniforms.get(p) ?? uniforms.set(p, new Map()).get(p)!;
        if (!m.has(name)) m.set(name, gl.getUniformLocation(p, name));
        return m.get(name)!;
      };
      /** Liga o programa e os atributos (nome, floats, deslocamento) do buffer; devolve como desligá-los. */
      const bind = (p: WebGLProgram, b: WebGLBuffer | null, attrs: [string, number, number][], stride: number, m?: Float32Array) => {
        gl.useProgram(p);
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        const locs = attrs.map(([name, n, off]) => {
          const l = gl.getAttribLocation(p, name);
          gl.enableVertexAttribArray(l);
          gl.vertexAttribPointer(l, n, gl.FLOAT, false, stride * 4, off * 4);
          return l;
        });
        if (m) gl.uniformMatrix4fv(uni(p, "m"), false, m);
        return () => locs.forEach((l) => gl.disableVertexAttribArray(l));
      };

      const orbit: Cam = { ...TOPO };
      const view = { mix: 0 };
      let cam: Cam = { ...TOPO };
      let chase: Cam = { ...TOPO };
      const heroDir = [1, 0];
      let phase: "aerial" | "street" | number = "aerial";
      let day = false; // os 2 s de dia
      const win = { r: 0 }; // abertura da janela oval do dia (0 fechada, 1 aberta)
      const setDay = (on: boolean) => {
        day = on && texReady;
        box.current?.toggleAttribute("data-day", day);
      };
      const text: Record<string, string> = {};
      const put = (k: keyof typeof hud.current, v: string) => {
        if (text[k] !== v && hud.current[k]) hud.current[k]!.textContent = text[k] = v;
      };

      const draw = () => {
        const m = viewProjection(cam, W / H || 1, cam.fov);
        const az = (cam.az * Math.PI) / 180, flat = cam.dist * Math.cos((cam.el * Math.PI) / 180);
        const [nl, nt] = modelVertices(net, agents, [cam.tx + flat * Math.sin(az), cam.ty - flat * Math.cos(az)], mLines, mTris);

        gl.viewport(0, 0, el.width, el.height);
        gl.clearColor(NIGHT_RGB[0], NIGHT_RGB[1], NIGHT_RGB[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.BLEND);
        let off = bind(progs.road, bufs.road, [["r", 4, 0], ["s", 1, 4]], 5, m);
        gl.drawArrays(gl.TRIANGLES, 0, geo.ribbons.length / 5); // chão, sem profundidade: o resto cobre
        off();

        // Arestas e modelos primeiro; as fachadas translúcidas vêm depois e apagam o que fica atrás delas (raio-x).
        const lines = (upload: boolean) => {
          off = bind(progs.line, bufs.line, [["p", 4, 0]], 4, m);
          gl.uniform1f(uni(progs.line, "maxH"), Math.min(geo.maxH, 60));
          gl.drawArrays(gl.LINES, 0, geo.lines.length / 4);
          off();
          off = bind(progs.model, bufs.mLine, [["p", 4, 0]], 4, m);
          if (upload) gl.bufferSubData(gl.ARRAY_BUFFER, 0, mLines.subarray(0, nl * 4));
          gl.uniform1f(uni(progs.model, "tri"), 0);
          gl.drawArrays(gl.LINES, 0, nl);
          off();
        };
        gl.enable(gl.DEPTH_TEST);
        lines(true);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        off = bind(progs.model, bufs.mTri, [["p", 4, 0]], 4, m);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, mTris.subarray(0, nt * 4));
        gl.uniform1f(uni(progs.model, "tri"), 1);
        gl.drawArrays(gl.TRIANGLES, 0, nt);
        off();
        gl.depthMask(false);
        off = bind(progs.face, bufs.face, [["p", 4, 0], ["u", 1, 4]], 5, m);
        gl.drawArrays(gl.TRIANGLES, 0, geo.faces.length / 5);
        off();
        gl.disable(gl.POLYGON_OFFSET_FILL);

        if (day && win.r > 0) {
          // Janela do dia: a imagem no oval, e as linhas da cena de novo por cima dela.
          gl.disable(gl.DEPTH_TEST);
          off = bind(progs.photo, bufs.quad, [["q", 2, 0]], 2);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.uniform1i(uni(progs.photo, "img"), 0);
          const a = W / H || 1, ia = 16 / 9;
          gl.uniform2f(uni(progs.photo, "k"), a > ia ? 1 : a / ia, a > ia ? ia / a : 1);
          gl.uniform3f(uni(progs.photo, "e"), Math.min(0.92, 0.56 * Math.max(1, ia / a)) * win.r, 0.64 * win.r, 0.04);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          off();
          gl.enable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL); // mesma profundidade da primeira passada
          lines(false);
          gl.depthFunc(gl.LESS);
        }

        off = bind(progs.agent, bufs.agent, [["g", 3, 0]], 3, m);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
        gl.uniform1f(uni(progs.agent, "dpr"), dpr);
        gl.drawArrays(gl.POINTS, 0, verts.length / 3); // luzes dos veículos e pessoas, vistas do alto
        off();
        gl.depthMask(true);
        gl.disable(gl.DEPTH_TEST);

        // Nomes dos marcos presos ao ponto do OSM, acima do prédio.
        marcos.forEach(([x, y], i) => {
          const n = tags.current[i];
          if (!n) return;
          const p = project(m, x, y, geo.markH[i] + 6);
          const on = p !== null && p[0] > -0.05 && p[0] < 1.05 && p[1] > 0 && p[1] < 1.05 && p[2] < 3800;
          n.style.opacity = on ? (phase === i ? "1" : "0.8") : "0";
          if (on) n.style.transform = `translate3d(${(p[0] * W).toFixed(1)}px,${(p[1] * H).toFixed(1)}px,0)`;
          n.toggleAttribute("data-active", phase === i);
        });
        rows.current.forEach((n, i) => n?.toggleAttribute("data-on", phase === i));
        const [lat, lon] = toLatLon(city, geo.size, cam.tx, cam.ty);
        put("coords", `${Math.abs(lat).toFixed(4)} S  ${Math.abs(lon).toFixed(4)} W`);
        put("cap", day ? `${AVENIDA.name}. ${labels.illus}.` : phase === "street" ? `${AVENIDA.name}. ${Math.round(hero.u * 3.6)} km/h.`
          : phase === "aerial" ? `${labels.aerial}. Campo Grande.` : `${MARCOS[phase].name}.`);
        put("fov", cam.fov.toFixed(1));
        put("hdg", String(Math.round((((cam.az % 360) + 360) % 360))).padStart(3, "0"));
        put("rng", String(Math.round(cam.dist)));
      };

      // A imagem do dia (16:9, feita com o campo RUA.fov) cobre a tela como object-fit: cover; o campo da câmera segue o corte.
      const fit = () => (360 / Math.PI) * Math.atan(Math.tan((RUA.fov * Math.PI) / 360) * Math.min(1, (16 / 9) * (H / W)));
      /** Câmera atrás do ônibus, com a direção suavizada (na esquina a rua muda de rumo num ponto só). */
      const follow = (dt: number) => {
        const [bx, by, hx, hy] = agentPose(net, hero);
        const k = Math.min(1, dt * 2.5);
        heroDir[0] += (hx - heroDir[0]) * k;
        heroDir[1] += (hy - heroDir[1]) * k;
        const l = Math.hypot(heroDir[0], heroDir[1]) || 1;
        const dx = heroDir[0] / l, dy = heroDir[1] / l;
        chase = { tx: bx + dx * RUA.ahead, ty: by + dy * RUA.ahead, az: (Math.atan2(-dx, dy) * 180) / Math.PI, el: RUA.el, dist: RUA.dist, fov: fit() };
      };
      const snapHero = () => { const [, , hx, hy] = agentPose(net, hero); heroDir[0] = hx; heroDir[1] = hy; follow(0); };

      resize();
      snapHero();
      draw();
      setReady(true);
      window.addEventListener("resize", resize);

      // Laço no ticker do GSAP (o mesmo do passeio). FPS medido a cada 0,5 s.
      let frames = 0, since = performance.now(), slow = 0;
      const tick = (_time: number, deltaTime: number) => {
        if (document.hidden) return;
        const dt = Math.min(deltaTime / 1000, 0.1);
        stepAgents(net, agents, dt);
        agentVertices(net, agents, verts);
        follow(dt);
        cam = view.mix > 0 ? blend(orbit, chase, view.mix) : orbit;
        draw();
        frames++;
        const now = performance.now();
        if (now - since < 500) return;
        const fps = (frames * 1000) / (now - since);
        frames = 0;
        since = now;
        put("fps", String(Math.round(fps)));
        // Modo leve (O5): 2 s seguidos abaixo de 30 FPS → pixel ratio 1 e metade dos agentes.
        slow = fps < 30 ? slow + 1 : 0;
        if (!light && slow >= 4) {
          light = true;
          maxDpr = 1;
          resize();
          agents = agents.filter((a, i) => a === hero || i % 2 === 0);
          verts = agentVertices(net, agents);
          count();
        }
      };
      gsap.ticker.add(tick);

      // Passeio em volta contínua: do alto até a avenida, mergulho atrás do ônibus, subida e visita aos marcos.
      const volta = () => {
        placeHero();
        hero.v = 0; // o ônibus espera no ponto até a câmera pousar atrás dele: o quadro do dia é sempre o mesmo
        snapHero();
        const t = gsap.timeline({ onComplete: volta }); // nova a cada volta: as partidas são lidas da câmera de agora
        t.call(() => { phase = "aerial"; view.mix = 0; });
        t.fromTo(orbit, { ...TOPO }, { ...chase, el: 35, dist: 700, fov: 40, duration: 4.5, ease: "power2.inOut" });
        t.to(view, { mix: 1, duration: 3.5, ease: "power2.inOut", onStart: () => { phase = "street"; } });
        t.call(() => setDay(true));
        t.fromTo(win, { r: 0 }, { r: 1, duration: 0.35, ease: "power2.out" }); // a janela abre do centro
        t.to({}, { duration: DAY_MS / 1000 - 0.35 });
        t.to(win, { r: 0, duration: 0.3, ease: "power2.in" });
        t.call(() => { setDay(false); hero.v = 9; });
        t.to({}, { duration: 9 });
        t.call(() => { Object.assign(orbit, cam); view.mix = 0; phase = "aerial"; });
        let az = chase.az;
        marcos.forEach(([x, y], i) => {
          t.to(orbit, { tx: x, ty: y, az: (az += 50), el: 28, dist: 330, fov: 40, duration: 3.5, ease: "power2.inOut" });
          t.call(() => { phase = i; });
          t.to(orbit, { az: (az += 18), duration: 2.6, ease: "none" });
          t.call(() => { phase = "aerial"; });
        });
        t.to(orbit, { ...TOPO, az: TOPO.az + 360 * Math.round((az - TOPO.az) / 360), duration: 4.5, ease: "power2.inOut" });
        tl = t;
      };
      volta();

      cleanupGl = () => {
        gsap.ticker.remove(tick);
        window.removeEventListener("resize", resize);
        Object.values(bufs).forEach((b) => gl.deleteBuffer(b));
        Object.values(progs).forEach((p) => gl.deleteProgram(p));
        gl.deleteTexture(tex);
        gl.getExtension("WEBGL_lose_context")?.loseContext(); // O8
      };
    })().catch(() => {}); // falha de rede ou shader: o pôster fica

    return () => {
      alive = false;
      clearInterval(ticking);
      tl?.kill();
      cleanupGl();
    };
  }, [src, labels.vehicles, labels.people, labels.aerial, labels.illus]);

  return (
    <div className="cidade" ref={box}>
      <style>{CSS}</style>
      <canvas ref={canvas} className="cidade-canvas" role="img" aria-label={labels.aria} data-ready={ready || undefined} />
      <div className="cidade-marcos" aria-hidden="true">
        {MARCOS.map((m, i) => (
          <span key={m.osm} className="cidade-marco" ref={(n) => { tags.current[i] = n; }}><span>{m.name}</span></span>
        ))}
      </div>
      {/* Etiqueta da janela do dia, no alto do oval (centro 0,04 e raio 0,64 da tela: 16% do topo). */}
      <p className="cidade-tag" aria-hidden="true">{AVENIDA.name}<span>{labels.illus}</span></p>
      {/* HUD no molde do vídeo: cantoneiras, setor e hora no alto, marcos, legenda e câmera embaixo. */}
      <div className="cidade-hud" aria-hidden="true">
        <i className="c tl" /><i className="c tr" /><i className="c bl" /><i className="c br" />
        <div className="h-tl"><small>{labels.sector} · Cariacica ES</small><b>Campo Grande</b><span ref={(n) => { hud.current.coords = n; }} /></div>
        <div className="h-tr"><small>{labels.time} · BRT</small><b ref={(n) => { hud.current.time = n; }} />
          <span>{labels.fps} <span ref={(n) => { hud.current.fps = n; }}>—</span></span>
          <span>{labels.sim} · <span ref={(n) => { hud.current.sim = n; }} /></span></div>
        <ol className="h-bl"><li>{labels.landmarks}</li>
          {MARCOS.map((m, i) => (
            <li key={m.osm} ref={(n) => { rows.current[i] = n; }}><span>S{i + 1}</span><span>{m.name}</span><em /></li>
          ))}
        </ol>
        <p className="h-cap"><span>RX</span> <span ref={(n) => { hud.current.cap = n; }} /></p>
        <dl className="h-br">
          <div><dt>FOV</dt><dd ref={(n) => { hud.current.fov = n; }} /></div>
          <div><dt>HDG</dt><dd ref={(n) => { hud.current.hdg = n; }} /></div>
          <div><dt>RNG</dt><dd ref={(n) => { hud.current.rng = n; }} /></div>
        </dl>
      </div>
      {/* Atribuição exigida pelas fontes (ODbL e CC BY 4.0), lista em docs.overturemaps.org/attribution (2026-12-18). */}
      <p className="cidade-credit">
        © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>
        {" · "}<a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noreferrer">Overture Maps</a> (Google Open Buildings, Microsoft)
      </p>
    </div>
  );
}

const CSS = `
.cidade{position:absolute;inset:0;overflow:hidden}
.cidade-canvas{position:absolute;inset:0;width:100%;height:100%;opacity:0;image-rendering:pixelated}
.cidade-canvas[data-ready]{opacity:1}
.cidade-marcos{position:absolute;inset:0;pointer-events:none}
.cidade-marco{position:absolute;left:0;top:0;opacity:0;will-change:transform}
.cidade-marco>span{display:block;transform:translate(-50%,calc(-100% - 8px));white-space:nowrap;padding:1px 4px;background:#0b0c0f;border-left:1px solid #ff4d4f;
  font:500 9px/1.3 var(--font-mono),monospace;letter-spacing:.12em;text-transform:uppercase;color:rgb(243 243 243 / .8)}
.cidade-marco[data-active]>span{color:#ff4d4f}
/* Contraste por fundo sólido no near-black do site, sem blur nem transparência (DNA §2; Playbook WebGL M5). */
.cidade-tag,.cidade-hud{font:500 10px/1.35 var(--font-mono),monospace;letter-spacing:.12em;text-transform:uppercase;color:#f3f3f3;font-variant-numeric:tabular-nums;pointer-events:none}
.cidade-tag{position:absolute;left:50%;top:16%;transform:translate(-50%,calc(-100% - 6px));margin:0;display:none;gap:2px;padding:3px 6px;background:#0b0c0f;border:1px solid #ff4d4f;white-space:nowrap}
.cidade-tag span{color:rgb(243 243 243 / .55);font-size:9px}
.cidade[data-day] .cidade-tag{display:grid}
.cidade-hud{position:absolute;inset:calc(var(--pad,16px) + 112px) var(--pad,16px) calc(var(--pad,16px) + 52px)}
.cidade-hud .c{position:absolute;width:14px;height:14px;border:0 solid rgb(243 243 243 / .5)}
.cidade-hud .tl{left:0;top:0;border-width:1px 0 0 1px}.cidade-hud .tr{right:0;top:0;border-width:1px 1px 0 0}
.cidade-hud .bl{left:0;bottom:0;border-width:0 0 1px 1px}.cidade-hud .br{right:0;bottom:0;border-width:0 1px 1px 0}
.cidade-hud small,.cidade-hud b,.cidade-hud span,.cidade-hud li,.cidade-hud dt,.cidade-hud dd{background:#0b0c0f;padding:1px 4px;width:fit-content}
.cidade-hud small{font-size:9px;color:rgb(243 243 243 / .55)}
.cidade-hud b{font-weight:500;font-size:20px;letter-spacing:.06em;line-height:1.15}
.h-tl,.h-tr{position:absolute;top:12px;display:grid;gap:2px}
.h-tl{left:14px}.h-tr{right:14px;justify-items:end}
.h-tr>span:last-child{color:#ff4d4f}
.h-bl{position:absolute;left:14px;bottom:12px;margin:0;padding:0;list-style:none;display:grid;gap:1px}
.h-bl li{display:grid;grid-template-columns:22px 1fr 34px;gap:8px;color:rgb(243 243 243 / .6);font-size:9px}
.h-bl li:first-child{display:block;color:rgb(243 243 243 / .55);margin-bottom:3px}
.h-bl li span{padding:0;background:none}
.h-bl li[data-on]{color:#f3f3f3;box-shadow:inset 1px 0 #ff4d4f}
.h-bl em{font-style:normal;color:rgb(243 243 243 / .45)}.h-bl em::after{content:"PEND"}
.h-bl li[data-on] em{color:#ff4d4f}.h-bl li[data-on] em::after{content:"SCAN"}
.h-cap{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);margin:0;white-space:nowrap;text-transform:none;letter-spacing:.04em;font-size:11px}
.h-cap span:first-child{color:#ff4d4f}
.h-br{position:absolute;right:14px;bottom:12px;margin:0;display:flex;gap:12px}
.h-br div{display:grid;justify-items:end;gap:1px}
.h-br dt{font-size:9px;color:rgb(243 243 243 / .55)}.h-br dd{margin:0;font-size:14px}
.cidade-credit{position:absolute;right:var(--pad,16px);bottom:calc(var(--pad,16px) + 28px);margin:0;padding:1px 4px;background:#0b0c0f;width:fit-content;max-width:calc(100% - 2 * var(--pad,16px));text-align:right;font:500 10px/1.4 var(--font-mono),monospace;color:rgb(243 243 243 / .6)}
.cidade-credit a{color:inherit;text-decoration:none;pointer-events:auto}
@media (max-width:720px){.cidade-hud{inset:calc(var(--pad,16px) + 96px) var(--pad,16px) 132px}.h-bl,.h-br,.h-tr>span{display:none}.h-cap{max-width:100%;overflow:hidden;text-overflow:ellipsis}.cidade-credit{bottom:72px}}
`;
