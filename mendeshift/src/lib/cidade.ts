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

/**
 * Geometria em metros, centrada na caixa (x leste, y norte, z para cima).
 * lines: pares de vértices (x, y, z) das arestas dos prédios.
 * ribbons: triângulos (x, y, lado -1..1, classe) das faixas das ruas, no chão.
 */
export function cidadeGeometry(c: Cidade, maxBuildings = Infinity) {
  const [w, s, e, n] = c.bbox;
  const mid = (((s + n) / 2) * Math.PI) / 180;
  const sx = (e - w) * 111320 * Math.cos(mid);
  const sy = (n - s) * 110540;
  const X = (q: number) => (q / 65535 - 0.5) * sx;
  const Y = (q: number) => (q / 65535 - 0.5) * sy;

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
