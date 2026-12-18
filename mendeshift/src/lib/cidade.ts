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

/** Largura da faixa de brilho por classe de rua, em metros. */
export const ROAD_WIDTH = [16, 12, 9, 6];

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
};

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
    for (const [kk, start] of [[key(0), true], [key(k - 1), false]] as const) links.set(kk, [...(links.get(kk) ?? []), [i, start]]);
    return { pts: xy, cum, len: cum[k - 1], cls };
  });
  return { paths, links, ends };
}

/** Agente da simulação: carro (faixa da direita) ou pessoa (calçada). `s` em metros ao longo da rua. */
export type Agente = { car: boolean; path: number; s: number; dir: 1 | -1; v: number; o: number };

/** Carros preferem as vias principais; pessoas, as ruas locais. Velocidade em m/s. [ESTIMATIVA] */
export function spawnAgents(net: Rede, n: number, car: boolean, rand = Math.random): Agente[] {
  const usable = net.paths.map((p, i) => [i, p.len * (car ? [1, 0.8, 0.5, 0.15] : [0.2, 0.4, 0.8, 1])[p.cls]] as const).filter(([, w]) => w > 0);
  const total = usable.reduce((a, [, w]) => a + w, 0);
  return Array.from({ length: total > 0 ? n : 0 }, () => {
    let r = rand() * total;
    const [path] = usable.find(([, w]) => (r -= w) <= 0) ?? usable[usable.length - 1];
    const p = net.paths[path];
    return {
      car, path, s: rand() * p.len, dir: rand() < 0.5 ? 1 : -1,
      v: car ? (8 + rand() * 8) * [1.3, 1.15, 1, 0.8][p.cls] : 1 + rand() * 0.8,
      o: car ? 0 : (rand() < 0.5 ? -1 : 1) * (ROAD_WIDTH[p.cls] / 2 + 1.5),
    };
  });
}

/** Avança `dt` segundos. Na ponta da rua, segue por uma rua ligada ao acaso; sem ligação, dá meia-volta. */
export function stepAgents(net: Rede, agents: Agente[], dt: number, rand = Math.random) {
  for (const a of agents) {
    a.s += a.dir * a.v * dt;
    const p = net.paths[a.path];
    if (a.s >= 0 && a.s <= p.len) continue;
    const atEnd = a.s > p.len;
    const extra = Math.min(atEnd ? a.s - p.len : -a.s, p.len);
    const options = (net.links.get(net.ends[a.path][atEnd ? 1 : 0]) ?? []).filter(([q]) => q !== a.path);
    if (options.length) {
      const [q, start] = options[Math.floor(rand() * options.length)];
      const np = net.paths[q];
      a.path = q;
      a.dir = start ? 1 : -1;
      a.s = Math.min(start ? extra : np.len - extra, np.len);
      a.s = Math.max(0, a.s);
      if (!a.car) a.o = Math.sign(a.o || 1) * (ROAD_WIDTH[np.cls] / 2 + 1.5);
    } else {
      a.dir = a.dir === 1 ? -1 : 1;
      a.s = atEnd ? p.len - extra : extra;
    }
  }
}

/** Ponto a `s` metros na rua, deslocado `o` metros para a esquerda do sentido da rua. */
function pointAt(p: Rede["paths"][number], s: number, o: number): [number, number] {
  let lo = 0, hi = p.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p.cum[m] <= s) lo = m; else hi = m; }
  const seg = p.cum[hi] - p.cum[lo] || 1;
  const t = Math.min(1, Math.max(0, (s - p.cum[lo]) / seg));
  const dx = (p.pts[hi * 2] - p.pts[lo * 2]) / seg, dy = (p.pts[hi * 2 + 1] - p.pts[lo * 2 + 1]) / seg;
  return [p.pts[lo * 2] + dx * seg * t - dy * o, p.pts[lo * 2 + 1] + dy * seg * t + dx * o];
}

/** Rastro do carro, em metros, e quantos pontos ele tem atrás da frente. */
export const TRAIL = 24;
export const TRAIL_POINTS = 4;

/**
 * Pontos (x, y, intensidade, tipo) para desenhar. Carro = cometa: a frente (intensidade 1) e o rastro
 * apagando; tipo 0 farol (branco), 1 lanterna (vermelho, sentido contrário ao da rua). Pessoa = um ponto, tipo 2.
 */
export function agentVertices(net: Rede, agents: Agente[], out = new Float32Array(agents.reduce((a, g) => a + (g.car ? 1 + TRAIL_POINTS : 1) * 4, 0))) {
  let i = 0;
  for (const a of agents) {
    const p = net.paths[a.path];
    const kind = a.car ? (a.dir === 1 ? 0 : 1) : 2;
    const o = a.car ? -a.dir * 2.2 : a.o; // Brasil: mão direita
    for (let j = 0; j <= (a.car ? TRAIL_POINTS : 0); j++) {
      const [x, y] = pointAt(p, Math.min(p.len, Math.max(0, a.s - (a.dir * TRAIL * j) / TRAIL_POINTS)), o);
      out.set([x, y, 1 - j / (TRAIL_POINTS + 1), kind], i);
      i += 4;
    }
  }
  return out;
}

/**
 * Geometria em metros, centrada na caixa (x leste, y norte, z para cima).
 * lines: pares de vértices (x, y, z) das arestas dos prédios.
 * ribbons: triângulos (x, y, lado -1..1, classe) das faixas das ruas, no chão.
 */
export function cidadeGeometry(c: Cidade, maxBuildings = Infinity) {
  const { sx, sy, X, Y } = metros(c);

  const buildings = c.buildings.slice(0, maxBuildings);
  const lines = new Float32Array(buildings.reduce((a, b) => a + b.pts.length * 9, 0));
  let o = 0;
  let maxH = 1;
  const push = (...xyz: number[]) => { lines.set(xyz, o); o += xyz.length; };
  for (const { h, pts } of buildings) {
    maxH = Math.max(maxH, h);
    const k = pts.length / 2;
    for (let i = 0; i < k; i++) {
      const x0 = X(pts[i * 2]), y0 = Y(pts[i * 2 + 1]);
      const j = (i + 1) % k;
      const x1 = X(pts[j * 2]), y1 = Y(pts[j * 2 + 1]);
      push(x0, y0, 0, x1, y1, 0); // base
      push(x0, y0, h, x1, y1, h); // topo
      push(x0, y0, 0, x0, y0, h); // quina
    }
  }

  const segs = c.roads.reduce((a, r) => a + r.pts.length / 2 - 1, 0);
  const ribbons = new Float32Array(segs * 24);
  o = 0;
  for (const { c: cls, pts } of c.roads) {
    const half = ROAD_WIDTH[cls] / 2;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const x0 = X(pts[i]), y0 = Y(pts[i + 1]), x1 = X(pts[i + 2]), y1 = Y(pts[i + 3]);
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      const nx = (-(y1 - y0) / len) * half, ny = ((x1 - x0) / len) * half;
      const a = [x0 + nx, y0 + ny, 1, cls], b = [x0 - nx, y0 - ny, -1, cls];
      const d = [x1 + nx, y1 + ny, 1, cls], f = [x1 - nx, y1 - ny, -1, cls];
      ribbons.set([...a, ...b, ...d, ...d, ...b, ...f], o);
      o += 24;
    }
  }
  return { size: [sx, sy] as const, lines, ribbons, maxH };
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
  const near = 10, far = cam.dist * 4;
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
