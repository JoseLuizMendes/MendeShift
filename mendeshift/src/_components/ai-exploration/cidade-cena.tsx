"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";

import {
  agentPose, agentVertices, cidadeGeometry, decodeCidade, modelCapacity, modelVertices, nearestOnNet, project, rede, ROAD_WIDTH, ROOF,
  clearOverlaps, decoVertices, faceBudget, modelar, RIBBON, type Modelo, spawnAgents, stepAgents, toLatLon, toMeters, viewProjection, type Agente, type Orbita,
} from "@/lib/cidade";

/**
 * Cena 3D de um recorte real (Campo Grande, Cariacica; orla de Vitória) da sala AI Exploration, em WebGL próprio, sem Three.js.
 * Molde: o vídeo de referência que o Zeca mandou em 2026-12-18. Cidade em raio-x de linha clara com brilho, janelas
 * acesas, chão com grade, câmera que desce à rua, voo rasante, mapa térmico das vias, anel de varredura nos marcos e
 * HUD de varredura. Abertura: a pergunta, a rota se desenha e os prédios sobem do chão em onda. Uma vez por volta, a
 * mesma cena 3D de dia por 2 s (branco e cinza, sem foto nem cor), com entrada e saída em blocos, faixas e separação
 * RGB. Linhas soltas em movimento de noite e de dia, semáforos em 3D e o sensor demográfico (densidade simulada de
 * pedestres por via) no lugar do mapa térmico. Acento no vermelho do site, não no laranja do vídeo (Zeca, 2026-12-18).
 * Pós-processamento (plano aprovado pelo Zeca, 2026-12-18): brilho em 1/4 da resolução somado por cima da cena nítida
 * (as linhas continuam com borda de 1 px), só das linhas, do anel e do sensor (o alfa da cena marca o que brilha; o chão
 * fica nítido), linhas de varredura, grão e vinheta. Sem desfoque de profundidade nem rastro: o pedido anterior de
 * "nada borrado" vale para o conteúdo. A cena anima sem parar, então o laço passa pelo teto do Playbook WebGL §4.1 e para
 * com a aba oculta; o modo leve (O5) entra se o quadro cair abaixo de 30 FPS.
 * Só é montada no slide ativo, por import dinâmico (O2); o pôster cobre carga, falha e movimento reduzido.
 */

export type CidadeLabels = {
  sector: string; time: string; fps: string; aria: string; landmarks: string; sim: string; vehicles: string; people: string;
  aerial: string; day: string; simulated: string; intro: string; buildings: string; roads: string; heat: string; low: string;
};

/** modelo: forma própria do prédio do marco (`modelar`), em metros a partir do ponto. */
type Marco = { name: string; osm: string; lat: number; lon: number; modelo?: Modelo };

type Local = {
  cidade: string; bairro: string; uf: string;
  /** Marcos na ordem do passeio: nome e ponto do OpenStreetMap. */
  marcos: Marco[];
  /** O ônibus que a câmera acompanha sai deste ponto da avenida. */
  avenida: { name: string; lat: number; lon: number };
  /** Distância da câmera de drone (m) no começo de cada volta: baixa e inclinada, com horizonte. */
  topo: number;
};

export const LOCAIS = {
  // Recorte baixado em 2026-12-18.
  cariacica: {
    cidade: "Cariacica", bairro: "Campo Grande", uf: "ES", topo: 950,
    marcos: [
      { name: "Terminal de Campo Grande", osm: "way/92736142", lat: -20.346051, lon: -40.396677 },
      { name: "Hospital São Francisco", osm: "way/366601657", lat: -20.339843, lon: -40.390022 },
      { name: "Praça Getúlio Vargas", osm: "way/471649376", lat: -20.341214, lon: -40.388281 },
      { name: "Santuário Bom Pastor", osm: "node/2135506684", lat: -20.3435379, lon: -40.3902404 },
      { name: "Ferrovia Centro-Atlântica", osm: "node/1026347843", lat: -20.3446568, lon: -40.3859955 }, // nó da way/154098085
      { name: "Faculdade Multivix", osm: "way/681681323", lat: -20.344743, lon: -40.381692 },
      { name: "Centro Administrativo da Prefeitura", osm: "way/1345252874", lat: -20.337886, lon: -40.379004 },
      { name: "Faculdade Pio XII", osm: "way/681682015", lat: -20.338537, lon: -40.384741 },
    ],
    avenida: { name: "Av. Expedito Garcia", lat: -20.338877, lon: -40.392531 }, // OSM way/37739614
  },
  // Orla de Vitória (marcos escolhidos pelo Zeca, 2026-12-19; pontos do OSM baixados no mesmo dia), de norte a sul.
  vitoria: {
    cidade: "Vitória", bairro: "Orla", uf: "ES", topo: 1050, // recorte de ~3,1 × 6,3 km (com a Terceira Ponte inteira)
    marcos: [
      { name: "Ponte da Passagem", osm: "way/51846966", lat: -20.285911, lon: -40.30375 },
      { name: "Praça dos Namorados", osm: "way/450349863", lat: -20.299771, lon: -40.291351 },
      // O ponto do OSM cai na água: o marco vai ao ponto da areia mais perto dele (218 m), pela praia do OSM. [ESTIMATIVA]
      { name: "Curva da Jurema", osm: "way/48741792", lat: -20.307066, lon: -40.29039 },
      { name: "Ilha do Boi", osm: "node/539749775", lat: -20.310544, lon: -40.280725 },
      // Modelos pelas fotos do Zeca (2026-12-19), alturas contando andares. [ESTIMATIVA] Shopping (eixo do prédio a 57°; a
      // fachada da foto é a noroeste, de frente para o estacionamento): corpo de 18 m (dados), bloco do Cinemark de 26 m
      // na ponta sudoeste, perto da Terceira Ponte; cúpula de vidro logo atrás da entrada principal e coberturas curvas
      // ao longo da fachada, dos dois lados dela, e numa segunda galeria mais ao fundo.
      { name: "Shopping Vitória", osm: "way/51522385", lat: -20.312626, lon: -40.288159, modelo: {
        partes: [{ n: [-0.545, -0.839], d: 100, h: 26 }],
        cilindros: [{ c: [0, 0], r: 14, h: 22, cupula: 8 }],
        abobadas: [
          { a: [-52, -80], b: [-10, -16], r: 5, z: 18 }, { a: [10, 15], b: [71, 109], r: 5, z: 18 },
          { a: [1, -109], b: [116, 68], r: 5, z: 18 },
        ],
      } },
      // Assembleia: alas de ~6 andares (20 m), torre de ~13 andares (45 m) ao norte, plenário redondo com cúpula.
      { name: "Assembleia Legislativa", osm: "relation/3663161", lat: -20.31216, lon: -40.289967, modelo: {
        h: 20, partes: [{ n: [0, 1], d: 21, h: 45 }], cilindros: [{ c: [13, -20], r: 13, h: 14, cupula: 7 }],
      } },
      // Tribunal: bloco em X de ~5 andares (18 m).
      { name: "Tribunal de Justiça", osm: "way/51521252", lat: -20.313968, lon: -40.29226, modelo: { h: 18 } },
      { name: "Praça do Papa", osm: "way/223264720", lat: -20.317325, lon: -40.294565 },
      { name: "Terceira Ponte", osm: "way/48496350", lat: -20.321403, lon: -40.284198 },
    ],
    avenida: { name: "Reta da Penha", lat: -20.2888656, lon: -40.3037685 }, // Av. N. Sra. da Penha, OSM way/541225019
  },
} satisfies Record<string, Local>;
export type LocalId = keyof typeof LOCAIS;

type Cam = Orbita & { fov: number };
// Começo e fim de cada volta do passeio: drone a ~400 m, inclinado, a cidade até o horizonte (dist vem do local). Do alto,
// o recorte inteiro parecia uma maquete numa folha (Zeca, 2026-12-19).
const TOPO0: Omit<Cam, "dist"> = { tx: 0, ty: 0, az: -15, el: 24, fov: 46 };
// Câmera atrás do ônibus: alvo 20 m à frente dele, olho a ~6 m do chão.
const RUA = { ahead: 20, el: 9, dist: 40, fov: 52 };
// Celular x computador. `tris`: triângulos das paredes e telhados (`faceBudget`), medidos com chão (sem calçada no
// celular), pontes e modelos para caber no teto do Playbook §4.1 (100 mil no computador, 50 mil no celular) nos dois
// recortes; os demais prédios entram só em linha.
const BUDGET = {
  coarse: { tris: 19000, lines: 6000, trees: 1500, sidewalks: false, cars: 160, people: 320, dpr: 1.5 },
  fine: { tris: 34000, lines: Infinity, trees: 6000, sidewalks: true, cars: 400, people: 900, dpr: 2 },
};
// Uma vez por volta, com a câmera parada atrás do ônibus, a mesma cena 3D aparece de dia por 2 s e volta à noite (o vídeo
// de referência faz assim; Zeca, 2026-12-18: sem foto, branco e cinza, preto só no mais escuro).
const DAY_MS = 2000;
// Pedestres com etiqueta no sensor demográfico.
const TAGS = 6;
const NIGHT_RGB = [0.043, 0.047, 0.059]; // #0b0c0f
const DAY_SKY = 0.93;

const FOG = "float fog(float w){ return 1.0 - smoothstep(1400.0, 6500.0, w); }"; // longe, some no céu: sem horizonte de papel
const vec3 = (c: number[]) => `vec3(${c.map((v) => v.toFixed(3)).join(", ")})`;
// Fundo da noite ao dia: lum 0 noite, 1 dia.
const BG = `uniform float lum; vec3 bg(){ return mix(${vec3(NIGHT_RGB)}, vec3(${DAY_SKY}), lum); }`;
const ACC = "const vec3 ACC = vec3(1.0, 0.302, 0.31);"; // #ff4d4f, o acento único do site
const HASH = "float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }";
// Abertura: os prédios sobem do chão numa onda que sai do ponto `gro` com raio `grow` (m); o contorno no chão chega antes.
const GROW = `uniform float grow; uniform vec2 gro;
float rise(vec2 p){ float k = clamp((grow - length(p - gro)) / 260.0, 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
// A borda do recorte (hsz: meia largura e meia altura) se apaga em 600 m: a cidade continua no escuro, não acaba num corte.
uniform vec2 hsz; float edge(vec2 p){ vec2 d = hsz - abs(p); return smoothstep(0.0, 600.0, min(d.x, d.y)); }
float shown(vec2 p, float lead){ return clamp((grow + lead - length(p - gro)) / 220.0, 0.0, 1.0) * edge(p); }
// Com a câmera baixa, milhares de arestas longe caem no mesmo pixel: somem antes de virar uma faixa branca no horizonte.
uniform float alt; float dense(float w){ return 1.0 - 0.92 * smoothstep(5.0, 22.0, w / max(alt, 30.0)); }`;

// Arestas dos prédios: mais claras no alto; as dos marcos no acento. No mapa térmico apagam e as ruas assumem.
const LINE_VS = `${FOG} ${GROW}
attribute vec4 p; uniform mat4 m; uniform float maxH; uniform float heat; varying float a; varying float f;
void main(){ gl_Position = m * vec4(p.xy, p.z * rise(p.xy), 1.0); f = p.w;
  float f2 = fog(gl_Position.w) * dense(gl_Position.w);
  a = (0.32 + 0.68 * p.z / maxH) * f2 * shown(p.xy, 420.0) * (1.0 - 0.7 * heat); }`;
const LINE_FS = `precision mediump float; ${ACC} uniform float lum; varying float a; varying float f;
void main(){ float o = min(1.0, a * (1.0 + 1.2 * f));
  vec3 c = mix(mix(vec3(0.96, 0.97, 1.0), ACC, f), vec3(0.18 - 0.1 * f), lum); // de dia, cinza-escuro; marco quase preto
  gl_FragColor = vec4(c * o, o); }`;
// Fachadas em raio-x: preenchimento quase preto translúcido (as arestas de trás aparecem, mais apagadas), grade de
// andares (3 m) e colunas (2,6 m) em linha de 1 px e algumas janelas acesas; marcos no acento.
const FACE_VS = `${GROW}
attribute vec4 p; attribute float u; uniform mat4 m;
varying float z; varying float sh; varying float fl; varying float d; varying float uu;
varying float dn; varying vec2 wp; varying float ed;
void main(){ gl_Position = m * vec4(p.xy, p.z * rise(p.xy), 1.0); fl = step(1.5, p.w); sh = p.w - 2.0 * fl; z = p.z; uu = u; d = gl_Position.w; dn = dense(d); wp = p.xy; ed = edge(p.xy); }`;
const HALF = ROAD_WIDTH.map((w) => (w / 2).toFixed(2)); // meia largura do asfalto, para o shader
const HIGHP = "#extension GL_OES_standard_derivatives : enable\nprecision highp float;";
// Detalhe (grade, faixa) só enquanto cabe em pixels: com fwidth, some antes de serrilhar ou tremer.
const FACE_FS = `${HIGHP}
${BG} ${ACC} ${FOG} ${HASH}
uniform float heat; varying float z; varying float sh; varying float fl; varying float d; varying float uu; varying float dn; varying vec2 wp; varying float ed;
void main(){
  float f = fog(d), g = 0.0, lit = 0.0, roof = step(uu, ${ROOF + 1}.0);
  if (uu > ${ROOF + 1}.0 && gl_FrontFacing) {
    vec2 q = vec2(uu / 2.6, z / 3.0), w = fwidth(q);
    vec2 e = 1.0 - smoothstep(vec2(0.0), w, min(fract(q), 1.0 - fract(q))); // 1 na linha, ~1 px de largura
    float vis = 1.0 - smoothstep(0.15, 0.45, max(w.x * 2.6, w.y * 3.0));
    g = max(e.x, e.y * 1.2) * vis * 0.55 * f * dn;
    lit = step(0.93, hash(floor(q))) * smoothstep(0.012, 0.03, max(w.x, w.y)) // só janela pequena na tela: perto, vira borrão
      * step(0.12, fract(q.x)) * step(fract(q.x), 0.88) * step(0.2, fract(q.y)) * step(fract(q.y), 0.8)
      * max(vis, 0.35) * f * dn * (1.0 - heat);
  }
  lit *= 1.0 - lum;
  vec3 fill = mix(bg(), mix(vec3(0.035, 0.038, 0.047) * (0.8 + 0.4 * sh) + ACC * 0.07 * fl, vec3(0.97 - 0.12 * fl) * (0.86 + 0.14 * sh), lum), f);
  fill += mix(vec3(1.0, 0.86, 0.7), ACC, fl) * 0.75 * lit;
  // Telhado: laje mais clara e quase opaca, com hachura diagonal de 2 m enquanto cabe em pixels (o marco no acento).
  float h = (wp.x + wp.y) / 2.0, hp = fwidth(h);
  float hatch = (1.0 - smoothstep(0.04, 0.04 + hp, abs(fract(h + 0.5) - 0.5))) * (1.0 - smoothstep(0.2, 0.5, hp)) * dn;
  fill = mix(fill, mix(mix(vec3(0.085, 0.09, 0.1), ACC * 0.16, fl) + vec3(0.06) * hatch, vec3(0.9 - 0.12 * fl - 0.08 * hatch), lum), roof * f);
  float a = mix(mix(max(0.55, lit), 0.82, lum), 0.92, roof); // de dia, fachada branca quase opaca
  vec3 grid = mix(mix(vec3(0.62, 0.66, 0.74), ACC, fl), vec3(0.6), lum);
  gl_FragColor = vec4(grid * g + fill * a * (1.0 - g), g + a * (1.0 - g)) * ed; // alfa pré-multiplicado
}`;
// Chão numa passada só, opaco: terreno com grade de 50 m; calçada com meio-fio; asfalto com eixo duplo nas principais e
// tracejado nas terciárias, cortados antes do cruzamento, com zebra e linha de parada; dois trilhos na ferrovia. A ordem
// do buffer resolve o que cobre o quê. O alfa marca o que brilha (o chão não): o anel de varredura (ring: x, y, raio do
// pulso, liga) e as ruas em volta do marco da vez, e o sensor demográfico (heat), que acende cada via pela densidade de
// pedestres simulados, lida da textura `dens` (uma via por texel, dn: colunas, linhas).
const ROAD_VS = `${GROW}
attribute vec4 r; attribute vec4 s; attribute float z; uniform mat4 m; varying float ac; varying float cls; varying float walk; varying float al; varying float d; varying vec2 wp;
varying vec2 jn; varying float rid;
void main(){ gl_Position = m * vec4(r.xy, z * rise(r.xy), 1.0); walk = step(9.5, r.w); cls = r.w - 10.0 * walk; ac = r.z; al = s.x; jn = s.yz; rid = s.w; d = gl_Position.w; wp = r.xy; }`;
const ROAD_FS = `${HIGHP}
${BG} ${ACC} ${FOG} ${GROW} ${HASH}
uniform float heat; uniform vec4 ring; uniform sampler2D dens; uniform vec2 dn;
varying float ac; varying float cls; varying float walk; varying float al; varying float d; varying vec2 wp; varying vec2 jn; varying float rid;
float hw(float c){ return c < 0.5 ? ${HALF[0]} : c < 1.5 ? ${HALF[1]} : c < 2.5 ? ${HALF[2]} : c < 3.5 ? ${HALF[3]} : 0.5; }
// Linha nítida de meia largura w (m): no mínimo ~1 px, com borda de 1 px.
float line(float x, float w){ float px = fwidth(x); w = max(w, px * 0.6); return 1.0 - smoothstep(w, w + px, abs(x)); }
// Rampa do sensor, LOW → HIGH, só no vermelho.
vec3 sensor(float x){ vec3 c = mix(vec3(0.16, 0.03, 0.04), ACC, smoothstep(0.0, 0.55, x)); return mix(c, vec3(1.0, 0.86, 0.84), smoothstep(0.65, 1.0, x)); }
void main(){
  float a = abs(ac), glow = 0.0;
  vec3 c, cd; // noite, dia
  if (cls < -1.5) { // áreas: -2 areia (pontilhado), -3 grama (hachura), -4 praça (piso em grade de 3 m)
    // Longe, o desenho vira o tom médio dele (sem serrilhar); o tom de base separa a área do terreno.
    float g, vis, avg, base;
    if (cls > -2.5) { vec2 q = wp / 1.4, f = fract(q) - 0.5; float px = fwidth(q.x);
      g = step(0.55, hash(floor(q))) * (1.0 - smoothstep(0.18, 0.18 + px, length(f))); vis = 1.0 - smoothstep(0.15, 0.4, px); avg = 0.05; base = 0.08; }
    else if (cls > -3.5) { float h = (wp.x - wp.y) / 2.5, px = fwidth(h);
      g = line((fract(h + 0.5) - 0.5) * 2.5, 0.07); vis = 1.0 - smoothstep(0.15, 0.4, px); avg = 0.06; base = 0.035; }
    else { vec2 q = wp / 3.0, w = fwidth(q);
      vec2 e = 1.0 - smoothstep(vec2(0.0), w, min(fract(q), 1.0 - fract(q)));
      g = max(e.x, e.y); vis = 1.0 - smoothstep(0.1, 0.35, max(w.x, w.y)); avg = 0.1; base = 0.055; }
    g = mix(avg, g, vis);
    c = bg() + vec3(base) + vec3(0.13, 0.14, 0.16) * g;
    cd = vec3(0.86 + base - 0.22 * g);
  }
  else if (cls < -0.5) { // terreno: o fundo, com grade fina de 50 m enquanto cabe em pixels
    vec2 q = wp / 50.0, w = fwidth(q);
    vec2 e = 1.0 - smoothstep(vec2(0.0), w, min(fract(q), 1.0 - fract(q)));
    float g = max(e.x, e.y) * (1.0 - smoothstep(0.08, 0.3, max(w.x, w.y)));
    c = bg() + vec3(0.035, 0.038, 0.05) * g;
    cd = vec3(0.86 - 0.05 * g);
  }
  else if (walk > 0.5) { float k = line(a - hw(cls), 0.08); c = vec3(0.066, 0.07, 0.078) + vec3(0.12) * k; cd = vec3(0.75 - 0.2 * k); } // calçada e meio-fio
  else if (cls > 3.5) { float k = line(a - 0.5, 0.04); c = mix(vec3(0.055, 0.057, 0.062), vec3(0.62), k); cd = mix(vec3(0.66), vec3(0.2), k); } // lastro e trilhos
  else {
    // Antes do cruzamento (jd: metros até a borda dele): faixa cortada, linha de parada na mão de quem chega, zebra.
    float jd = min(jn.x, jn.y), keep = step(5.6, jd), side = jn.x < jn.y ? 1.0 : -1.0, paint = 0.0;
    if (cls < 1.5) paint = line(a - 0.15, 0.06) * keep * 0.8; // eixo duplo
    else if (cls < 2.5) paint = line(a, 0.06) * keep * mix(step(fract(al / 9.0), 0.5), 0.5, smoothstep(1.0, 3.0, fwidth(al))) * 0.9;
    if (cls < 2.5 && jd > 0.0 && jd < 5.6) {
      float inside = step(a, hw(cls) - 0.4);
      float zebra = step(1.0, jd) * step(jd, 4.0) * inside * mix(step(fract(ac / 1.1), 0.5), 0.5, smoothstep(0.3, 0.8, fwidth(ac / 1.1)));
      paint = max(paint, max(zebra * 0.55, line(jd - 4.9, 0.2) * step(0.0, ac * side) * inside * 0.7));
    }
    float mid = 1.0 - smoothstep(0.0, hw(cls), a);
    c = mix(vec3(0.05, 0.053, 0.062) + vec3(0.03, 0.033, 0.04) * mid, vec3(0.62, 0.64, 0.7), paint); // centro mais claro
    cd = mix(vec3(0.55 + 0.04 * mid), vec3(0.96), paint);
  }
  c = mix(c, cd, lum);
  if (heat > 0.0 && rid >= 0.0 && walk < 0.5 && cls < 3.5) {
    float x = texture2D(dens, vec2((mod(rid, dn.x) + 0.5) / dn.x, (floor(rid / dn.x) + 0.5) / dn.y)).r;
    c = mix(c, sensor(x) * (1.0 - 0.45 * smoothstep(0.0, hw(cls), a)), heat);
    glow = heat * (0.2 + 0.8 * x);
  }
  if (ring.w > 0.0) {
    vec2 v = wp - ring.xy; float r = length(v), ang = atan(v.y, v.x) * 9.5493; // 60 traços na volta
    float k = min(1.0, line(r - 60.0, 0.5) + line(r - 95.0, 1.6) * step(fract(ang), 0.45) + line(r - ring.z, 0.8) * (1.0 - ring.z / 220.0));
    float street = (1.0 - smoothstep(70.0, 130.0, r)) * (1.0 - walk) * step(-0.5, cls) * step(cls, 3.5) * ring.w; // ruas do marco
    c = mix(mix(c, ACC * 0.5, street * 0.5), ACC, k * ring.w);
    glow = max(glow, max(k * ring.w, street * 0.6));
  }
  gl_FragColor = vec4(mix(bg(), c, fog(d) * shown(wp, 640.0)), glow); }`;
// Modelos dos veículos e das pessoas. Linhas: k 0 veículo, 1 pessoa. Triângulos: k 1 lanterna, 2 farol, 3 corpo.
const MODEL_VS = `${FOG}
attribute vec4 p; uniform mat4 m; varying float k; varying float f;
void main(){ gl_Position = m * vec4(p.xyz, 1.0); k = p.w; f = fog(gl_Position.w); }`;
const MODEL_FS = `precision mediump float; ${BG} ${ACC} uniform float tri; varying float k; varying float f;
void main(){
  if (tri > 0.5) { vec3 c = k < 1.5 ? ACC * 1.1 : k < 2.5 ? vec3(1.0, 0.97, 0.9) : mix(vec3(0.06, 0.065, 0.075), vec3(0.3), lum);
    gl_FragColor = vec4(mix(bg(), c, f), 1.0); return; }
  float o = (k < 0.5 ? 0.95 : 0.8) * f;
  vec3 c = mix(k < 0.5 ? vec3(0.95) : vec3(0.78, 0.82, 0.9), vec3(0.12), lum);
  gl_FragColor = vec4(c * o, o); }`;
// Luzes vistas do alto: tipo 0 farol, 1 lanterna, 2 pessoa. Disco de borda seca; perto da câmera some e o modelo assume.
const AGENT_VS = `${FOG}
attribute vec4 g; uniform mat4 m; uniform float dpr; varying float a; varying float k;
void main(){ gl_Position = m * vec4(g.xy, g.z + (g.w < 1.5 ? 1.0 : 1.6), 1.0);
  a = fog(gl_Position.w) * step(400.0, gl_Position.w); k = g.w; gl_PointSize = (g.w < 1.5 ? 3.0 : 2.0) * dpr; }`;
const AGENT_FS = `precision mediump float; varying float a; varying float k;
void main(){ if (a <= 0.0 || length(gl_PointCoord - 0.5) > 0.5) discard;
  vec3 c = k < 0.5 ? vec3(1.0, 0.98, 0.92) : k < 1.5 ? vec3(1.0, 0.52, 0.5) : vec3(0.82, 0.86, 0.92);
  gl_FragColor = vec4(c * a, a); }`;
// Rota do ônibus (x, y, z, metros ao longo): se desenha até `draw`, com a ponta mais acesa.
const ROUTE_VS = "attribute vec4 p; uniform mat4 m; varying float s; void main(){ gl_Position = m * vec4(p.xyz, 1.0); s = p.w; }";
const ROUTE_FS = `precision mediump float; ${ACC} uniform float draw; uniform float glow; varying float s;
void main(){ if (s > draw) discard; float head = smoothstep(draw - 160.0, draw, s);
  float o = min(1.0, glow + head); gl_FragColor = vec4(min(ACC * (glow + 1.6 * head), 1.0), o); }`;

// Linhas soltas em movimento e semáforos (tipos em `decoVertices`): os "//" marcham ao longo da avenida, os traços no ar
// correm, a marca sobe a régua dos prédios altos e o foco do semáforo segue o relógio da simulação (clock).
const DECO_VS = `${FOG} ${GROW} ${ACC}
attribute vec4 p; attribute vec3 q; uniform mat4 m; uniform float time; uniform float clock; uniform float lum; varying float a; varying vec3 col;
void main(){
  vec3 w = p.xyz; float k = p.w, o = 0.85;
  col = vec3(0.9, 0.92, 0.96);
  if (k < 0.5) { o = 0.3 + 0.7 * step(fract(q.x * 0.37 - time * 0.6), 0.35); col = ACC; }
  else if (k < 1.5) o = 0.7;
  else if (k < 2.5) { w.xy += q.yz * (mod(time * 12.0 + q.x * 600.0, 600.0) - 300.0); o = 0.5; }
  else if (k < 3.5) { w.z = mod(time * 5.0 + q.x * q.y, q.y); o = 0.9; col = ACC; }
  else if (k < 4.5) { float t = mod(clock + q.x + q.y, 24.0); col = t < 10.0 ? vec3(0.3, 1.0, 0.55) : t < 12.0 ? vec3(1.0, 0.75, 0.2) : ACC; o = 1.0; }
  if (k < 3.5 || k > 4.5) col = mix(col, vec3(0.2), lum); // de dia, cinza; o foco do semáforo mantém a cor
  gl_Position = m * vec4(w.xy, w.z * rise(w.xy), 1.0);
  a = o * fog(gl_Position.w) * shown(w.xy, 420.0) * (k > 3.5 ? 1.0 : dense(gl_Position.w));
}`;
const DECO_FS = "precision mediump float; varying float a; varying vec3 col; void main(){ gl_FragColor = vec4(col * a, a); }";

// Pós-processamento: quadro inteiro em tela cheia (uv 0..1).
const POST_VS = "attribute vec2 q; varying vec2 uv; void main(){ uv = q * 0.5 + 0.5; gl_Position = vec4(q, 0.0, 1.0); }";
// Brilho: média 4 × 4 da cena (4 amostras bilineares) acima de um limiar, em 1/4 da resolução, só onde o alfa marca
// (linhas, anel, sensor): o chão e as zebras não brilham.
const BRIGHT_FS = `precision mediump float; uniform sampler2D t; uniform vec2 px; varying vec2 uv;
void main(){
  vec4 c = (texture2D(t, uv + px * vec2(-1.0, -1.0)) + texture2D(t, uv + px * vec2(1.0, -1.0))
    + texture2D(t, uv + px * vec2(-1.0, 1.0)) + texture2D(t, uv + px * vec2(1.0, 1.0))) * 0.25;
  gl_FragColor = vec4(max(c.rgb - 0.08, 0.0) * 1.7 * min(1.0, c.a * 4.0), 1.0); }`;
// Gaussiana separável de 9 amostras em 5 leituras bilineares.
const BLUR_FS = `precision mediump float; uniform sampler2D t; uniform vec2 dir; varying vec2 uv;
void main(){ vec3 c = texture2D(t, uv).rgb * 0.227;
  c += (texture2D(t, uv + dir * 1.385).rgb + texture2D(t, uv - dir * 1.385).rgb) * 0.316;
  c += (texture2D(t, uv + dir * 3.231).rgb + texture2D(t, uv - dir * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(c, 1.0); }`;
// Composição: cena nítida + brilho; o dia (outra passada da cena, `dayTex`) entra e sai em blocos de 28 px com faixas
// deslocadas e separação RGB (glitch); linhas de varredura finas e uma faixa que desce; vinheta e grão.
const COMPOSE_FS = `precision highp float; ${HASH}
uniform sampler2D scene; uniform sampler2D bloom; uniform sampler2D dayTex;
uniform vec2 res; uniform float time; uniform float dayT; uniform float glitch; uniform float bw;
varying vec2 uv;
void main(){
  vec2 px = uv * res;
  float row = floor(uv.y * 54.0), tick = floor(time * 20.0);
  float band = step(1.0 - 0.35 * glitch, hash(vec2(row, tick))) * (hash(vec2(row, tick + 3.0)) - 0.5) * 0.16 * glitch;
  vec2 u = vec2(uv.x + band, uv.y);
  float ca = glitch * 0.007;
  vec3 c = vec3(texture2D(scene, u + vec2(ca, 0.0)).r, texture2D(scene, u).g, texture2D(scene, u - vec2(ca, 0.0)).b);
  c += texture2D(bloom, u).rgb * 1.15 * bw;
  if (dayT > 0.0 && dayT < 1.0) {
    float h = hash(floor(px / 28.0)), on = step(h, dayT * 1.3 - 0.1), edge = on * (1.0 - step(h, dayT * 1.3 - 0.3)); // em dayT 1, nada pixelado
    vec2 p = mix(u, (floor(u * res / 8.0) + 0.5) * 8.0 / res, edge); // blocos da borda do avanço, pixelados
    vec3 d = vec3(texture2D(dayTex, p + vec2(ca, 0.0)).r, texture2D(dayTex, p).g, texture2D(dayTex, p - vec2(ca, 0.0)).b);
    c = mix(c, d, on);
  }
  float l = step(0.6, dot(c, vec3(0.33))); // fundo claro (dia): a varredura escurece em vez de clarear
  float scan = (0.5 + 0.5 * sin(px.y * 1.5)) * 0.02 + exp(-pow((fract(uv.y + time * 0.07) - 0.5) * 30.0, 2.0)) * 0.05;
  c += scan * (1.0 - 2.4 * l);
  vec2 d = uv - 0.5;
  c *= 1.0 - dot(d, d) * mix(0.85, 0.35, l);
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

export default function CidadeCena({ src, local: id, labels }: { src: string; local: LocalId; labels: CidadeLabels }) {
  const local: Local = LOCAIS[id];
  const { marcos: MARCOS, avenida: AVENIDA } = local;
  const canvas = useRef<HTMLCanvasElement>(null);
  const hud = useRef<Partial<Record<HudKey | "altMark" | "bar", HTMLElement | null>>>({});
  const tags = useRef<(HTMLElement | null)[]>([]);
  const rows = useRef<(HTMLElement | null)[]>([]);
  const pTags = useRef<(HTMLElement | null)[]>([]);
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
      // O drone mira o meio dos marcos (no centro do recorte de Vitória só há mar).
      const TOPO: Cam = { ...TOPO0, dist: local.topo, tx: marcos.reduce((a, m) => a + m[0], 0) / marcos.length, ty: marcos.reduce((a, m) => a + m[1], 0) / marcos.length };
      const mod = modelar(city, marcos, MARCOS.map((m) => m.modelo));
      const fb = faceBudget(mod.cidade, budget.tris);
      const geo = cidadeGeometry(mod.cidade, fb.faces, marcos, { maxLines: budget.lines, maxRoofs: fb.roofs, sidewalks: budget.sidewalks, extra: mod });
      const net = rede(city);

      // O ônibus da câmera: na avenida, sempre pela rua mais reta.
      const [heroPath, heroS] = nearestOnNet(net, ...toMeters(city, size, AVENIDA.lat, AVENIDA.lon), 1);
      if (heroPath < 0) throw new Error("avenida fora do recorte");
      const hero: Agente = { car: true, t: 1, path: heroPath, s: heroS, dir: 1, v: 9, u: 9, o: 0, straight: true };
      const placeHero = () => Object.assign(hero, { path: heroPath, s: heroS, dir: heroS < net.paths[heroPath].len / 2 ? 1 : -1 });
      placeHero();
      // Rota do ônibus: 2,4 km pela rua mais reta, um ponto a cada 10 m (x, y, z, metros ao longo).
      const route = new Float32Array(241 * 4);
      { const ghost = { ...hero }, lightAt = net.lightAt;
        net.lightAt = new Map(); // a rota ignora os semáforos
        for (let i = 0; i <= 240; i++) {
          const [x, y] = agentPose(net, ghost);
          route.set([x, y, 1.2, i * 10], i * 4);
          ghost.u = ghost.v = 10;
          stepAgents(net, [ghost], 1);
        }
        net.lightAt = lightAt;
        net.clock = 0; }
      const routeAt = (m: number) => { const i = Math.min(240, Math.max(1, Math.round(m / 10))); return [route[i * 4], route[i * 4 + 1], route[i * 4] - route[i * 4 - 4], route[i * 4 + 1] - route[i * 4 - 3]]; };
      const gro = [route[0], route[1]];

      let agents = clearOverlaps(net, [...spawnAgents(net, budget.cars, true), ...spawnAgents(net, budget.people, false)], hero);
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
        deco: program(gl, DECO_VS, DECO_FS),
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
      // Sensor demográfico: pedestres simulados por 100 m de cada via, de 0 a 255, uma via por texel (64 por linha).
      const dn = [64, Math.ceil(net.paths.length / 64)];
      const density = new Uint8Array(dn[0] * dn[1]);
      const tex = texture(0, 0);
      const sense = () => {
        const n = new Float32Array(net.paths.length);
        for (const a of agents) if (!a.car) n[a.path]++;
        n.forEach((k, i) => {
          const x = 1 - Math.exp((-k * 100) / Math.max(net.paths[i].len, 30) / 1.5);
          density[i] = Math.round(density[i] * 0.6 + x * 255 * 0.4); // suaviza entre leituras
        });
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, dn[0], dn[1], 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, density);
      };
      sense();
      const deco = decoVertices(city, net, Math.random, budget.trees);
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
        deco: upload(deco, gl.STATIC_DRAW),
      };
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // cores pré-multiplicadas
      gl.polygonOffset(1, 1); // faces um pouco atrás: as arestas por cima delas sempre aparecem

      // Alvos de desenho: a cena em resolução cheia (com profundidade), dois de 1/4 para o brilho e a cena de dia (mesma
      // profundidade), desenhada só durante a passagem em blocos.
      type Alvo = { f: WebGLFramebuffer | null; t: WebGLTexture | null; r: WebGLRenderbuffer | null; w: number; h: number };
      let alvos: Alvo[] = [];
      const alvo = (w: number, h: number, depth: boolean | WebGLRenderbuffer | null): Alvo => {
        const t = texture(w, h), f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        let r: WebGLRenderbuffer | null = null;
        if (depth !== true && depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
        else if (depth) {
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
        const sc = alvo(el.width, el.height, true);
        alvos = [sc, alvo(qw, qh, false), alvo(qw, qh, false), alvo(el.width, el.height, sc.r)];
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
      // Efeitos animados pelo passeio: onda da abertura, rota, dia, glitch, sensor demográfico, anel.
      const fx = { grow: -900, route: 0, glow: 0.3, dayT: 0, glitch: 0, heat: 0, ring: 0 };
      // Pedestres com etiqueta (código e velocidade) no sensor demográfico.
      let tagged: Agente[] = [];
      const speed = new Intl.NumberFormat(document.documentElement.lang || "pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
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
        const grow = { grow: fx.grow, gro, alt: cam.dist * Math.sin((cam.el * Math.PI) / 180), hsz: [size[0] / 2, size[1] / 2] };
        const ringOn = typeof phase === "number" ? fx.ring : 0;
        const ringAt = typeof phase === "number" ? marcos[phase] : [0, 0];

        const [sc, b1, b2, dy] = alvos;
        const full = fx.dayT >= 1 ? 1 : 0, mixing = fx.dayT > 0 && fx.dayT < 1;
        /** A cena inteira no alvo, de noite (lum 0) ou de dia (lum 1). */
        const scene = (to: Alvo, lum: number) => {
          gl.bindFramebuffer(gl.FRAMEBUFFER, to.f);
          gl.viewport(0, 0, to.w, to.h);
          const sky = lum ? [DAY_SKY, DAY_SKY, DAY_SKY] : NIGHT_RGB;
          gl.clearColor(sky[0], sky[1], sky[2], 0); // alfa 0: nada brilha onde só há fundo
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.disable(gl.BLEND); // o chão grava o alfa do brilho como está
          const roadAttrs: [string, number, number][] = [["r", 4, 0], ["s", 4, 4], ["z", 1, 8]];
          let off = bind(progs.road, bufs.road, roadAttrs, RIBBON, m);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.uniform1i(uni(progs.road, "dens"), 0);
          sets(progs.road, { ...grow, lum, heat: fx.heat, dn, ring: [ringAt[0], ringAt[1], (time * 90) % 220, lum ? 0 : ringOn] });
          gl.drawArrays(gl.TRIANGLES, 0, geo.bridgeFrom); // chão, sem profundidade: o resto cobre
          gl.enable(gl.DEPTH_TEST); // tabuleiros das pontes, no alto: com profundidade
          gl.drawArrays(gl.TRIANGLES, geo.bridgeFrom, geo.ribbons.length / RIBBON - geo.bridgeFrom);
          off();
          gl.enable(gl.BLEND);

          // Arestas, linhas soltas e modelos primeiro; as fachadas translúcidas vêm depois e apagam o que fica atrás delas.
          off = bind(progs.line, bufs.line, [["p", 4, 0]], 4, m);
          sets(progs.line, { ...grow, lum, maxH: Math.min(geo.maxH, 60), heat: fx.heat });
          gl.drawArrays(gl.LINES, 0, geo.lines.length / 4);
          off();
          off = bind(progs.deco, bufs.deco, [["p", 4, 0], ["q", 3, 4]], 7, m);
          sets(progs.deco, { ...grow, lum, time, clock: net.clock });
          gl.drawArrays(gl.LINES, 0, deco.length / 7);
          off();
          if (people) {
            off = bind(progs.model, bufs.mLine, [["p", 4, 0]], 4, m);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, mLines.subarray(0, nl * 4));
            sets(progs.model, { tri: 0, lum });
            gl.drawArrays(gl.LINES, 0, nl);
            off();
            gl.enable(gl.POLYGON_OFFSET_FILL);
            off = bind(progs.model, bufs.mTri, [["p", 4, 0]], 4, m);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, mTris.subarray(0, nt * 4));
            sets(progs.model, { tri: 1, lum });
            gl.drawArrays(gl.TRIANGLES, 0, nt);
            off();
          }
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.depthMask(false);
          off = bind(progs.face, bufs.face, [["p", 4, 0], ["u", 1, 4]], 5, m);
          sets(progs.face, { ...grow, lum, heat: fx.heat });
          gl.drawArrays(gl.TRIANGLES, 0, geo.faces.length / 5);
          off();
          gl.disable(gl.POLYGON_OFFSET_FILL);

          if (people) {
            off = bind(progs.agent, bufs.agent, [["g", 4, 0]], 4, m);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
            sets(progs.agent, { dpr });
            gl.drawArrays(gl.POINTS, 0, verts.length / 4); // luzes dos veículos e pessoas, vistas do alto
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
        };
        const people = fx.grow > 2500;
        scene(sc, full);
        if (mixing) scene(dy, 1); // os dois só na passagem
        if (!full) { // de dia, nada brilha
          // Brilho em 1/4: limiar, depois duas gaussianas (raio curto e longo).
          post(progs.bright, b1, [["t", sc.t]], { px: [1 / sc.w, 1 / sc.h] });
          for (const spread of [1, 2.2]) {
            post(progs.blur, b2, [["t", b1.t]], { dir: [spread / b1.w, 0] });
            post(progs.blur, b1, [["t", b2.t]], { dir: [0, spread / b1.h] });
          }
        }
        post(progs.compose, null, [["scene", sc.t], ["bloom", b1.t], ["dayTex", dy.t]], {
          res: [el.width, el.height], time: time % 1000, dayT: fx.dayT, glitch: fx.glitch, bw: 1 - full,
        });
        const day = fx.dayT > 0.5;

        // Etiquetas dos pedestres no sensor: código e velocidade, presas ao ponto.
        tagged.forEach((a, i) => {
          const n = pTags.current[i];
          if (!n) return;
          const [x, y] = agentPose(net, a);
          const p = fx.heat > 0.5 ? project(m, x, y, 1.6) : null;
          const on = p !== null && p[0] > 0.02 && p[0] < 0.98 && p[1] > 0.08 && p[1] < 0.95;
          n.style.opacity = on ? "1" : "0";
          if (on) {
            n.style.transform = `translate3d(${(p[0] * W).toFixed(1)}px,${(p[1] * H).toFixed(1)}px,0)`;
            n.lastChild!.textContent = `P-${String(agents.indexOf(a)).padStart(4, "0")} · ${speed.format(a.u)} m/s`;
          }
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
        put("cap", day ? `${AVENIDA.name}. ${labels.day}.` : phase === "street" ? `${AVENIDA.name}. ${Math.round(hero.u * 3.6)} km/h.`
          : phase === "low" ? `${labels.low}. ${AVENIDA.name}.` : phase === "heat" ? `${labels.heat}. ${local.bairro}. ${labels.simulated}.`
          : phase === "intro" || phase === "aerial" ? `${labels.aerial}. ${local.bairro}.` : `${MARCOS[phase].name}.`);
        put("fov", cam.fov.toFixed(1));
        put("hdg", String(Math.round((((cam.az % 360) + 360) % 360))).padStart(3, "0"));
        put("rng", String(Math.round(cam.dist)));
        const pr = tl?.progress() ?? 0, dur = tl?.duration() ?? 0;
        const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
        put("loop", `${mmss(pr * dur)} / ${mmss(dur)}`);
        if (hud.current.bar) hud.current.bar.style.transform = `scaleX(${pr.toFixed(4)})`;
        if (hud.current.altMark) hud.current.altMark.style.transform = `translateY(${(Math.min(1, Math.sqrt(alt / 3200)) * -100).toFixed(2)}cqh)`;
      };

      /** Câmera atrás do ônibus, com a direção suavizada (na esquina a rua muda de rumo num ponto só). */
      const follow = (dt: number) => {
        const [bx, by, hx, hy] = agentPose(net, hero);
        const k = Math.min(1, dt * 2.5);
        heroDir[0] += (hx - heroDir[0]) * k;
        heroDir[1] += (hy - heroDir[1]) * k;
        const l = Math.hypot(heroDir[0], heroDir[1]) || 1;
        const dx = heroDir[0] / l, dy = heroDir[1] / l;
        chase = { tx: bx + dx * RUA.ahead, ty: by + dy * RUA.ahead, az: (Math.atan2(-dx, dy) * 180) / Math.PI, el: RUA.el, dist: RUA.dist, fov: RUA.fov };
      };
      const snapHero = () => { const [, , hx, hy] = agentPose(net, hero); heroDir[0] = hx; heroDir[1] = hy; follow(0); };

      resize();
      snapHero();
      draw();
      setReady(true);
      window.addEventListener("resize", resize);

      // Laço no ticker do GSAP (o mesmo do passeio). FPS medido a cada 0,5 s.
      let frames = 0, since = performance.now(), slow = 0, sensed = 0;
      const tick = (_time: number, deltaTime: number) => {
        if (document.hidden) return;
        const dt = Math.min(deltaTime / 1000, 0.1);
        stepAgents(net, agents, dt);
        agentVertices(net, agents, verts);
        follow(dt);
        if (fx.heat > 0 && (sensed += dt) > 0.5) { sensed = 0; sense(); }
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
        agents = clearOverlaps(net, agents, hero); // ninguém fica em cima do ônibus que volta ao ponto
        verts = agentVertices(net, agents);
        count();
        hero.v = 0; // o ônibus espera no ponto até a câmera pousar atrás dele: o quadro do dia é sempre o mesmo
        snapHero();
        const t = gsap.timeline({ onComplete: volta }); // nova a cada volta: as partidas são lidas da câmera de agora
        if (first) {
          first = false;
          Object.assign(orbit, { ...TOPO, el: 40, dist: TOPO.dist * 1.6, az: TOPO.az - 40 }); // drone mais alto que desce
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
        // O dia: a mesma cena 3D clara entra em blocos com glitch, fica e sai do mesmo jeito; o ônibus segue parado.
        t.to(fx, { glitch: 1, duration: 0.08 });
        t.fromTo(fx, { dayT: 0 }, { dayT: 1, duration: 0.5, ease: "steps(10)" }, "<");
        t.to(fx, { glitch: 0, duration: 0.5, ease: "power2.out" });
        t.to({}, { duration: DAY_MS / 1000 - 1.1 });
        t.to(fx, { glitch: 1, duration: 0.08 });
        t.to(fx, { dayT: 0, duration: 0.45, ease: "steps(9)" }, "<");
        t.to(fx, { glitch: 0, duration: 0.3 });
        t.call(() => { hero.v = 9; });
        t.to({}, { duration: 6 });
        // Voo rasante: sobe um pouco do ônibus e corre baixo sobre a rota.
        t.call(() => { Object.assign(orbit, cam); view.mix = 0; phase = "low"; });
        t.to(orbit, { ...along(500, 14, 260), fov: 50, duration: 3.2, ease: "power2.inOut" });
        t.to(orbit, { ...along(1300, 10, 220), duration: 4.5, ease: "none" });
        // Sensor demográfico: as vias acendem pela densidade de pedestres simulados; alguns ganham etiqueta.
        t.call(() => {
          phase = "heat";
          const walkers = agents.filter((a) => { if (a.car) return false; const [x, y] = agentPose(net, a); return Math.hypot(x - TOPO.tx, y - TOPO.ty) < 320; }); // no quadro
          tagged = Array.from({ length: Math.min(TAGS, walkers.length) }, (_, i) => walkers[Math.floor(((i + 0.5) * walkers.length) / TAGS)]);
        });
        t.to(orbit, { tx: TOPO.tx, ty: TOPO.ty, az: "+=30", el: 34, dist: 1000, fov: 44, duration: 3, ease: "power2.inOut" });
        glitch(t);
        t.to(fx, { heat: 1, duration: 0.01 }, "<");
        t.call(() => box.current?.setAttribute("data-sensor", ""));
        t.to(orbit, { az: "+=18", duration: 4.4, ease: "none" });
        glitch(t);
        t.to(fx, { heat: 0, duration: 0.01 }, "<");
        t.call(() => { box.current?.removeAttribute("data-sensor"); tagged = []; pTags.current.forEach((n) => n && (n.style.opacity = "0")); });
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- local, MARCOS e AVENIDA vêm de LOCAIS[id] (constante): id basta
  }, [src, id, labels.vehicles, labels.people, labels.aerial, labels.day, labels.simulated, labels.buildings, labels.roads, labels.heat, labels.low]);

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
      <p className="cidade-intro" aria-hidden="true"><span>{labels.intro} <em>{local.cidade}</em>?</span></p>
      <div className="cidade-marcos" aria-hidden="true">
        {Array.from({ length: TAGS }, (_, i) => (
          <span key={i} className="cidade-p" ref={(n) => { pTags.current[i] = n; }}><span /></span>
        ))}
      </div>
      {/* HUD no molde do vídeo: cantoneiras, setor e hora no alto, régua de altitude, marcos, legenda, câmera e volta embaixo. */}
      <div className="cidade-hud" aria-hidden="true">
        <i className="c tl" /><i className="c tr" /><i className="c bl" /><i className="c br" />
        <p className="h-top"><span>RX · {local.bairro}</span> <span ref={(n) => { hud.current.top = n; }} /></p>
        <div className="h-tl"><small>{labels.sector} · {local.cidade} {local.uf}</small><b>{local.bairro}</b><span ref={(n) => { hud.current.coords = n; }} /><span ref={(n) => { hud.current.alt = n; }} /></div>
        <div className="h-tr"><small>{labels.time} · BRT</small><b ref={(n) => { hud.current.time = n; }} />
          <span>{labels.fps} <span ref={(n) => { hud.current.fps = n; }}>—</span></span>
          <span>{labels.sim} · <span ref={(n) => { hud.current.sim = n; }} /></span></div>
        <div className="h-rl"><i ref={(n) => { hud.current.altMark = n; }}><span>ALT</span></i></div>
        <ol className="h-bl"><li>{labels.landmarks}</li>
          {MARCOS.map((m, i) => (
            <li key={m.osm} ref={(n) => { rows.current[i] = n; }}><span>S{i + 1}</span><span>{m.name}</span><em /></li>
          ))}
        </ol>
        {/* Legenda do sensor demográfico: rampa LOW–HIGH e o aviso de dado simulado. */}
        <p className="h-sn"><span>{labels.heat}</span><span>LOW</span><i /><span>HIGH</span><span>{labels.simulated}</span></p>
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
/* Etiqueta de pedestre no sensor: ponto, linha-guia e código · velocidade. */
.cidade-p{position:absolute;left:0;top:0;opacity:0;will-change:transform}
.cidade-p::before{content:"";position:absolute;left:-2px;top:-2px;width:4px;height:4px;border:1px solid #ff4d4f}
.cidade-p::after{content:"";position:absolute;left:0;bottom:0;width:18px;height:1px;background:#ff4d4f;transform:rotate(-40deg);transform-origin:0 0}
.cidade-p>span{display:block;transform:translate(14px,calc(-100% - 12px));white-space:nowrap;padding:1px 4px;background:#0b0c0f;border-left:1px solid #ff4d4f;
  font:500 9px/1.3 var(--font-mono),monospace;letter-spacing:.1em;color:#f3f3f3;font-variant-numeric:tabular-nums}
/* Contraste por fundo sólido no near-black do site, sem blur nem transparência (DNA §2; Playbook WebGL M5). */
.cidade-hud{font:500 10px/1.35 var(--font-mono),monospace;letter-spacing:.12em;text-transform:uppercase;color:#f3f3f3;font-variant-numeric:tabular-nums;pointer-events:none}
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
.h-sn{position:absolute;left:50%;bottom:36px;transform:translateX(-50%);margin:0;display:none;align-items:center;gap:6px;white-space:nowrap;font-size:9px}
.h-sn span:first-child{color:#ff4d4f}.h-sn span:last-child{color:rgb(243 243 243 / .6)}
.h-sn i{width:120px;height:6px;background:linear-gradient(90deg,#290709,#ff4d4f 55%,#ffdbd6)}
.cidade[data-sensor] .h-sn{display:flex}
.h-cap{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);margin:0;white-space:nowrap;text-transform:none;letter-spacing:.04em;font-size:11px}
.h-cap span:first-child{color:#ff4d4f}
.h-br{position:absolute;right:14px;bottom:12px;margin:0;display:flex;gap:12px}
.h-br div{display:grid;justify-items:end;gap:1px}
.h-br dt{font-size:9px;color:rgb(243 243 243 / .55)}.h-br dd{margin:0;font-size:14px}
.h-pg{position:absolute;left:0;right:0;bottom:-12px;height:1px;background:rgb(243 243 243 / .18)}
.h-pg i{position:absolute;inset:0;background:#ff4d4f;transform-origin:0 0;transform:scaleX(0)}
.h-pg span{position:absolute;right:0;top:3px;font-size:9px;color:rgb(243 243 243 / .6)}
/* Abaixo da barra de progresso da volta, sem cobri-la. */
.cidade-credit{position:absolute;right:var(--pad,16px);bottom:calc(var(--pad,16px) + 18px);margin:0;padding:1px 4px;background:#0b0c0f;width:fit-content;max-width:calc(100% - 2 * var(--pad,16px));text-align:right;font:500 10px/1.4 var(--font-mono),monospace;color:rgb(243 243 243 / .6)}
.cidade-credit a{color:inherit;text-decoration:none;pointer-events:auto}
@media (max-width:720px){.cidade-credit{bottom:calc(var(--pad,16px) + 28px)}.cidade-hud{inset:calc(var(--pad,16px) + 96px) var(--pad,16px) 132px}.h-bl,.h-br,.h-tr>span,.h-top,.h-pg span{display:none}
  .h-cap{max-width:100%;overflow:hidden;text-overflow:ellipsis}.cidade-credit{bottom:72px}.cidade-tag{left:16px;top:34%}}
`;
