/**
 * Gera o arquivo binário das cenas 3D da sala AI Exploration (Cariacica e Vitória).
 * Ruas: OpenStreetMap. Prédios: Overture Maps (OSM + Google Open Buildings + Microsoft ML Buildings),
 * porque o OSM tem só ~230 prédios mapeados em Campo Grande e o Overture tem ~4.500 (~12 mil no recorte ampliado).
 * Licença ODbL; o crédito das fontes aparece na cena.
 *
 * Roda à mão, fora do build:
 *   node scripts/cidade-osm.mjs cariacica                          # ruas e prédios do OSM pela Overpass
 *   node scripts/cidade-osm.mjs cariacica recorte.osm              # lê um XML do OSM já baixado (Overpass ou API /map)
 *   node scripts/cidade-osm.mjs vitoria recorte.osm predios.geojson  # prédios do Overture no lugar dos do OSM
 * Os prédios do Overture saem da CLI oficial (pip install overturemaps), com a caixa do recorte:
 *   overturemaps download --bbox=-40.4005,-20.3505,-40.3715,-20.3325 -f geojson --type=building -o predios.geojson
 *
 * Formato (little-endian), lido por src/lib/cidade.ts:
 *   4 × float64 da caixa (oeste, sul, leste, norte), uint32 nº de prédios, uint32 nº de ruas;
 *   prédio: uint8 altura (m), uint16 n, n × (uint16 x, uint16 y)  — maiores primeiro;
 *   rua:    uint8 classe,     uint16 n, n × (uint16 x, uint16 y)  — classe 4 = ferrovia; 4 bits altos = ponte (PONTES).
 *   opcional, depois das ruas: uint32 nº de áreas, área: uint8 tipo (AREA), uint16 n, n × (uint16 x, uint16 y);
 *   uint32 nº de árvores, árvore: uint16 x, uint16 y.
 * x e y são a posição na caixa quantizada em 0..65535 (~3 cm num recorte de 2 km).
 */
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";

export const RECORTES = {
  // Campo Grande, Cariacica (relação OSM 1875571, Nominatim em 2026-12-18) e os bairros em volta: ~3 × 2 km, para a cidade
  // encher o horizonte como no vídeo de referência (Zeca, 2026-12-18).
  cariacica: { bbox: [-40.4005, -20.3505, -40.3715, -20.3325], out: "public/cidade/cariacica-campo-grande.bin" },
  // Orla de Vitória (escolha do Zeca, 2026-12-19): da Ponte da Passagem (OSM way/51846966) até a Terceira Ponte inteira,
  // com a cabeceira de Vila Velha (way/24617264), e da Reta da Penha à Ilha do Boi. ~3,1 × 6,3 km.
  vitoria: { bbox: [-40.308, -20.3405, -40.278, -20.2835], out: "public/cidade/vitoria-orla.bin" },
};
export const BBOX = RECORTES.cariacica.bbox;
// Tolerância da simplificação, em metros. [ESTIMATIVA] abaixo de ~1 px na vista mais próxima da câmera.
const TOL = { predio: 0.6, via: 1, area: 1.5 };

// 0 principal, 1 secundária, 2 terciária, 3 local; 4 ferrovia (em uso ou desativada, só desenho).
const ROAD_CLASS = { motorway: 0, trunk: 0, primary: 0, secondary: 1, tertiary: 2, residential: 3, unclassified: 3, living_street: 3 };
const RAIL = new Set(["rail", "disused"]);
// Altura padrão por tipo de prédio quando o OSM não tem height nem building:levels. [ESTIMATIVA]: 3 m por andar.
const DEFAULT_HEIGHT = { house: 6, residential: 9, apartments: 15, commercial: 10, retail: 8, industrial: 9, warehouse: 9, church: 14, school: 8, hospital: 12 };

// Pontes com forma própria na cena (src/lib/cidade.ts, PONTE): o nome do OSM → número nos 4 bits altos da classe.
const PONTES = { "Ponte Deputado Darcy Castello de Mendonça": 1, "Ponte da Passagem": 2 };
// Chão especial: 0 areia (praia), 1 grama (parque, jardim), 2 piso (praça, quadra, parquinho, calçadão).
export function areaKind(t) {
  if (t.natural === "beach") return 0;
  if (["park", "garden"].includes(t.leisure) || t.landuse === "grass") return 1;
  if (["pitch", "playground", "sports_centre"].includes(t.leisure) || t.place === "square" || (t.highway === "pedestrian" && t.area === "yes")) return 2;
}

export function roadClass(highway = "", railway = "") {
  return RAIL.has(railway) ? 4 : ROAD_CLASS[highway.replace(/_link$/, "")];
}

export function buildingHeight(tags) {
  const h = parseFloat(tags.height);
  if (h > 0) return h;
  const levels = parseFloat(tags["building:levels"]);
  if (levels > 0) return levels * 3;
  return DEFAULT_HEIGHT[tags.building] ?? 6;
}

const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** XML do OSM → nós e vias com tags. */
export function parseOsm(xml) {
  const nodes = new Map();
  for (const m of xml.matchAll(/<node id="(\d+)"[^>]*?\slat="([-\d.]+)"\s+lon="([-\d.]+)"/g)) nodes.set(m[1], [+m[3], +m[2]]);
  const trees = [];
  for (const m of xml.matchAll(/<node id="\d+"[^>]*?\slat="([-\d.]+)"\s+lon="([-\d.]+)"[^/>]*>([\s\S]*?)<\/node>/g))
    if (/<tag k="natural" v="tree"/.test(m[3])) trees.push([+m[2], +m[1]]);
  const ways = [];
  for (const m of xml.matchAll(/<way id="\d+"[^>]*>([\s\S]*?)<\/way>/g)) {
    const refs = [...m[1].matchAll(/<nd ref="(\d+)"/g)].map((r) => r[1]);
    const tags = Object.fromEntries([...m[1].matchAll(/<tag k="([^"]+)" v="([^"]*)"/g)].map((t) => [t[1], unescape(t[2])]));
    ways.push({ refs, tags });
  }
  return { nodes, ways, trees };
}

/** Prédios do GeoJSON do Overture: anel externo de cada polígono, altura pelo mesmo critério do OSM. */
export function overtureBuildings(geojson) {
  return geojson.features.flatMap(({ geometry, properties: p }) => {
    const polys = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
    const tags = { height: p.height, "building:levels": p.num_floors, building: p.class };
    return polys.map((rings) => ({ h: buildingHeight(tags), pts: rings[0].slice(0, -1) }));
  });
}

/**
 * Douglas-Peucker em [lon, lat]: tira os vértices a menos de `tol` metros da reta entre os vizinhos que ficam.
 * `keep(i)` segura um vértice (ponta de outra via, onde a rede liga). Corta triângulos: o Overture traz contornos com
 * dezenas de vértices em fachada reta.
 * @param {number[][]} pts @param {number} tol @param {(i: number) => boolean} [keep]
 */
export function simplify(pts, tol, keep = () => false) {
  if (pts.length < 3) return pts;
  const [mx, my] = [104000, 110540]; // m por grau perto de 20° S [ESTIMATIVA: esfera, erro < 1 %]
  const out = new Uint8Array(pts.length);
  out[0] = out[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = [pts[a][0] * mx, pts[a][1] * my], [bx, by] = [pts[b][0] * mx, pts[b][1] * my];
    const [dx, dy] = [bx - ax, by - ay], l = Math.hypot(dx, dy) || 1;
    let far = -1, fd = tol;
    for (let i = a + 1; i < b; i++) {
      const d = keep(i) ? Infinity : Math.abs((pts[i][0] * mx - ax) * dy - (pts[i][1] * my - ay) * dx) / l;
      if (d > fd) { fd = d; far = i; }
    }
    if (far >= 0) { out[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => out[i]);
}
/** Anel fechado: parte no vértice 0 e no mais distante dele, simplifica as duas metades. */
const simplifyRing = (ring, tol) => {
  if (ring.length < 5) return ring;
  const d = ring.map((p) => Math.hypot((p[0] - ring[0][0]) * 104000, (p[1] - ring[0][1]) * 110540));
  const k = d.indexOf(Math.max(...d));
  const out = [...simplify(ring.slice(0, k + 1), tol).slice(0, -1), ...simplify([...ring.slice(k), ring[0]], tol).slice(0, -1)];
  return out.length >= 3 ? out : ring;
};

/**
 * Prédios (só vias fechadas; multipolígono fica de fora) e ruas recortados na caixa.
 * Com `predios` (do Overture), os prédios do OSM são ignorados: o Overture já os inclui.
 */
/** @param {{ nodes: Map<string, number[]>, ways: { refs: string[], tags: Record<string, string> }[], trees?: number[][] }} osm */
export function extract({ nodes, ways, trees = [] }, [w, s, e, n] = BBOX, predios = null) {
  const inside = ([lon, lat]) => lon >= w && lon <= e && lat >= s && lat <= n;
  const center = (ring) => [ring.reduce((a, p) => a + p[0], 0) / ring.length, ring.reduce((a, p) => a + p[1], 0) / ring.length];
  const buildings = (predios ?? []).filter((b) => b.pts.length > 2 && inside(center(b.pts)));
  const roads = [], areas = [];
  // Pontas de via: a rede liga as vias por elas; a simplificação não as tira do meio de outra via.
  const ends = new Set(ways.filter((w) => roadClass(w.tags.highway, w.tags.railway) !== undefined).flatMap((w) => [w.refs[0], w.refs.at(-1)]));
  for (const way of ways) {
    const pts = way.refs.map((r) => nodes.get(r));
    if (pts.some((p) => !p)) continue;
    if (way.tags.building && way.refs.length > 3 && way.refs[0] === way.refs.at(-1)) {
      const ring = pts.slice(0, -1);
      if (!predios && inside(center(ring))) buildings.push({ h: buildingHeight(way.tags), pts: ring });
    } else if (areaKind(way.tags) !== undefined && way.refs.length > 3 && way.refs[0] === way.refs.at(-1)) {
      const ring = pts.slice(0, -1);
      if (inside(center(ring))) areas.push({ k: areaKind(way.tags), pts: ring });
    } else if (roadClass(way.tags.highway, way.tags.railway) !== undefined) {
      const c = roadClass(way.tags.highway, way.tags.railway) | ((way.tags.bridge && PONTES[way.tags.name]) || 0) << 4;
      // Pedaços contínuos dentro da caixa (o trecho que sai dela é cortado), depois simplificados.
      let run = [];
      for (let i = 0; i <= pts.length; i++) {
        if (i < pts.length && inside(pts[i])) run.push(i);
        else {
          if (run.length > 1) roads.push({ c, pts: simplify(run.map((j) => pts[j]), TOL.via, (j) => ends.has(way.refs[run[j]])) });
          run = [];
        }
      }
    }
  }
  const area = (r) => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0));
  buildings.sort((a, b) => area(b.pts) - area(a.pts));
  return {
    bbox: [w, s, e, n], buildings: buildings.map((b) => ({ ...b, pts: simplifyRing(b.pts, TOL.predio) })), roads,
    areas: areas.map((a) => ({ ...a, pts: simplifyRing(a.pts, TOL.area) })), trees: trees.filter(inside),
  };
}

/** @param {{ bbox: number[], buildings: any[], roads: any[], areas?: any[], trees?: number[][] }} city */
export function encode({ bbox, buildings, roads, areas = [], trees = [] }) {
  const [w, s, e, n] = bbox;
  const q = (v, a, b) => Math.min(65535, Math.max(0, Math.round(((v - a) / (b - a)) * 65535)));
  const items = [...buildings.map((b) => [Math.min(255, Math.round(b.h)), b.pts]), ...roads.map((r) => [r.c, r.pts])];
  const extra = areas.length + trees.length > 0;
  const size = (list) => list.reduce((a, [, pts]) => a + 3 + pts.length * 4, 0);
  const buf = Buffer.alloc(40 + size(items) + (extra ? 8 + size(areas.map((a) => [a.k, a.pts])) + trees.length * 4 : 0));
  let o = 0;
  for (const v of [w, s, e, n]) o = buf.writeDoubleLE(v, o);
  o = buf.writeUInt32LE(buildings.length, o);
  o = buf.writeUInt32LE(roads.length, o);
  const point = ([lon, lat]) => { o = buf.writeUInt16LE(q(lon, w, e), o); o = buf.writeUInt16LE(q(lat, s, n), o); };
  const write = (list) => {
    for (const [k, pts] of list) {
      o = buf.writeUInt8(k, o);
      o = buf.writeUInt16LE(pts.length, o);
      pts.forEach(point);
    }
  };
  write(items);
  // Sem áreas nem árvores o arquivo fica igual ao formato antigo (Cariacica).
  if (extra) {
    o = buf.writeUInt32LE(areas.length, o);
    write(areas.map((a) => [a.k, a.pts]));
    o = buf.writeUInt32LE(trees.length, o);
    trees.forEach(point);
  }
  return buf;
}

async function download([w, s, e, n]) {
  const highways = "^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street)(_link)?$";
  const query = `[out:xml][timeout:90];(way["building"](${s},${w},${n},${e});way["highway"~"${highways}"](${s},${w},${n},${e});way["railway"~"^(rail|disused)$"](${s},${w},${n},${e});way["natural"="beach"](${s},${w},${n},${e});way["leisure"~"^(park|garden|pitch|playground|sports_centre)$"](${s},${w},${n},${e});way["landuse"="grass"](${s},${w},${n},${e});way["place"="square"](${s},${w},${n},${e});way["highway"="pedestrian"]["area"="yes"](${s},${w},${n},${e});node["natural"="tree"](${s},${w},${n},${e}););(._;>;);out body;`;
  const res = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: query }) });
  if (!res.ok) throw new Error(`Overpass respondeu ${res.status}`);
  return res.text();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [nome, osm, geojson] = process.argv.slice(2);
  const recorte = RECORTES[nome];
  if (!recorte) throw new Error(`recorte desconhecido: ${nome} (use ${Object.keys(RECORTES).join(" ou ")})`);
  const { bbox, out: OUT } = recorte;
  const xml = osm ? readFileSync(osm, "utf8") : await download(bbox);
  const predios = geojson ? overtureBuildings(JSON.parse(readFileSync(geojson, "utf8"))) : null;
  const city = extract(parseOsm(xml), bbox, predios);
  const bin = encode(city);
  mkdirSync("public/cidade", { recursive: true });
  writeFileSync(OUT, bin);
  console.log(`${OUT}: ${city.buildings.length} prédios, ${city.roads.length} ruas, ${city.areas.length} áreas, ${city.trees.length} árvores, ${bin.length} bytes (${gzipSync(bin).length} com gzip)`);
}
