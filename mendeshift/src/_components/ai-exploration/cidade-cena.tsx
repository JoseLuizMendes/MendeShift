"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";

import {
  agentPose, agentVertices, cidadeGeometry, decodeCidade, modelCapacity, modelVertices, nearestOnNet, project, rede, ROAD_WIDTH, ROOF,
  spawnAgents, stepAgents, toLatLon, toMeters, viewProjection, type Agente, type Orbita,
} from "@/lib/cidade";

/**
 * Cena 3D de Campo Grande, Cariacica (sala AI Exploration), em WebGL próprio, sem Three.js.
 * Molde: o vídeo de referência que o Zeca mandou em 2026-12-18. Cidade em raio-x de linha clara com brilho, janelas
 * acesas, chão com grade, câmera que desce à rua, voo rasante, mapa térmico das vias, anel de varredura nos marcos e
 * HUD de varredura. Abertura: a pergunta, a rota se desenha e os prédios sobem do chão em onda. Uma vez por volta, o
 * lugar de dia por 2 s em tela cheia, no mesmo enquadramento, com entrada e saída em blocos, faixas e separação RGB e as
 * linhas do 3D por cima. Acento no vermelho do site, não no laranja do vídeo (Zeca, 2026-12-18).
 * Pós-processamento (plano aprovado pelo Zeca, 2026-12-18): brilho em 1/4 da resolução somado por cima da cena nítida
 * (as linhas continuam com borda de 1 px), grão e vinheta. Sem desfoque de profundidade nem rastro: o pedido anterior de
 * "nada borrado" vale para o conteúdo. A cena anima sem parar, então o laço passa pelo teto do Playbook WebGL §4.1 e para
 * com a aba oculta; o modo leve (O5) entra se o quadro cair abaixo de 30 FPS.
 * Só é montada no slide ativo, por import dinâmico (O2); o pôster cobre carga, falha e movimento reduzido.
 */

export type CidadeLabels = {
  sector: string; time: string; fps: string; aria: string; landmarks: string; sim: string; vehicles: string; people: string;
  aerial: string; illus: string; intro: string; buildings: string; roads: string; heat: string; low: string;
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
// Começo e fim de cada volta do passeio: o recorte todo (~3 × 2 km) visto do alto.
const TOPO: Cam = { tx: 0, ty: 0, az: -15, el: 58, dist: 3200, fov: 40 };
// Câmera atrás do ônibus: alvo 20 m à frente dele, olho a ~6 m do chão.
const RUA = { ahead: 20, el: 9, dist: 40, fov: 52 };
// Celular x computador. [ESTIMATIVA] faces dos maiores prédios + chão (sem calçada no celular) + modelos, dentro do teto
// do Playbook §4.1 (100 mil triângulos no computador, 50 mil no celular); os demais prédios entram só em linha.
const BUDGET = {
  coarse: { faces: 1800, lines: 6000, sidewalks: false, cars: 160, people: 320, dpr: 1.5 },
  fine: { faces: 4500, lines: Infinity, sidewalks: true, cars: 400, people: 900, dpr: 2 },
};
// Uma vez por volta, com a câmera parada atrás do ônibus, o lugar aparece de dia por 2 s e volta à noite (o vídeo de
// referência faz assim): imagem gerada por IA (Nano Banana, Google Flow, 2026-12-18) a partir deste mesmo quadro.
const DAY_MS = 2000;
const DIA = "/cidade/dia-expedito-garcia.webp";
const NIGHT_RGB = [0.043, 0.047, 0.059]; // #0b0c0f

const FOG = "float fog(float w){ return clamp(1.0 - w / 5600.0, 0.12, 1.0); }";
const vec3 = (c: number[]) => `vec3(${c.map((v) => v.toFixed(3)).join(", ")})`;
const BG = `const vec3 BG = ${vec3(NIGHT_RGB)};`;
const ACC = "const vec3 ACC = vec3(1.0, 0.302, 0.31);"; // #ff4d4f, o acento único do site
const HASH = "float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }";
// Abertura: os prédios sobem do chão numa onda que sai do ponto `gro` com raio `grow` (m); o contorno no chão chega antes.
const GROW = `uniform float grow; uniform vec2 gro;
float rise(vec2 p){ float k = clamp((grow - length(p - gro)) / 260.0, 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
float shown(vec2 p, float lead){ return clamp((grow + lead - length(p - gro)) / 220.0, 0.0, 1.0); }
// Com a câmera baixa, milhares de arestas longe caem no mesmo pixel: somem antes de virar uma faixa branca no horizonte.
uniform float alt; float dense(float w){ return 1.0 - 0.92 * smoothstep(5.0, 22.0, w / max(alt, 30.0)); }`;

// Arestas dos prédios: mais claras no alto; as dos marcos no acento. No mapa térmico apagam e as ruas assumem.
const LINE_VS = `${FOG} ${GROW}
attribute vec4 p; uniform mat4 m; uniform float maxH; uniform float heat; varying float a; varying float f;
void main(){ gl_Position = m * vec4(p.xy, p.z * rise(p.xy), 1.0); f = p.w;
  float f2 = fog(gl_Position.w) * dense(gl_Position.w);
  a = (0.32 + 0.68 * p.z / maxH) * f2 * shown(p.xy, 420.0) * (1.0 - 0.7 * heat); }`;
const LINE_FS = `precision mediump float; ${ACC} varying float a; varying float f;
void main(){ float o = min(1.0, a * (1.0 + 1.2 * f)); gl_FragColor = vec4(mix(vec3(0.96, 0.97, 1.0), ACC, f) * o, o); }`;
// Fachadas em raio-x: preenchimento quase preto translúcido (as arestas de trás aparecem, mais apagadas), grade de
// andares (3 m) e colunas (2,6 m) em linha de 1 px e algumas janelas acesas; marcos no acento.
const FACE_VS = `${GROW}
attribute vec4 p; attribute float u; uniform mat4 m;
varying float z; varying float sh; varying float fl; varying float d; varying float uu;
varying float dn;
void main(){ gl_Position = m * vec4(p.xy, p.z * rise(p.xy), 1.0); fl = step(1.5, p.w); sh = p.w - 2.0 * fl; z = p.z; uu = u; d = gl_Position.w; dn = dense(d); }`;
const HALF = ROAD_WIDTH.map((w) => (w / 2).toFixed(2)); // meia largura do asfalto, para o shader
const HIGHP = "#extension GL_OES_standard_derivatives : enable\nprecision highp float;";
// Detalhe (grade, faixa) só enquanto cabe em pixels: com fwidth, some antes de serrilhar ou tremer.
const FACE_FS = `${HIGHP}
${BG} ${ACC} ${FOG} ${HASH}
uniform float heat; varying float z; varying float sh; varying float fl; varying float d; varying float uu; varying float dn;
void main(){
  float f = fog(d), g = 0.0, lit = 0.0;
  if (uu > ${ROOF + 1}.0 && gl_FrontFacing) {
    vec2 q = vec2(uu / 2.6, z / 3.0), w = fwidth(q);
    vec2 e = 1.0 - smoothstep(vec2(0.0), w, min(fract(q), 1.0 - fract(q))); // 1 na linha, ~1 px de largura
    float vis = 1.0 - smoothstep(0.15, 0.45, max(w.x * 2.6, w.y * 3.0));
    g = max(e.x, e.y * 1.2) * vis * 0.55 * f * dn;
    lit = step(0.93, hash(floor(q))) * smoothstep(0.012, 0.03, max(w.x, w.y)) // só janela pequena na tela: perto, vira borrão
      * step(0.12, fract(q.x)) * step(fract(q.x), 0.88) * step(0.2, fract(q.y)) * step(fract(q.y), 0.8)
      * max(vis, 0.35) * f * dn * (1.0 - heat);
  }
  vec3 fill = mix(BG, vec3(0.035, 0.038, 0.047) * (0.8 + 0.4 * sh) + ACC * 0.07 * fl, f);
  fill += mix(vec3(1.0, 0.86, 0.7), ACC, fl) * 0.75 * lit;
  float a = max(0.55, lit);
  vec3 grid = mix(vec3(0.62, 0.66, 0.74), ACC, fl);
  gl_FragColor = vec4(grid * g + fill * a * (1.0 - g), g + a * (1.0 - g)); // alfa pré-multiplicado
}`;
// Chão numa passada só, opaco: terreno com grade de 50 m; calçada com meio-fio; asfalto com eixo duplo nas principais e
// tracejado nas terciárias; dois trilhos na ferrovia. A ordem do buffer resolve o que cobre o quê. No mapa térmico
// (heat) as vias acendem pela classe; o anel de varredura (ring: x, y, raio do pulso, liga) marca o marco da vez.
const ROAD_VS = `
attribute vec4 r; attribute float s; uniform mat4 m; varying float ac; varying float cls; varying float walk; varying float al; varying float d; varying vec2 wp;
void main(){ gl_Position = m * vec4(r.xy, 0.0, 1.0); walk = step(9.5, r.w); cls = r.w - 10.0 * walk; ac = r.z; al = s; d = gl_Position.w; wp = r.xy; }`;
const ROAD_FS = `${HIGHP}
${BG} ${ACC} ${FOG} ${GROW}
uniform float heat; uniform vec4 ring;
varying float ac; varying float cls; varying float walk; varying float al; varying float d; varying vec2 wp;
float hw(float c){ return c < 0.5 ? ${HALF[0]} : c < 1.5 ? ${HALF[1]} : c < 2.5 ? ${HALF[2]} : c < 3.5 ? ${HALF[3]} : 0.5; }
// Linha nítida de meia largura w (m): no mínimo ~1 px, com borda de 1 px.
float line(float x, float w){ float px = fwidth(x); w = max(w, px * 0.6); return 1.0 - smoothstep(w, w + px, abs(x)); }
void main(){
  float a = abs(ac);
  vec3 c;
  if (cls < -0.5) { // terreno: o fundo, com grade fina de 50 m enquanto cabe em pixels
    vec2 q = wp / 50.0, w = fwidth(q);
    vec2 e = 1.0 - smoothstep(vec2(0.0), w, min(fract(q), 1.0 - fract(q)));
    c = BG + vec3(0.035, 0.038, 0.05) * max(e.x, e.y) * (1.0 - smoothstep(0.08, 0.3, max(w.x, w.y)));
  }
  else if (walk > 0.5) c = vec3(0.066, 0.07, 0.078) + vec3(0.12) * line(a - hw(cls), 0.08); // calçada e meio-fio
  else if (cls > 3.5) c = mix(vec3(0.055, 0.057, 0.062), vec3(0.62), line(a - 0.5, 0.04)); // lastro e trilhos
  else {
    c = vec3(0.05, 0.053, 0.062) + vec3(0.03, 0.033, 0.04) * (1.0 - smoothstep(0.0, hw(cls), a)); // centro mais claro
    if (cls < 1.5) c = mix(c, vec3(0.55, 0.58, 0.66), line(a - 0.15, 0.06)); // eixo duplo
    else if (cls < 2.5) c = mix(c, vec3(0.7), line(a, 0.06) * mix(step(fract(al / 9.0), 0.5), 0.5, smoothstep(1.0, 3.0, fwidth(al))));
    c = mix(c, vec3(1.0, 0.9, 0.8) * (cls < 0.5 ? 1.0 : cls < 1.5 ? 0.75 : cls < 2.5 ? 0.5 : 0.28), heat * (1.0 - 0.6 * smoothstep(0.0, hw(cls), a)));
  }
  if (ring.w > 0.0) {
    vec2 v = wp - ring.xy; float r = length(v), ang = atan(v.y, v.x) * 9.5493; // 60 traços na volta
    float k = line(r - 60.0, 0.5) + line(r - 95.0, 1.6) * step(fract(ang), 0.45) + line(r - ring.z, 0.8) * (1.0 - ring.z / 220.0);
    c = mix(c, ACC, min(1.0, k) * ring.w);
  }
  gl_FragColor = vec4(mix(BG, c, fog(d) * shown(wp, 640.0)), 1.0); }`;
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
// Rota do ônibus (x, y, z, metros ao longo): se desenha até `draw`, com a ponta mais acesa.
const ROUTE_VS = "attribute vec4 p; uniform mat4 m; varying float s; void main(){ gl_Position = m * vec4(p.xyz, 1.0); s = p.w; }";
const ROUTE_FS = `precision mediump float; ${ACC} uniform float draw; uniform float glow; varying float s;
void main(){ if (s > draw) discard; float head = smoothstep(draw - 160.0, draw, s);
  float o = min(1.0, glow + head); gl_FragColor = vec4(min(ACC * (glow + 1.6 * head), 1.0), o); }`;

// Pós-processamento: quadro inteiro em tela cheia (uv 0..1).
const POST_VS = "attribute vec2 q; varying vec2 uv; void main(){ uv = q * 0.5 + 0.5; gl_Position = vec4(q, 0.0, 1.0); }";
// Brilho: média 4 × 4 da cena (4 amostras bilineares) acima de um limiar, em 1/4 da resolução.
const BRIGHT_FS = `precision mediump float; uniform sampler2D t; uniform vec2 px; varying vec2 uv;
void main(){
  vec3 c = (texture2D(t, uv + px * vec2(-1.0, -1.0)).rgb + texture2D(t, uv + px * vec2(1.0, -1.0)).rgb
    + texture2D(t, uv + px * vec2(-1.0, 1.0)).rgb + texture2D(t, uv + px * vec2(1.0, 1.0)).rgb) * 0.25;
  gl_FragColor = vec4(max(c - 0.08, 0.0) * 1.7, 1.0); }`;
// Gaussiana separável de 9 amostras em 5 leituras bilineares.
const BLUR_FS = `precision mediump float; uniform sampler2D t; uniform vec2 dir; varying vec2 uv;
void main(){ vec3 c = texture2D(t, uv).rgb * 0.227;
  c += (texture2D(t, uv + dir * 1.385).rgb + texture2D(t, uv - dir * 1.385).rgb) * 0.316;
  c += (texture2D(t, uv + dir * 3.231).rgb + texture2D(t, uv - dir * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(c, 1.0); }`;
// Composição: cena nítida + brilho; mapa térmico (rampa de luminância no acento); o dia (img, cortado como object-fit:
// cover por k) entra e sai em blocos de 28 px com faixas deslocadas e separação RGB (glitch), com as linhas da cena por
// cima (over); vinheta e grão.
const COMPOSE_FS = `precision highp float; ${ACC} ${HASH}
uniform sampler2D scene; uniform sampler2D bloom; uniform sampler2D img;
uniform vec2 res; uniform vec2 k; uniform float time; uniform float dayT; uniform float glitch; uniform float over; uniform float heat; uniform float imgOn;
varying vec2 uv;
vec3 ramp(float x){
  vec3 c = mix(vec3(0.05, 0.02, 0.09), ACC * 0.85, smoothstep(0.02, 0.35, x));
  c = mix(c, vec3(1.0, 0.62, 0.32), smoothstep(0.35, 0.7, x));
  return mix(c, vec3(1.0, 0.96, 0.82), smoothstep(0.7, 1.0, x)); }
void main(){
  vec2 px = uv * res;
  float row = floor(uv.y * 54.0), tick = floor(time * 20.0);
  float band = step(1.0 - 0.35 * glitch, hash(vec2(row, tick))) * (hash(vec2(row, tick + 3.0)) - 0.5) * 0.16 * glitch;
  vec2 u = vec2(uv.x + band, uv.y);
  float ca = glitch * 0.007;
  vec3 s = vec3(texture2D(scene, u + vec2(ca, 0.0)).r, texture2D(scene, u).g, texture2D(scene, u - vec2(ca, 0.0)).b);
  vec3 b = texture2D(bloom, u).rgb;
  vec3 c = s + b * 1.15;
  if (heat > 0.0) c = mix(c, ramp(dot(s + b * 1.4, vec3(0.3, 0.59, 0.11)) * 1.3), heat);
  if (imgOn > 0.5) {
    vec2 cell = floor(px / 28.0);
    float h = hash(cell), on = step(h, dayT * 1.3 - 0.1), edge = on * (1.0 - step(h, dayT * 1.3 - 0.3)); // em dayT 1, nada pixelado
    vec2 p = 0.5 + (u - 0.5) * k;
    p = mix(p, (floor(p * vec2(64.0, 36.0)) + 0.5) / vec2(64.0, 36.0), edge); // blocos da borda do avanço, pixelados
    vec3 ph = vec3(texture2D(img, vec2(p.x + ca, 1.0 - p.y)).r, texture2D(img, vec2(p.x, 1.0 - p.y)).g, texture2D(img, vec2(p.x - ca, 1.0 - p.y)).b);
    float l = max(s.r, max(s.g, s.b));
    vec3 day = ph + (s + b * 0.6) * over * smoothstep(0.25, 0.75, l);
    c = mix(c, day, on);
  }
  vec2 d = uv - 0.5;
  c *= 1.0 - dot(d, d) * 0.85;
  c += (hash(px + fract(time * 7.13) * 91.0) - 0.5) * 0.04;
  gl_FragColor = vec4(c, 1.0); }`;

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

type HudKey = "coords" | "fps" | "time" | "sim" | "cap" | "fov" | "hdg" | "rng" | "alt" | "top" | "loop";

export default function CidadeCena({ src, labels }: { src: string; labels: CidadeLabels }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hud = useRef<Partial<Record<HudKey | "altMark" | "bar", HTMLElement | null>>>({});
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
      const gl = el.getContext("webgl", { antialias: false, alpha: false, depth: false, powerPreference: "low-power" });
      if (!gl) return; // sem WebGL: o pôster fica (O9)
      const buf = await fetch(src).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)));
      if (!alive) return;
      const city = decodeCidade(buf);
      const budget = matchMedia("(pointer: coarse)").matches ? BUDGET.coarse : BUDGET.fine;
      const size = cidadeGeometry({ ...city, buildings: [], roads: [] }).size;
      const marcos = MARCOS.map((m) => toMeters(city, size, m.lat, m.lon));
      const geo = cidadeGeometry(city, budget.faces, marcos, { maxLines: budget.lines, sidewalks: budget.sidewalks });
      const net = rede(city);

      // O ônibus da câmera: na avenida, sempre pela rua mais reta.
      const [heroPath, heroS] = nearestOnNet(net, ...toMeters(city, size, AVENIDA.lat, AVENIDA.lon), 1);
      if (heroPath < 0) throw new Error("avenida fora do recorte");
      const hero: Agente = { car: true, t: 1, path: heroPath, s: heroS, dir: 1, v: 9, u: 9, o: 0, straight: true };
      const placeHero = () => Object.assign(hero, { path: heroPath, s: heroS, dir: heroS < net.paths[heroPath].len / 2 ? 1 : -1 });
      placeHero();
      // Rota do ônibus: 2,4 km pela rua mais reta, um ponto a cada 10 m (x, y, z, metros ao longo).
      const route = new Float32Array(241 * 4);
      { const ghost = { ...hero };
        for (let i = 0; i <= 240; i++) {
          const [x, y] = agentPose(net, ghost);
          route.set([x, y, 1.2, i * 10], i * 4);
          ghost.u = ghost.v = 10;
          stepAgents(net, [ghost], 1);
        } }
      const routeAt = (m: number) => { const i = Math.min(240, Math.max(1, Math.round(m / 10))); return [route[i * 4], route[i * 4 + 1], route[i * 4] - route[i * 4 - 4], route[i * 4 + 1] - route[i * 4 - 3]]; };
      const gro = [route[0], route[1]];

      let agents = [hero, ...spawnAgents(net, budget.cars, true), ...spawnAgents(net, budget.people, false)];
      let verts = agentVertices(net, agents);
      const [lineCap, triCap] = modelCapacity(agents);
      const mLines = new Float32Array(lineCap), mTris = new Float32Array(triCap);
      const count = () => {
        const cars = agents.filter((a) => a.car).length;
        if (hud.current.sim) hud.current.sim.textContent = `${cars} ${labels.vehicles} · ${agents.length - cars} ${labels.people}`;
      };
      count();
      const nf = new Intl.NumberFormat("pt-BR");
      if (hud.current.top) hud.current.top.textContent =
        `${nf.format(city.buildings.length)} ${labels.buildings} · ${nf.format(city.roads.length)} ${labels.roads} · OSM + Overture · ${(size[0] / 1000).toFixed(1)} × ${(size[1] / 1000).toFixed(1)} km`;

      // fwidth (linhas nítidas sem serrilhar): extensão do WebGL 1 presente em praticamente todo aparelho; sem ela, o pôster fica.
      if (!gl.getExtension("OES_standard_derivatives")) throw new Error("sem OES_standard_derivatives");
      const progs = {
        line: program(gl, LINE_VS, LINE_FS), face: program(gl, FACE_VS, FACE_FS), road: program(gl, ROAD_VS, ROAD_FS),
        model: program(gl, MODEL_VS, MODEL_FS), agent: program(gl, AGENT_VS, AGENT_FS), route: program(gl, ROUTE_VS, ROUTE_FS),
        bright: program(gl, POST_VS, BRIGHT_FS), blur: program(gl, POST_VS, BLUR_FS), compose: program(gl, POST_VS, COMPOSE_FS),
      };
      const texture = (w: number, h: number) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
          gl.texParameteri(gl.TEXTURE_2D, k, v);
        return t;
      };
      // Imagem do dia: carrega em paralelo; se não chegar a tempo, a volta segue de noite.
      const tex = texture(0, 0);
      let texReady = false;
      const photo = new Image();
      photo.onload = () => {
        if (!alive) return;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photo);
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
        agent: upload(verts, gl.DYNAMIC_DRAW), quad: upload(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW),
        mLine: upload(mLines, gl.DYNAMIC_DRAW), mTri: upload(mTris, gl.DYNAMIC_DRAW), route: upload(route, gl.STATIC_DRAW),
      };
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // cores pré-multiplicadas
      gl.polygonOffset(1, 1); // faces um pouco atrás: as arestas por cima delas sempre aparecem

      // Alvos de desenho: a cena em resolução cheia (com profundidade) e dois de 1/4 para o brilho.
      type Alvo = { f: WebGLFramebuffer | null; t: WebGLTexture | null; r: WebGLRenderbuffer | null; w: number; h: number };
      let alvos: Alvo[] = [];
      const alvo = (w: number, h: number, depth: boolean): Alvo => {
        const t = texture(w, h), f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        let r: WebGLRenderbuffer | null = null;
        if (depth) {
          r = gl.createRenderbuffer();
          gl.bindRenderbuffer(gl.RENDERBUFFER, r);
          gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return { f, t, r, w, h };
      };
      const freeAlvos = () => alvos.forEach((a) => { gl.deleteFramebuffer(a.f); gl.deleteTexture(a.t); gl.deleteRenderbuffer(a.r); });

      // Pixel ratio limitado (O4); o modo leve baixa para 1. A tela amplia o canvas só em múltiplo inteiro (CSS pixelated):
      // a linha fica com 2 px de largura, mas nunca borrada.
      let maxDpr = budget.dpr, dpr = 1, light = false;
      let W = 1, H = 1;
      const resize = () => {
        const dev = devicePixelRatio || 1;
        dpr = dev / Math.ceil(dev / maxDpr - 1e-6);
        W = el.clientWidth;
        H = el.clientHeight;
        el.width = Math.max(4, Math.round(W * dpr));
        el.height = Math.max(4, Math.round(H * dpr));
        freeAlvos();
        const qw = Math.ceil(el.width / 4), qh = Math.ceil(el.height / 4);
        alvos = [alvo(el.width, el.height, true), alvo(qw, qh, false), alvo(qw, qh, false)];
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
      const sets = (p: WebGLProgram, v: Record<string, number | number[]>) => {
        for (const [k, x] of Object.entries(v)) {
          const a = typeof x === "number" ? [x] : x;
          [gl.uniform1f, gl.uniform2f, gl.uniform3f, gl.uniform4f][a.length - 1].call(gl, uni(p, k), ...(a as [number, number, number, number]));
        }
      };
      /** Passada de tela cheia no alvo `to` (null: a tela), lendo as texturas na ordem das unidades. */
      const post = (p: WebGLProgram, to: Alvo | null, texs: [string, WebGLTexture | null][], v: Record<string, number | number[]>) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to?.f ?? null);
        gl.viewport(0, 0, to?.w ?? el.width, to?.h ?? el.height);
        const off = bind(p, bufs.quad, [["q", 2, 0]], 2);
        texs.forEach(([name, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(uni(p, name), i); });
        sets(p, v);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        off();
      };

      const orbit: Cam = { ...TOPO };
      const view = { mix: 0 };
      let cam: Cam = { ...TOPO };
      let chase: Cam = { ...TOPO };
      const heroDir = [1, 0];
      let phase: "intro" | "aerial" | "street" | "low" | "heat" | number = "intro";
      let day = false; // os 2 s de dia
      // Efeitos animados pelo passeio: onda da abertura, rota, dia, glitch, mapa térmico, anel.
      const fx = { grow: -900, route: 0, glow: 0.3, dayT: 0, glitch: 0, over: 1, heat: 0, ring: 0 };
      const setDay = (on: boolean) => {
        day = on && texReady;
        box.current?.toggleAttribute("data-day", day);
      };
      const text: Record<string, string> = {};
      const put = (k: HudKey, v: string) => {
        const n = hud.current[k];
        if (text[k] !== v && n) n.textContent = text[k] = v;
      };
      const start = performance.now();

      const draw = () => {
        const time = (performance.now() - start) / 1000;
        const m = viewProjection(cam, W / H || 1, cam.fov);
        const az = (cam.az * Math.PI) / 180, flat = cam.dist * Math.cos((cam.el * Math.PI) / 180);
        const [nl, nt] = modelVertices(net, agents, [cam.tx + flat * Math.sin(az), cam.ty - flat * Math.cos(az)], mLines, mTris);
        const grow = { grow: fx.grow, gro, alt: cam.dist * Math.sin((cam.el * Math.PI) / 180) };
        const ringOn = typeof phase === "number" ? fx.ring : 0;
        const ringAt = typeof phase === "number" ? marcos[phase] : [0, 0];

        const [sc, b1, b2] = alvos;
        gl.bindFramebuffer(gl.FRAMEBUFFER, sc.f);
        gl.viewport(0, 0, sc.w, sc.h);
        gl.clearColor(NIGHT_RGB[0], NIGHT_RGB[1], NIGHT_RGB[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.BLEND);
        let off = bind(progs.road, bufs.road, [["r", 4, 0], ["s", 1, 4]], 5, m);
        sets(progs.road, { ...grow, heat: fx.heat, ring: [ringAt[0], ringAt[1], (time * 90) % 220, ringOn] });
        gl.drawArrays(gl.TRIANGLES, 0, geo.ribbons.length / 5); // chão, sem profundidade: o resto cobre
        off();

        // Arestas e modelos primeiro; as fachadas translúcidas vêm depois e apagam o que fica atrás delas (raio-x).
        gl.enable(gl.DEPTH_TEST);
        off = bind(progs.line, bufs.line, [["p", 4, 0]], 4, m);
        sets(progs.line, { ...grow, maxH: Math.min(geo.maxH, 60), heat: fx.heat });
        gl.drawArrays(gl.LINES, 0, geo.lines.length / 4);
        off();
        const people = fx.grow > 2500;
        if (people) {
          off = bind(progs.model, bufs.mLine, [["p", 4, 0]], 4, m);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, mLines.subarray(0, nl * 4));
          sets(progs.model, { tri: 0 });
          gl.drawArrays(gl.LINES, 0, nl);
          off();
          gl.enable(gl.POLYGON_OFFSET_FILL);
          off = bind(progs.model, bufs.mTri, [["p", 4, 0]], 4, m);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, mTris.subarray(0, nt * 4));
          sets(progs.model, { tri: 1 });
          gl.drawArrays(gl.TRIANGLES, 0, nt);
          off();
        }
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.depthMask(false);
        off = bind(progs.face, bufs.face, [["p", 4, 0], ["u", 1, 4]], 5, m);
        sets(progs.face, { ...grow, heat: fx.heat });
        gl.drawArrays(gl.TRIANGLES, 0, geo.faces.length / 5);
        off();
        gl.disable(gl.POLYGON_OFFSET_FILL);

        if (people) {
          off = bind(progs.agent, bufs.agent, [["g", 3, 0]], 3, m);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
          sets(progs.agent, { dpr });
          gl.drawArrays(gl.POINTS, 0, verts.length / 3); // luzes dos veículos e pessoas, vistas do alto
          off();
        }
        gl.depthMask(true);
        gl.disable(gl.DEPTH_TEST);
        if (fx.route > 0 && view.mix < 0.5) { // a rota passa por cima dos prédios, como no vídeo; na rua, sai (cortaria o ônibus)
          off = bind(progs.route, bufs.route, [["p", 4, 0]], 4, m);
          sets(progs.route, { draw: fx.route, glow: fx.glow });
          gl.drawArrays(gl.LINE_STRIP, 0, route.length / 4);
          off();
        }
        gl.disable(gl.BLEND);

        // Brilho em 1/4: limiar, depois duas gaussianas (raio curto e longo), e a composição na tela.
        post(progs.bright, b1, [["t", sc.t]], { px: [1 / sc.w, 1 / sc.h] });
        for (const spread of [1, 2.2]) {
          post(progs.blur, b2, [["t", b1.t]], { dir: [spread / b1.w, 0] });
          post(progs.blur, b1, [["t", b2.t]], { dir: [0, spread / b1.h] });
        }
        const a = W / H || 1, ia = 16 / 9;
        post(progs.compose, null, [["scene", sc.t], ["bloom", b1.t], ["img", tex]], {
          res: [el.width, el.height], k: a > ia ? [1, ia / a] : [a / ia, 1], time: time % 1000,
          dayT: fx.dayT, glitch: fx.glitch, over: fx.over, heat: fx.heat, imgOn: day ? 1 : 0,
        });

        // Nomes dos marcos presos ao ponto do OSM, acima do prédio, com linha-guia.
        marcos.forEach(([x, y], i) => {
          const n = tags.current[i];
          if (!n) return;
          const p = project(m, x, y, geo.markH[i] + 4);
          const on = !day && fx.grow > 3000 && p !== null && p[0] > -0.05 && p[0] < 1.05 && p[1] > 0 && p[1] < 1.05 && p[2] < 4800;
          n.style.opacity = on ? (phase === i ? "1" : "0.75") : "0";
          if (on) n.style.transform = `translate3d(${(p[0] * W).toFixed(1)}px,${(p[1] * H).toFixed(1)}px,0)`;
          n.toggleAttribute("data-active", phase === i);
        });
        rows.current.forEach((n, i) => n?.toggleAttribute("data-on", phase === i));
        const [lat, lon] = toLatLon(city, geo.size, cam.tx, cam.ty);
        const alt = cam.dist * Math.sin((cam.el * Math.PI) / 180);
        put("coords", `${Math.abs(lat).toFixed(4)} S  ${Math.abs(lon).toFixed(4)} W`);
        put("alt", `ALT ${String(Math.round(alt)).padStart(4, "0")} M`);
        put("cap", day ? `${AVENIDA.name}. ${labels.illus}.` : phase === "street" ? `${AVENIDA.name}. ${Math.round(hero.u * 3.6)} km/h.`
          : phase === "low" ? `${labels.low}. ${AVENIDA.name}.` : phase === "heat" ? `${labels.heat}. Campo Grande.`
          : phase === "intro" || phase === "aerial" ? `${labels.aerial}. Campo Grande.` : `${MARCOS[phase].name}.`);
        put("fov", cam.fov.toFixed(1));
        put("hdg", String(Math.round((((cam.az % 360) + 360) % 360))).padStart(3, "0"));
        put("rng", String(Math.round(cam.dist)));
        const pr = tl?.progress() ?? 0, dur = tl?.duration() ?? 0;
        const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
        put("loop", `${mmss(pr * dur)} / ${mmss(dur)}`);
        if (hud.current.bar) hud.current.bar.style.transform = `scaleX(${pr.toFixed(4)})`;
        if (hud.current.altMark) hud.current.altMark.style.transform = `translateY(${(Math.min(1, Math.sqrt(alt / 3200)) * -100).toFixed(2)}cqh)`;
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

      const glitch = (t: gsap.core.Timeline) => t.to(fx, { glitch: 1, duration: 0.06 }).to(fx, { glitch: 0, duration: 0.4, ease: "power2.out" });
      /** Câmera atrás de um ponto da rota, olhando para a frente dela. */
      const along = (m: number, el: number, dist: number) => {
        const [x, y, dx, dy] = routeAt(m), to = (Math.atan2(-dx, dy) * 180) / Math.PI;
        return { tx: x, ty: y, az: () => orbit.az + ((((to - orbit.az) % 360) + 540) % 360) - 180, el, dist }; // pelo menor arco
      };
      let first = true;
      // Passeio em volta contínua. Na primeira, a abertura: a pergunta, a rota se desenha e a cidade sobe do chão.
      // Depois: do alto até a avenida, mergulho atrás do ônibus (o dia, uma vez), voo rasante sobre a rota, mapa térmico
      // e a visita aos marcos com anel de varredura.
      const volta = () => {
        placeHero();
        hero.v = 0; // o ônibus espera no ponto até a câmera pousar atrás dele: o quadro do dia é sempre o mesmo
        snapHero();
        const t = gsap.timeline({ onComplete: volta }); // nova a cada volta: as partidas são lidas da câmera de agora
        if (first) {
          first = false;
          Object.assign(orbit, { ...TOPO, el: 78, dist: TOPO.dist * 1.3, az: TOPO.az - 40 });
          t.call(() => { phase = "intro"; box.current?.setAttribute("data-intro", ""); });
          t.to(orbit, { ...TOPO, duration: 7, ease: "power2.inOut" }, 0);
          t.to(fx, { route: route[route.length - 1], glow: 0.9, duration: 2.8, ease: "power1.inOut" }, 1.4);
          t.to(fx, { grow: 4200, duration: 4, ease: "power2.in" }, 2.6);
          t.call(() => box.current?.removeAttribute("data-intro"), [], 4.6);
          t.to(fx, { glow: 0.3, duration: 1.2 }, 5.8);
        }
        t.call(() => { phase = "aerial"; view.mix = 0; });
        t.fromTo(orbit, { ...TOPO }, { ...chase, el: 35, dist: 700, fov: 40, duration: 4.5, ease: "power2.inOut" });
        t.to(view, { mix: 1, duration: 3.5, ease: "power2.inOut", onStart: () => { phase = "street"; } });
        // O dia: entra em blocos com glitch, as linhas do 3D apagam aos poucos por cima da imagem, e sai do mesmo jeito.
        t.call(() => setDay(true));
        t.to(fx, { glitch: 1, duration: 0.08 });
        t.fromTo(fx, { dayT: 0 }, { dayT: 1, duration: 0.5, ease: "steps(10)" }, "<");
        t.to(fx, { glitch: 0.1, over: 0.3, duration: 0.5, ease: "power2.out" });
        t.to({}, { duration: DAY_MS / 1000 - 1.1 });
        t.to(fx, { glitch: 1, duration: 0.08 });
        t.to(fx, { dayT: 0, duration: 0.45, ease: "steps(9)" }, "<");
        t.to(fx, { glitch: 0, over: 1, duration: 0.3 });
        t.call(() => { setDay(false); hero.v = 9; });
        t.to({}, { duration: 6 });
        // Voo rasante: sobe um pouco do ônibus e corre baixo sobre a rota.
        t.call(() => { Object.assign(orbit, cam); view.mix = 0; phase = "low"; });
        t.to(orbit, { ...along(500, 14, 260), fov: 50, duration: 3.2, ease: "power2.inOut" });
        t.to(orbit, { ...along(1300, 10, 220), duration: 4.5, ease: "none" });
        // Mapa térmico das vias, visto do alto.
        t.call(() => { phase = "heat"; });
        t.to(orbit, { tx: 0, ty: 0, az: "+=30", el: 70, dist: 2100, fov: 40, duration: 3, ease: "power2.inOut" });
        glitch(t);
        t.to(fx, { heat: 1, duration: 0.01 }, "<");
        t.to(orbit, { az: "+=14", duration: 3.4, ease: "none" });
        glitch(t);
        t.to(fx, { heat: 0, duration: 0.01 }, "<");
        let az = 0;
        t.call(() => { phase = "aerial"; az = orbit.az; });
        marcos.forEach(([x, y], i) => {
          t.to(orbit, { tx: x, ty: y, az: () => (az += 50), el: 30, dist: 340, fov: 40, duration: 3, ease: "power2.inOut" });
          t.call(() => { phase = i; });
          t.fromTo(fx, { ring: 0 }, { ring: 1, duration: 0.25, ease: "steps(3)" });
          t.to(orbit, { az: () => (az += 16), duration: 2.4, ease: "none" }, "<");
          t.to(fx, { ring: 0, duration: 0.15 });
          t.call(() => { phase = "aerial"; });
        });
        t.to(orbit, { ...TOPO, az: () => TOPO.az + 360 * Math.round((az - TOPO.az) / 360), duration: 4.5, ease: "power2.inOut" });
        tl = t;
      };
      volta();

      cleanupGl = () => {
        gsap.ticker.remove(tick);
        window.removeEventListener("resize", resize);
        Object.values(bufs).forEach((b) => gl.deleteBuffer(b));
        Object.values(progs).forEach((p) => gl.deleteProgram(p));
        freeAlvos();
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
  }, [src, labels.vehicles, labels.people, labels.aerial, labels.illus, labels.buildings, labels.roads, labels.heat, labels.low]);

  return (
    <div className="cidade" ref={box}>
      <style>{CSS}</style>
      <canvas ref={canvas} className="cidade-canvas" role="img" aria-label={labels.aria} data-ready={ready || undefined} />
      <div className="cidade-marcos" aria-hidden="true">
        {MARCOS.map((m, i) => (
          <span key={m.osm} className="cidade-marco" ref={(n) => { tags.current[i] = n; }}><span><small>S{i + 1}</small>{m.name}</span></span>
        ))}
      </div>
      {/* Abertura: a pergunta, digitada em passos secos. */}
      <p className="cidade-intro" aria-hidden="true"><span>{labels.intro} <em>Cariacica</em>?</span></p>
      <p className="cidade-tag" aria-hidden="true">{AVENIDA.name}<span>{labels.illus}</span></p>
      {/* HUD no molde do vídeo: cantoneiras, setor e hora no alto, régua de altitude, marcos, legenda, câmera e volta embaixo. */}
      <div className="cidade-hud" aria-hidden="true">
        <i className="c tl" /><i className="c tr" /><i className="c bl" /><i className="c br" />
        <p className="h-top"><span>RX · Campo Grande</span> <span ref={(n) => { hud.current.top = n; }} /></p>
        <div className="h-tl"><small>{labels.sector} · Cariacica ES</small><b>Campo Grande</b><span ref={(n) => { hud.current.coords = n; }} /><span ref={(n) => { hud.current.alt = n; }} /></div>
        <div className="h-tr"><small>{labels.time} · BRT</small><b ref={(n) => { hud.current.time = n; }} />
          <span>{labels.fps} <span ref={(n) => { hud.current.fps = n; }}>—</span></span>
          <span>{labels.sim} · <span ref={(n) => { hud.current.sim = n; }} /></span></div>
        <div className="h-rl"><i ref={(n) => { hud.current.altMark = n; }}><span>ALT</span></i></div>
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
        <div className="h-pg"><i ref={(n) => { hud.current.bar = n; }} /><span ref={(n) => { hud.current.loop = n; }} /></div>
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
/* O título do slide sai de cima da cena quando ela está pronta (a abertura tem a própria pergunta). */
.sala-slide:has(.cidade-canvas[data-ready]) .sala-title{opacity:0;transition:opacity .3s steps(3)}
.cidade-canvas{position:absolute;inset:0;width:100%;height:100%;opacity:0;image-rendering:pixelated}
.cidade-canvas[data-ready]{opacity:1}
.cidade-marcos{position:absolute;inset:0;pointer-events:none}
.cidade-marco{position:absolute;left:0;top:0;opacity:0;will-change:transform}
.cidade-marco::before{content:"";position:absolute;left:-2px;top:-2px;width:4px;height:4px;background:#ff4d4f}
.cidade-marco::after{content:"";position:absolute;left:0;bottom:0;width:1px;height:34px;background:rgb(243 243 243 / .45)}
.cidade-marco[data-active]::after{background:#ff4d4f}
.cidade-marco>span{display:flex;gap:6px;transform:translate(-1px,calc(-100% - 34px));white-space:nowrap;padding:2px 6px;background:#0b0c0f;border:1px solid rgb(243 243 243 / .3);
  font:500 9px/1.3 var(--font-mono),monospace;letter-spacing:.12em;text-transform:uppercase;color:rgb(243 243 243 / .85)}
.cidade-marco small{font-size:inherit;color:#ff4d4f}
.cidade-marco[data-active]>span{color:#0b0c0f;background:#ff4d4f;border-color:#ff4d4f}
.cidade-marco[data-active] small{color:#0b0c0f}
.cidade-intro{position:absolute;inset:0;display:grid;place-items:center;margin:0;pointer-events:none;opacity:0;transition:opacity .4s steps(4);
  font:500 clamp(15px,1.6vw,22px)/1 var(--font-mono),monospace;letter-spacing:.06em;color:#f3f3f3}
.cidade-intro em{font-style:normal;color:#ff4d4f}
.cidade-intro>span{display:inline-block;padding:4px 8px;background:#0b0c0f;clip-path:inset(0 100% 0 0)}
.cidade-intro>span::after{content:"";display:inline-block;width:.55em;height:1em;margin-left:4px;vertical-align:-.12em;background:#ff4d4f;animation:cidade-blink 1s steps(2) infinite}
.cidade[data-intro] .cidade-intro{opacity:1}
.cidade[data-intro] .cidade-intro>span{animation:cidade-type 1.1s steps(18) .3s forwards}
@keyframes cidade-type{to{clip-path:inset(0 0 0 0)}}
@keyframes cidade-blink{50%{opacity:0}}
/* Contraste por fundo sólido no near-black do site, sem blur nem transparência (DNA §2; Playbook WebGL M5). */
.cidade-tag,.cidade-hud{font:500 10px/1.35 var(--font-mono),monospace;letter-spacing:.12em;text-transform:uppercase;color:#f3f3f3;font-variant-numeric:tabular-nums;pointer-events:none}
.cidade-tag{position:absolute;left:12%;top:40%;margin:0;display:none;gap:2px;padding:4px 8px;background:#0b0c0f;border:1px solid #ff4d4f;white-space:nowrap;font-size:12px}
.cidade-tag span{color:#ff4d4f;font-size:9px}
.cidade[data-day] .cidade-tag{display:grid}
.cidade[data-intro] .cidade-hud{opacity:0}
.cidade-hud{position:absolute;inset:calc(var(--pad,16px) + 112px) var(--pad,16px) calc(var(--pad,16px) + 52px);transition:opacity .4s steps(4)}
.cidade-hud .c{position:absolute;width:14px;height:14px;border:0 solid rgb(243 243 243 / .5)}
.cidade-hud .tl{left:0;top:0;border-width:1px 0 0 1px}.cidade-hud .tr{right:0;top:0;border-width:1px 1px 0 0}
.cidade-hud .bl{left:0;bottom:0;border-width:0 0 1px 1px}.cidade-hud .br{right:0;bottom:0;border-width:0 1px 1px 0}
.cidade-hud small,.cidade-hud b,.cidade-hud span,.cidade-hud li,.cidade-hud dt,.cidade-hud dd{background:#0b0c0f;padding:1px 4px;width:fit-content}
.cidade-hud small{font-size:9px;color:rgb(243 243 243 / .55)}
.cidade-hud b{font-weight:500;font-size:20px;letter-spacing:.06em;line-height:1.15}
.h-top{position:absolute;left:50%;top:-1px;transform:translate(-50%,-50%);margin:0;white-space:nowrap;font-size:9px;color:rgb(243 243 243 / .6)}
.h-top span:first-child{color:#ff4d4f}
.h-tl,.h-tr{position:absolute;top:12px;display:grid;gap:2px}
.h-tl{left:14px}.h-tr{right:14px;justify-items:end}
.h-tl span:last-child{color:rgb(243 243 243 / .6)}
.h-tr>span:last-child{color:#ff4d4f}
.h-rl{position:absolute;right:4px;top:30%;bottom:22%;width:6px;container-type:size;
  background:repeating-linear-gradient(to top,rgb(243 243 243 / .4) 0 1px,transparent 1px 10px)}
.h-rl i{position:absolute;right:0;bottom:0;width:16px;height:1px;background:#ff4d4f}
.h-rl i span{position:absolute;right:20px;top:-7px;font-size:8px;color:#ff4d4f}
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
.h-pg{position:absolute;left:0;right:0;bottom:-12px;height:1px;background:rgb(243 243 243 / .18)}
.h-pg i{position:absolute;inset:0;background:#ff4d4f;transform-origin:0 0;transform:scaleX(0)}
.h-pg span{position:absolute;right:0;top:3px;font-size:9px;color:rgb(243 243 243 / .6)}
.cidade-credit{position:absolute;right:var(--pad,16px);bottom:calc(var(--pad,16px) + 28px);margin:0;padding:1px 4px;background:#0b0c0f;width:fit-content;max-width:calc(100% - 2 * var(--pad,16px));text-align:right;font:500 10px/1.4 var(--font-mono),monospace;color:rgb(243 243 243 / .6)}
.cidade-credit a{color:inherit;text-decoration:none;pointer-events:auto}
@media (max-width:720px){.cidade-hud{inset:calc(var(--pad,16px) + 96px) var(--pad,16px) 132px}.h-bl,.h-br,.h-tr>span,.h-top,.h-pg span{display:none}
  .h-cap{max-width:100%;overflow:hidden;text-overflow:ellipsis}.cidade-credit{bottom:72px}.cidade-tag{left:16px;top:34%}}
`;
