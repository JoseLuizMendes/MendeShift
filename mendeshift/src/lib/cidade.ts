/**
 * Leitura do binário gerado por scripts/cidade-osm.mjs e montagem da geometria da cena 3D
 * (sala AI Exploration). Puro: sem DOM nem WebGL, para testar no Node.
 */

export type Cidade = {
  /** oeste, sul, leste, norte (graus). */
  bbox: [number, number, number, number];
  buildings: { h: number; pts: Uint16Array }[];
  roads: { c: number; pts: Uint16Array }[];
};

export function decodeCidade(buffer: ArrayBuffer): Cidade {
  const v = new DataView(buffer);
  const bbox = [0, 8, 16, 24].map((o) => v.getFloat64(o, true)) as Cidade["bbox"];
  const nb = v.getUint32(32, true);
  const nr = v.getUint32(36, true);
  let o = 40;
  const read = () => {
    const k = v.getUint8(o);
    const n = v.getUint16(o + 1, true);
    const pts = new Uint16Array(n * 2);
    for (let i = 0; i < n * 2; i++) pts[i] = v.getUint16(o + 3 + i * 2, true);
    o += 3 + n * 4;
    return { k, pts };
  };
  const buildings = Array.from({ length: nb }, () => { const { k, pts } = read(); return { h: k, pts }; });
  const roads = Array.from({ length: nr }, () => { const { k, pts } = read(); return { c: k, pts }; });
  return { bbox, buildings, roads };
}

/** Largura do asfalto por classe de rua, em metros; a classe 4 é a ferrovia (dois trilhos). [ESTIMATIVA] */
export const ROAD_WIDTH = [16, 12, 9, 6, 2.4];
/** Largura da calçada de cada lado, em metros (as pessoas andam no meio dela). */
export const SIDEWALK = 3;

/** Tamanho da caixa em metros e conversão da posição quantizada para metros (centro = 0). */
function metros(c: Cidade) {
  const [w, s, e, n] = c.bbox;
  const mid = (((s + n) / 2) * Math.PI) / 180;
  const sx = (e - w) * 111320 * Math.cos(mid);
  const sy = (n - s) * 110540;
  return { sx, sy, X: (q: number) => (q / 65535 - 0.5) * sx, Y: (q: number) => (q / 65535 - 0.5) * sy };
}

/**
 * Rede das ruas para a simulação de veículos e pessoas. Duas ruas se ligam quando uma ponta
 * cai no mesmo ponto quantizado (mesmo nó do OSM). shortcut: cruzamento no meio da via não liga;
 * ligar exige guardar os nós internos no binário, se a simulação pedir conversões nesses pontos.
 */
export type Rede = {
  paths: { pts: Float32Array; cum: Float32Array; len: number; cls: number }[];
  /** Chave da ponta → [rua, true se a ponta é o início da rua]. */
  links: Map<number, [number, boolean][]>;
  ends: [number, number][];
  /** Calçada livre a cada metro de cada rua, [lado direito, lado esquerdo]: 0 onde a pessoa pisaria no asfalto ou no trilho. */
  walk: [Uint8Array, Uint8Array][];
};

/** Distância do eixo da rua ao meio da calçada (onde as pessoas andam). */
const sidewalkAt = (cls: number) => ROAD_WIDTH[cls] / 2 + SIDEWALK / 2;

export function rede(c: Cidade): Rede {
  const { X, Y } = metros(c);
  const links: Rede["links"] = new Map();
  const ends: Rede["ends"] = [];
  const paths = c.roads.map(({ c: cls, pts }, i) => {
    const k = pts.length / 2;
    const xy = new Float32Array(k * 2);
    const cum = new Float32Array(k);
    for (let j = 0; j < k; j++) {
      xy[j * 2] = X(pts[j * 2]);
      xy[j * 2 + 1] = Y(pts[j * 2 + 1]);
      if (j) cum[j] = cum[j - 1] + Math.hypot(xy[j * 2] - xy[j * 2 - 2], xy[j * 2 + 1] - xy[j * 2 - 1]);
    }
    const key = (j: number) => pts[j * 2] * 65536 + pts[j * 2 + 1];
    ends.push([key(0), key(k - 1)]);
    // Ferrovia (classe 4) só é desenhada: não entra na rede.
    if (cls < 4) for (const [kk, start] of [[key(0), true], [key(k - 1), false]] as const) links.set(kk, [...(links.get(kk) ?? []), [i, start]]);
    return { pts: xy, cum, len: cum[k - 1], cls };
  });

  // Grade de 40 m com os trechos de todas as vias (meia largura + 0,5 m de folga para o corpo), para saber em que
  // asfalto um ponto cai: ninguém anda pelo meio da rua, nem do cruzamento.
  const G = 40, grid = new Map<number, number[]>(), segs: number[] = [];
  const cell = (x: number, y: number) => (Math.floor(x / G) + 512) * 1024 + Math.floor(y / G) + 512;
  paths.forEach(({ pts, cum, cls }) => {
    const h = ROAD_WIDTH[cls] / 2 + 0.5;
    for (let j = 0; j + 1 < cum.length; j++) {
      const [x0, y0, x1, y1] = pts.subarray(j * 2, j * 2 + 4);
      const id = segs.push(x0, y0, x1, y1, h) - 5;
      for (let gx = Math.min(x0, x1) - h; gx < Math.max(x0, x1) + h + G; gx += G)
        for (let gy = Math.min(y0, y1) - h; gy < Math.max(y0, y1) + h + G; gy += G) {
          const k = cell(Math.min(gx, Math.max(x0, x1) + h), Math.min(gy, Math.max(y0, y1) + h));
          const list = grid.get(k);
          if (!list) grid.set(k, [id]);
          else if (list[list.length - 1] !== id) list.push(id);
        }
    }
  });
  const onRoad = (x: number, y: number) => (grid.get(cell(x, y)) ?? []).some((id) => {
    const [x0, y0, x1, y1, h] = segs.slice(id, id + 5);
    const dx = x1 - x0, dy = y1 - y0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) < h;
  });
  const walk = paths.map((p) => [-1, 1].map((side) => {
    const free = new Uint8Array(Math.floor(p.len) + 1);
    if (p.cls < 4) for (let i = 0; i < free.length; i++) { const [x, y] = pose(p, i, side * sidewalkAt(p.cls)); free[i] = onRoad(x, y) ? 0 : 1; }
    return free;
  }) as [Uint8Array, Uint8Array]);
  return { paths, links, ends, walk };
}

/** A pessoa está na calçada (e não no asfalto de uma via) a `s` metros da rua dela? */
const onSidewalk = (net: Rede, a: Agente, s: number) => {
  const free = net.walk[a.path][a.o > 0 ? 1 : 0];
  return free[Math.min(free.length - 1, Math.max(0, Math.round(s)))] === 1;
};

/**
 * Agente da simulação: veículo (faixa da direita) ou pessoa (calçada). `s` em metros ao longo da rua.
 * t: tipo do veículo (0 carro, 1 ônibus, 2 moto). v: velocidade própria; u: a do quadro, depois da fila (m/s).
 * straight: na ponta da rua segue a mais reta (o ônibus que a câmera acompanha).
 */
export type Agente = { car: boolean; t: number; path: number; s: number; dir: 1 | -1; v: number; u: number; o: number; straight?: boolean };

/** Comprimento de cada tipo de veículo, em metros. [ESTIMATIVA] medidas típicas. */
export const VEHICLE_LEN = [4.4, 12, 2];
/** Distância do centro da rua ao centro da faixa da direita, em metros. */
const LANE = 2.2;

/** Veículos preferem as vias principais; pessoas, as ruas locais. Ônibus só nas principais. Velocidade em m/s. [ESTIMATIVA] */
export function spawnAgents(net: Rede, n: number, car: boolean, rand = Math.random): Agente[] {
  const usable = net.paths.map((p, i) => [i, p.len * (car ? [1, 0.8, 0.5, 0.15] : [0.2, 0.4, 0.8, 1])[p.cls]] as const).filter(([, w]) => w > 0);
  const total = usable.reduce((a, [, w]) => a + w, 0);
  return Array.from({ length: total > 0 ? n : 0 }, () => {
    let r = rand() * total;
    const [path] = usable.find(([, w]) => (r -= w) <= 0) ?? usable[usable.length - 1];
    const p = net.paths[path];
    const k = rand();
    const t = car ? (p.cls <= 1 && k < 0.1 ? 1 : k > 0.75 ? 2 : 0) : 0;
    const v = car ? (8 + rand() * 8) * [1.3, 1.15, 1, 0.8][p.cls] * (t === 1 ? 0.7 : 1) : 1 + rand() * 0.8;
    const a: Agente = {
      car, t, path, s: rand() * p.len, dir: rand() < 0.5 ? 1 : -1, v, u: v,
      o: car ? 0 : (rand() < 0.5 ? -1 : 1) * sidewalkAt(p.cls),
    };
    for (let i = 0; !car && i < 20 && !onSidewalk(net, a, a.s); i++) a.s = rand() * p.len; // pessoa nasce na calçada
    return a;
  });
}

/** Direção de marcha (unitária) na ponta `s` da rua, no sentido `dir`. */
function heading(p: Rede["paths"][number], s: number, dir: number): [number, number] {
  const [, , dx, dy] = pose(p, s, 0);
  return [dx * dir, dy * dir];
}

/**
 * Avança `dt` segundos. Fila por rua e sentido: quem chega perto do veículo da frente anda um pouco mais
 * devagar que ele, então ninguém atravessa ninguém. Na ponta da rua, o veículo segue por uma rua ligada ao acaso
 * (ou a mais reta, com `straight`); sem ligação, dá meia-volta. A pessoa fica no trecho de calçada dela: dá meia-volta
 * na beira do asfalto e na ponta da rua, então nunca cruza a pista de um veículo.
 */
export function stepAgents(net: Rede, agents: Agente[], dt: number, rand = Math.random) {
  const lanes = new Map<number, Agente[]>();
  for (const a of agents) {
    a.u = a.v;
    if (!a.car) continue;
    const k = a.path * 2 + (a.dir > 0 ? 1 : 0);
    const lane = lanes.get(k);
    if (lane) lane.push(a);
    else lanes.set(k, [a]);
  }
  for (const lane of lanes.values()) {
    lane.sort((p, q) => (q.s - p.s) * p.dir); // da frente para trás
    for (let i = 1; i < lane.length; i++) {
      const f = lane[i - 1], a = lane[i];
      if (Math.abs(f.s - a.s) < (VEHICLE_LEN[f.t] + VEHICLE_LEN[a.t]) / 2 + 4) a.u = Math.min(a.u, f.u * 0.9);
    }
  }
  for (const a of agents) {
    const from = a.s;
    a.s += a.dir * a.u * dt;
    const p = net.paths[a.path];
    if (a.s >= 0 && a.s <= p.len) {
      // Quem já está fora da calçada (caso raro do sorteio) segue até sair; quem está nela não desce para o asfalto.
      if (!a.car && onSidewalk(net, a, from) && !onSidewalk(net, a, a.s)) { a.s = from; a.dir = a.dir === 1 ? -1 : 1; }
      continue;
    }
    const atEnd = a.s > p.len;
    const extra = Math.min(atEnd ? a.s - p.len : -a.s, p.len);
    const options = a.car ? (net.links.get(net.ends[a.path][atEnd ? 1 : 0]) ?? []).filter(([q]) => q !== a.path) : [];
    if (options.length) {
      let [q, start] = options[Math.floor(rand() * options.length)];
      if (a.straight) {
        const [hx, hy] = heading(p, atEnd ? p.len : 0, a.dir);
        const turn = ([o, st]: [number, boolean]) => { const [x, y] = heading(net.paths[o], st ? 0 : net.paths[o].len, st ? 1 : -1); return hx * x + hy * y; };
        [q, start] = options.reduce((b, o) => (turn(o) > turn(b) ? o : b));
      }
      const np = net.paths[q];
      a.path = q;
      a.dir = start ? 1 : -1;
      a.s = Math.min(start ? extra : np.len - extra, np.len);
      a.s = Math.max(0, a.s);
    } else {
      a.dir = a.dir === 1 ? -1 : 1;
      a.s = atEnd ? p.len - extra : extra;
    }
  }
}

/** Ponto a `s` metros na rua, deslocado `o` metros para a esquerda do sentido da rua, e o sentido (dx, dy). */
function pose(p: Rede["paths"][number], s: number, o: number): [number, number, number, number] {
  let lo = 0, hi = p.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p.cum[m] <= s) lo = m; else hi = m; }
  const seg = p.cum[hi] - p.cum[lo] || 1;
  const t = Math.min(1, Math.max(0, (s - p.cum[lo]) / seg));
  const dx = (p.pts[hi * 2] - p.pts[lo * 2]) / seg, dy = (p.pts[hi * 2 + 1] - p.pts[lo * 2 + 1]) / seg;
  return [p.pts[lo * 2] + dx * seg * t - dy * o, p.pts[lo * 2 + 1] + dy * seg * t + dx * o, dx, dy];
}

/** Posição do agente (faixa da direita ou calçada) e direção de marcha. */
export function agentPose(net: Rede, a: Agente): [number, number, number, number] {
  const [x, y, dx, dy] = pose(net.paths[a.path], a.s, a.car ? -a.dir * LANE : a.o); // Brasil: mão direita
  return [x, y, dx * a.dir, dy * a.dir];
}

/** Rua (até a classe `maxCls`) com o vértice mais perto do ponto: [rua, metros ao longo dela]; -1 se não há. */
export function nearestOnNet(net: Rede, x: number, y: number, maxCls = 3): [number, number] {
  let best: [number, number] = [-1, 0], bd = Infinity;
  net.paths.forEach((p, i) => {
    if (p.cls > maxCls) return;
    for (let j = 0; j < p.cum.length; j++) {
      const d = Math.hypot(p.pts[j * 2] - x, p.pts[j * 2 + 1] - y);
      if (d < bd) { bd = d; best = [i, p.cum[j]]; }
    }
  });
  return best;
}

/**
 * Luzes vistas do alto, um ponto nítido por agente (x, y, tipo): tipo 0 farol (branco, no sentido da rua),
 * 1 lanterna (vermelho, no sentido contrário), 2 pessoa. Sem rastro: nada borra quando a câmera anda.
 */
export function agentVertices(net: Rede, agents: Agente[], out = new Float32Array(agents.length * 3)) {
  agents.forEach((a, i) => {
    const [x, y] = agentPose(net, a);
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = a.car ? (a.dir === 1 ? 0 : 1) : 2;
  });
  return out;
}

/**
 * Peças dos modelos no referencial do veículo (x para a frente, y para a esquerda, z para cima), em metros.
 * caixas: x0 x1 y0 y1 z0 z1 (arestas + faces escuras); aros: centro x y z e raio, no plano x-z (rodas);
 * cabeca: centro e raio (dois aros cruzados); luzes: x, y0, y1, z0, z1, tipo (1 lanterna, 2 farol). [ESTIMATIVA]
 */
type Peca = {
  caixas?: number[][]; aros?: number[][]; cabeca?: number[]; linhas?: number[][]; luzes?: number[][];
};
const PECAS: Peca[] = [
  { // carro
    caixas: [[-2.2, 2.2, -0.9, 0.9, 0.35, 0.95], [-1.25, 0.8, -0.8, 0.8, 0.95, 1.45]],
    aros: [[1.35, 0.92, 0.33, 0.33], [1.35, -0.92, 0.33, 0.33], [-1.35, 0.92, 0.33, 0.33], [-1.35, -0.92, 0.33, 0.33]],
    luzes: [[-2.21, 0.5, 0.85, 0.62, 0.84, 1], [-2.21, -0.85, -0.5, 0.62, 0.84, 1], [2.21, 0.5, 0.85, 0.6, 0.76, 2], [2.21, -0.85, -0.5, 0.6, 0.76, 2]],
  },
  { // ônibus: caixa, faixa das janelas e lanternas grandes
    caixas: [[-6, 6, -1.25, 1.25, 0.4, 3.2]],
    aros: [[4, 1.27, 0.5, 0.5], [4, -1.27, 0.5, 0.5], [-3.8, 1.27, 0.5, 0.5], [-3.8, -1.27, 0.5, 0.5]],
    linhas: [1.7, 2.8].flatMap((z) => [[-6, 1.26, z, 6, 1.26, z], [-6, -1.26, z, 6, -1.26, z], [-6.01, -1.1, z, -6.01, 1.1, z]]),
    luzes: [[-6.02, 0.5, 1.1, 0.7, 1.5, 1], [-6.02, -1.1, -0.5, 0.7, 1.5, 1], [6.02, 0.6, 1.05, 0.6, 0.85, 2], [6.02, -1.05, -0.6, 0.6, 0.85, 2]],
  },
  { // moto com piloto: rodas, quadro, guidão, tronco, cabeça (capacete), pernas e braços
    caixas: [[-0.3, 0.1, -0.2, 0.2, 0.85, 1.45]],
    aros: [[0.65, 0, 0.32, 0.32], [-0.65, 0, 0.32, 0.32]],
    cabeca: [-0.05, 0, 1.63, 0.15],
    linhas: [
      [-0.65, 0, 0.32, -0.2, 0, 0.8], [-0.2, 0, 0.8, 0.45, 0, 0.95], [0.45, 0, 0.95, 0.65, 0, 0.32], [0.45, -0.3, 1.02, 0.45, 0.3, 1.02],
      ...[1, -1].flatMap((y) => [[-0.1, 0.17 * y, 0.85, 0.25, 0.22 * y, 0.7], [0.25, 0.22 * y, 0.7, 0.05, 0.22 * y, 0.4], [0.05, 0.2 * y, 1.4, 0.43, 0.28 * y, 1.02]]),
    ],
    luzes: [[-0.92, -0.08, 0.08, 0.62, 0.74, 1], [0.86, -0.07, 0.07, 0.85, 0.97, 2]],
  },
  { caixas: [[-0.1, 0.1, -0.18, 0.18, 0.9, 1.45]], cabeca: [0, 0, 1.62, 0.12] }, // pessoa (pernas e braços mudam a cada passo)
];

/** Peça → segmentos (x, y, z por ponta) e triângulos (x, y, z, tipo 0 corpo | 1 lanterna | 2 farol), no referencial local. */
function compila({ caixas = [], aros = [], cabeca, linhas = [], luzes = [] }: Peca) {
  const segs: number[] = [], tris: number[] = [];
  const aro = (x: number, y: number, z: number, r: number, plano: "xz" | "yz", n: number) => {
    for (let i = 0; i < n; i++) for (const k of [i, i + 1]) {
      const c = Math.cos((k / n) * 2 * Math.PI) * r, z1 = z + Math.sin((k / n) * 2 * Math.PI) * r;
      segs.push(plano === "xz" ? x + c : x, plano === "xz" ? y : y + c, z1);
    }
  };
  for (const [x0, x1, y0, y1, z0, z1] of caixas) {
    const v = (i: number) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) segs.push(...v(a), ...v(b));
    for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) {
      for (const i of [a, b, c, a, c, d]) tris.push(...v(i), 0);
    }
  }
  for (const [x, y, z, r] of aros) aro(x, y, z, r, "xz", 8);
  if (cabeca) { const [x, y, z, r] = cabeca; aro(x, y, z, r, "xz", 6); aro(x, y, z, r, "yz", 6); }
  for (const l of linhas) segs.push(...l);
  for (const [x, y0, y1, z0, z1, k] of luzes) tris.push(x, y0, z0, k, x, y1, z0, k, x, y1, z1, k, x, y0, z0, k, x, y1, z1, k, x, y0, z1, k);
  return { segs: new Float32Array(segs), tris: new Float32Array(tris) };
}
const MODELOS = PECAS.map(compila);
/** Pontas dos 4 segmentos móveis da pessoa (2 pernas, 2 braços). */
const LIMBS = 8;

/** Até onde da câmera (m) os modelos são montados; mais longe, só os pontos de luz aparecem. */
export const MODEL_RANGE = { vehicle: 700, person: 250 };

/** Tamanho dos buffers dos modelos (floats de linhas, floats de triângulos) com todos os agentes perto. */
export function modelCapacity(agents: Agente[]): [number, number] {
  return agents.reduce(([l, t], a) => {
    const m = MODELOS[a.car ? a.t : 3];
    return [l + (m.segs.length / 3 + (a.car ? 0 : LIMBS)) * 4, t + m.tris.length];
  }, [0, 0]);
}

/**
 * Modelos 3D dos agentes perto da câmera (`eye`, no chão), no espaço da cena.
 * lines: (x, y, z, 0 veículo | 1 pessoa) por ponta; tris: (x, y, z, tipo 1 lanterna | 2 farol | 3 corpo).
 * Devolve quantos vértices de cada.
 */
export function modelVertices(net: Rede, agents: Agente[], eye: readonly [number, number], lines: Float32Array, tris: Float32Array): [number, number] {
  let nl = 0, nt = 0;
  for (const a of agents) {
    const [x, y, hx, hy] = agentPose(net, a);
    if (Math.hypot(x - eye[0], y - eye[1]) > (a.car ? MODEL_RANGE.vehicle : MODEL_RANGE.person)) continue;
    const put = (lx: number, ly: number, lz: number, k: number, out: Float32Array, o: number) => {
      out[o] = x + lx * hx - ly * hy;
      out[o + 1] = y + lx * hy + ly * hx;
      out[o + 2] = lz;
      out[o + 3] = k;
    };
    const { segs, tris: t } = MODELOS[a.car ? a.t : 3];
    const kind = a.car ? 0 : 1;
    for (let i = 0; i < segs.length; i += 3, nl++) put(segs[i], segs[i + 1], segs[i + 2], kind, lines, nl * 4);
    for (let i = 0; i < t.length; i += 4, nt++) put(t[i], t[i + 1], t[i + 2], t[i + 3] || 3, tris, nt * 4);
    if (a.car) continue;
    // Passada de ~1,4 m: pernas e braços balançam em oposição.
    const w = Math.sin(a.s * 4.5) * 0.28;
    for (const side of [1, -1]) {
      put(0, 0.09 * side, 0.9, 1, lines, nl++ * 4);
      put(w * side, 0.11 * side, 0.02, 1, lines, nl++ * 4);
      put(0, 0.2 * side, 1.4, 1, lines, nl++ * 4);
      put(-w * side * 0.7, 0.24 * side, 0.95, 1, lines, nl++ * 4);
    }
  }
  return [nl, nt];
}

/** O polígono (em metros) contém o ponto? */
function contains(xy: [number, number][], x: number, y: number) {
  let c = false;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    const [xi, yi] = xy[i], [xj, yj] = xy[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/**
 * Triângulos (índices) de um contorno simples anti-horário, por corte de orelhas; saem anti-horários (de frente para cima).
 * shortcut: O(n³) no pior caso; os contornos têm poucas dezenas de pontos. Contorno degenerado: o resto vira leque.
 */
export function earcut(xy: readonly (readonly [number, number])[]): number[] {
  const idx = xy.map((_, i) => i), out: number[] = [];
  const cross = (a: number, b: number, c: number) => (xy[b][0] - xy[a][0]) * (xy[c][1] - xy[a][1]) - (xy[b][1] - xy[a][1]) * (xy[c][0] - xy[a][0]);
  const inside = (p: number, a: number, b: number, c: number) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  for (let cut = true; idx.length > 3 && cut; ) {
    cut = false;
    for (let i = 0; i < idx.length && !cut; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (cross(a, b, c) <= 0 || idx.some((p) => p !== a && p !== b && p !== c && inside(p, a, b, c))) continue;
      out.push(a, b, c);
      idx.splice(i, 1);
      cut = true;
    }
  }
  for (let i = 1; i + 1 < idx.length; i++) out.push(idx[0], idx[i], idx[i + 1]);
  return out;
}

/** Luz do sol vinda do norte-nordeste (hemisfério sul), no plano. */
const SUN = [0.45, 0.89];
/** Valor de u nos triângulos do telhado (o shader troca janela por laje ou telha). */
export const ROOF = -1000;

/**
 * Geometria em metros, centrada na caixa (x leste, y norte, z para cima).
 * lines: pares de vértices (x, y, z, marco 0|1) das arestas dos prédios.
 * faces: triângulos das paredes e, depois de todas elas, dos telhados (x, y, z, luz + 2 × marco, u);
 *   u = metros ao longo do contorno (janelas), ROOF no telhado.
 * ribbons: triângulos (x, y, metros do eixo, classe, metros ao longo da rua) do chão. Primeiro o terreno (classe -1,
 *   a caixa toda, da cor do fundo), depois as calçadas
 *   (classe + 10), depois o asfalto da via menor para a maior: desenhado nessa ordem, o asfalto cobre a calçada e a via
 *   principal cobre a menor no cruzamento. Classe 4 (ferrovia) sem calçada. Cada trecho passa da ponta meia largura do
 *   asfalto: cobre a emenda das curvas.
 * marks: pontos (m) dos marcos; o prédio que contém cada um sai realçado e `markH` dá a altura dele (0 sem prédio).
 * Os `maxBuildings` maiores ganham faces; até `maxLines` prédios ganham arestas (os menores, só o contorno em linha:
 * densidade no horizonte sem triângulos). Sem `sidewalks`, o chão leva só o asfalto (um terço dos triângulos).
 */
export function cidadeGeometry(c: Cidade, maxBuildings = Infinity, marks: readonly (readonly [number, number])[] = [],
  { maxLines = maxBuildings, sidewalks = true }: { maxLines?: number; sidewalks?: boolean } = {}) {
  const { sx, sy, X, Y } = metros(c);

  const buildings = c.buildings.slice(0, Math.max(maxBuildings, maxLines)).map(({ h, pts }) => {
    const xy = Array.from({ length: pts.length / 2 }, (_, i) => [X(pts[i * 2]), Y(pts[i * 2 + 1])] as [number, number]);
    // Anti-horário visto de cima: as paredes ficam de frente para fora (gl_FrontFacing).
    const area = xy.reduce((a, [x0, y0], i) => { const [x1, y1] = xy[(i + 1) % xy.length]; return a + x0 * y1 - x1 * y0; }, 0);
    return { h, xy: area < 0 ? xy.reverse() : xy };
  });
  const marked = marks.map(([x, y]) => buildings.findIndex(({ xy }) => contains(xy, x, y)));

  const solid = Math.min(buildings.length, maxBuildings);
  const roofs = buildings.slice(0, solid).map(({ xy }) => earcut(xy));
  const count = (n: number) => buildings.slice(0, n).reduce((a, b) => a + b.xy.length, 0);
  const edges = count(solid);
  const lines = new Float32Array(count(Math.min(buildings.length, maxLines)) * 24);
  const faces = new Float32Array(edges * 30 + roofs.reduce((a, r) => a + r.length, 0) * 5);
  let o = 0, f = 0, r = edges * 30; // telhados depois de todas as paredes
  let maxH = 1;
  buildings.forEach(({ h, xy }, b) => {
    maxH = Math.max(maxH, h);
    const flag = marked.includes(b) ? 1 : 0;
    const face = b < solid;
    for (const i of roofs[b] ?? []) { faces.set([xy[i][0], xy[i][1], h, 0.999 + 2 * flag, ROOF], r); r += 5; }
    let u = (b * 7.31) % 40; // cada prédio começa as janelas num ponto diferente
    xy.forEach(([x0, y0], i) => {
      const [x1, y1] = xy[(i + 1) % xy.length];
      if (b < maxLines) { lines.set([x0, y0, 0, flag, x1, y1, 0, flag, x0, y0, h, flag, x1, y1, h, flag, x0, y0, 0, flag, x0, y0, h, flag], o); o += 24; } // base, topo, quina
      if (!face) return;
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      const light = Math.min(0.999, 0.5 + 0.5 * (((y1 - y0) / len) * SUN[0] - ((x1 - x0) / len) * SUN[1]));
      const w = light + 2 * flag;
      const a = [x0, y0, 0, w, u], bb = [x1, y1, 0, w, u + len], cc = [x1, y1, h, w, u + len], d = [x0, y0, h, w, u];
      faces.set([...a, ...bb, ...cc, ...a, ...cc, ...d], f);
      f += 30;
      u += len;
    });
  });

  const walks: number[] = [], asphalt: number[][] = [[], [], [], [], []];
  for (const { c: cls, pts } of c.roads) {
    const half = ROAD_WIDTH[cls] / 2;
    let along = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const x0 = X(pts[i]), y0 = Y(pts[i + 1]), x1 = X(pts[i + 2]), y1 = Y(pts[i + 3]);
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
      // Faixa entre `from` e `to` metros do eixo (esquerda +), com o trecho esticado `ext` metros em cada ponta.
      const strip = (out: number[], from: number, to: number, k: number, ext: number) => {
        const v = (x: number, y: number, o: number, s: number) => [x - uy * o, y + ux * o, o, k, s];
        const [ax, ay, bx, by] = [x0 - ux * ext, y0 - uy * ext, x1 + ux * ext, y1 + uy * ext];
        const a = v(ax, ay, to, along - ext), b = v(ax, ay, from, along - ext);
        const d = v(bx, by, to, along + len + ext), e = v(bx, by, from, along + len + ext);
        out.push(...a, ...b, ...d, ...d, ...b, ...e);
      };
      if (cls < 4 && sidewalks) for (const side of [1, -1]) strip(walks, half * side, (half + SIDEWALK) * side, cls + 10, 0);
      strip(asphalt[cls], -half, half, cls, half);
      along += len;
    }
  }
  const [gx, gy] = [sx / 2, sy / 2];
  const ground = [[-gx, -gy], [gx, -gy], [gx, gy], [-gx, -gy], [gx, gy], [-gx, gy]].flatMap(([x, y]) => [x, y, 0, -1, 0]);
  const ribbons = new Float32Array([...ground, ...walks, ...asphalt.reverse().flat()]);
  return { size: [sx, sy] as const, lines, faces, ribbons, maxH, markH: marked.map((b) => (b >= 0 ? buildings[b].h : 0)) };
}

/** Câmera em órbita: alvo no chão, azimute e elevação em graus, distância em metros. */
export type Orbita = { tx: number; ty: number; az: number; el: number; dist: number };

/** Matriz projeção × vista (coluna principal, como o WebGL espera). */
export function viewProjection(cam: Orbita, aspect: number, fovDeg = 40): Float32Array {
  const az = (cam.az * Math.PI) / 180, el = (cam.el * Math.PI) / 180;
  const eye = [cam.tx + cam.dist * Math.cos(el) * Math.sin(az), cam.ty - cam.dist * Math.cos(el) * Math.cos(az), cam.dist * Math.sin(el)];
  const target = [cam.tx, cam.ty, 0];
  const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]);
  const norm = (a: number[]) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const zA = norm(sub(eye, target));
  const xA = norm(cross([0, 0, 1], zA));
  const yA = cross(zA, xA);
  // Perto o bastante para a câmera na rua (dist ~40 m) e longe o bastante para ver o bairro todo dela.
  const near = Math.min(10, Math.max(1, cam.dist * 0.03)), far = Math.max(cam.dist * 4, 4000);
  const f = 1 / Math.tan((fovDeg * Math.PI) / 360);
  const p = [f / aspect, f, (far + near) / (near - far), (2 * far * near) / (near - far)];
  const view = [
    [xA[0], xA[1], xA[2], -dot(xA, eye)],
    [yA[0], yA[1], yA[2], -dot(yA, eye)],
    [zA[0], zA[1], zA[2], -dot(zA, eye)],
  ];
  // Linhas da projeção × vista, gravadas por coluna.
  const rows = [view[0].map((v) => v * p[0]), view[1].map((v) => v * p[1]), [...view[2].map((v, i) => v * p[2] + (i === 3 ? p[3] : 0))], view[2].map((v) => -v)];
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) out[col * 4 + row] = rows[row][col];
  return out;
}

/** Metros na cena → latitude e longitude (para o HUD). */
export function toLatLon(c: Cidade, size: readonly [number, number], x: number, y: number): [number, number] {
  const [w, s, e, n] = c.bbox;
  return [s + (y / size[1] + 0.5) * (n - s), w + (x / size[0] + 0.5) * (e - w)];
}

/** Metros na cena ← latitude e longitude (pontos do OSM). */
export function toMeters(c: Cidade, size: readonly [number, number], lat: number, lon: number): [number, number] {
  const [w, s, e, n] = c.bbox;
  return [((lon - w) / (e - w) - 0.5) * size[0], ((lat - s) / (n - s) - 0.5) * size[1]];
}

/** Ponto da cena → tela (0..1, a partir do canto de cima à esquerda) e distância da câmera; null se está atrás dela. */
export function project(m: Float32Array, x: number, y: number, z: number): [number, number, number] | null {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w < 1) return null;
  return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2, (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2, w];
}
