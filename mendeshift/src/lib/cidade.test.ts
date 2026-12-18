import { describe, expect, it } from "vitest";
import { encode, extract, overtureBuildings, parseOsm } from "../../scripts/cidade-osm.mjs";
import {
  agentVertices, cidadeGeometry, decodeCidade, rede, spawnAgents, stepAgents, toLatLon, TRAIL, TRAIL_POINTS, viewProjection,
  type Agente, type Cidade,
} from "./cidade";

const BOX: [number, number, number, number] = [-40.4, -20.35, -40.38, -20.33];
const XML = `<osm>
  <node id="1" lat="-20.340" lon="-40.390"/><node id="2" lat="-20.340" lon="-40.389"/>
  <node id="3" lat="-20.339" lon="-40.389"/><node id="4" lat="-20.339" lon="-40.390"/>
  <node id="5" lat="-20.345" lon="-40.395"/><node id="6" lat="-20.345" lon="-40.385"/>
  <node id="7" lat="-20.345" lon="-40.300"/><node id="8" lat="-20.344" lon="-40.385"/>
  <way id="10"><nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="1"/><tag k="building" v="yes"/><tag k="building:levels" v="4"/></way>
  <way id="11"><nd ref="5"/><nd ref="6"/><nd ref="7"/><nd ref="8"/><tag k="highway" v="primary"/></way>
  <way id="12"><nd ref="5"/><nd ref="6"/><tag k="highway" v="footway"/></way>
</osm>`;

describe("cidade (OSM → binário → geometria)", () => {
  const city = extract(parseOsm(XML), BOX);

  it("extrai prédio com altura por andares e corta a rua que sai da caixa", () => {
    expect(city.buildings).toHaveLength(1);
    expect(city.buildings[0].h).toBe(12);
    // O nó 7 está fora: a rua vira um trecho (5-6); o 8 sozinho não forma trecho. Calçada fica de fora.
    expect(city.roads).toEqual([{ c: 0, pts: [[-40.395, -20.345], [-40.385, -20.345]] }]);
  });

  it("prédios do Overture substituem os do OSM; fora da caixa ficam de fora", () => {
    const ring = (lon: number, lat: number) => [[lon, lat], [lon + 0.0002, lat], [lon + 0.0002, lat + 0.0002], [lon, lat]];
    const predios = overtureBuildings({ features: [
      { geometry: { type: "Polygon", coordinates: [ring(-40.39, -20.34)] }, properties: { num_floors: 2 } },
      { geometry: { type: "MultiPolygon", coordinates: [[ring(-40.385, -20.335)], [ring(-40.5, -20.34)]] }, properties: { class: "apartments" } },
    ] });
    expect(predios.map((b: { h: number }) => b.h)).toEqual([6, 15, 15]);
    const c = extract(parseOsm(XML), BOX, predios);
    expect(c.buildings).toHaveLength(2);
    expect(c.buildings.every((b) => b.h !== 12)).toBe(true); // o prédio do OSM (4 andares) não entra
    expect(c.roads).toHaveLength(1);
  });

  it("ida e volta pelo binário com erro de quantização < 1 m", () => {
    const bin = encode(city);
    const back = decodeCidade(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
    expect(back.bbox).toEqual(BOX);
    expect(back.buildings[0].h).toBe(12);
    expect(back.roads[0].c).toBe(0);
    const g = cidadeGeometry(back);
    const [lat, lon] = toLatLon(back, g.size, g.lines[0], g.lines[1]);
    expect(Math.abs(lat - -20.34) * 110540).toBeLessThan(1);
    expect(Math.abs(lon - -40.39) * 104000).toBeLessThan(1);
    // 4 lados × 3 arestas × 2 vértices × 3 números; 1 trecho de rua = 2 triângulos × 4 números.
    expect(g.lines).toHaveLength(72);
    expect(g.ribbons).toHaveLength(24);
    expect(cidadeGeometry(back, 0).lines).toHaveLength(0);
  });

  it("a câmera põe o alvo no centro da tela", () => {
    const m = viewProjection({ tx: 50, ty: -20, az: 30, el: 40, dist: 800 }, 16 / 9);
    const [x, y, z] = [50, -20, 0];
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    expect(cw).toBeCloseTo(800, 3);
    expect(cx / cw).toBeCloseTo(0, 5);
    expect(cy / cw).toBeCloseTo(0, 5);
  });
});

describe("simulação de veículos e pessoas", () => {
  // Rua 0 (principal) do oeste ao centro, rua 1 (local) do centro ao norte, rua 2 solta no sul.
  const c: Cidade = {
    bbox: BOX,
    buildings: [],
    roads: [
      { c: 0, pts: new Uint16Array([0, 32768, 32768, 32768]) },
      { c: 3, pts: new Uint16Array([32768, 32768, 32768, 65535]) },
      { c: 2, pts: new Uint16Array([0, 0, 1000, 0]) },
    ],
  };
  const net = rede(c);

  it("liga ruas que dividem a ponta", () => {
    expect(net.links.get(32768 * 65536 + 32768)).toEqual([[0, false], [1, true]]);
  });

  it("na ponta, o carro segue pela rua ligada; sem ligação, dá meia-volta", () => {
    const car: Agente = { car: true, path: 0, s: net.paths[0].len - 1, dir: 1, v: 10, o: 0 };
    const lone: Agente = { car: true, path: 2, s: net.paths[2].len - 1, dir: 1, v: 10, o: 0 };
    const walker: Agente = { car: false, path: 0, s: net.paths[0].len - 0.2, dir: 1, v: 1, o: -9.5 };
    stepAgents(net, [car, lone, walker], 0.5);
    expect(car).toMatchObject({ path: 1, dir: 1 });
    expect(car.s).toBeCloseTo(4, 3);
    expect(lone).toMatchObject({ path: 2, dir: -1 });
    expect(lone.s).toBeCloseTo(net.paths[2].len - 4, 3);
    expect(walker).toMatchObject({ path: 1, o: -4.5 }); // calçada da rua local, mesmo lado
  });

  it("carro na mão direita com rastro; pessoa é um ponto", () => {
    const v = agentVertices(net, [
      { car: false, path: 1, s: 10, dir: 1, v: 1, o: 4.5 },
      { car: true, path: 1, s: 100, dir: 1, v: 10, o: 0 },
    ]);
    expect(v).toHaveLength((1 + 1 + TRAIL_POINTS) * 4);
    expect([v[0] < 0, v[2], v[3]]).toEqual([true, 1, 2]); // pessoa: calçada à esquerda (oeste)
    // Carro indo para o norte: mão direita a leste (+x); frente forte, rastro apagando atrás.
    const head = 4, tail = 4 + TRAIL_POINTS * 4;
    expect(v[head]).toBeCloseTo(2.2, 1);
    expect([v[head + 2], v[head + 3]]).toEqual([1, 0]);
    expect(v[tail + 1] - v[head + 1]).toBeCloseTo(-TRAIL, 3);
    expect(v[tail + 2]).toBeCloseTo(1 / (TRAIL_POINTS + 1), 5);
  });

  it("sorteia agentes só em ruas que existem", () => {
    const people = spawnAgents(net, 50, false);
    expect(people).toHaveLength(50);
    expect(people.every((p) => p.path >= 0 && p.path < 3 && p.s >= 0 && p.s <= net.paths[p.path].len)).toBe(true);
    expect(spawnAgents(rede({ ...c, roads: [] }), 10, true)).toHaveLength(0);
  });
});
