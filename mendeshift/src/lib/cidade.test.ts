import { describe, expect, it } from "vitest";
import { encode, extract, overtureBuildings, parseOsm, simplify } from "../../scripts/cidade-osm.mjs";
import {
  agentPose, agentVertices, cidadeGeometry, decodeCidade, earcut, modelCapacity, modelVertices, nearestOnNet, project, rede, ROOF, spawnAgents,
  clearOverlaps, CYCLE, decoVertices, faceBudget, modelar, RIBBON, lightState, overlap, stepAgents, toLatLon, VEHICLE_LEN, VEHICLE_W, toMeters, viewProjection, type Agente, type Cidade,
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
    // 4 lados × 3 arestas × 2 vértices × 4 números; paredes: 4 × 2 triângulos × 5 números + telhado: 2 triângulos;
    // terreno + 1 trecho de rua (2 calçadas + 1 asfalto), cada um 2 triângulos × 9 números (o último é a altura).
    expect(g.lines).toHaveLength(96);
    expect(g.faces).toHaveLength(150);
    expect(g.ribbons).toHaveLength(216);
    const v = (i: number) => Array.from(g.ribbons.slice(i * 9, i * 9 + 9));
    expect(v(0)[3]).toBe(-1); // terreno primeiro
    // Calçada esquerda da rua principal: de 8 m (borda do asfalto de 16 m) a 11 m do eixo, classe 0 + 10.
    expect([v(6)[2], v(7)[2], v(6)[3]]).toEqual([11, 8, 10]);
    // Asfalto por último, esticado meia largura (8 m) além de cada ponta do trecho.
    expect([v(18)[2], v(19)[2], v(18)[3], v(18)[4]]).toEqual([8, -8, 0, -8]);
    expect(v(18).slice(5)).toEqual([1e4, 1e4, 0, 0]); // pontas soltas: sem cruzamento; via 0
    expect(cidadeGeometry(back, 0).lines).toHaveLength(0);
  });

  it("chão das vias: meia-esquadria na emenda de grau 2 e distância até o cruzamento", () => {
    const bbox = BOX;
    // Via 0 de oeste ao centro, via 1 do centro ao norte (emenda de grau 2, curva de 90°); vias 2 e 3 fazem do
    // ponto (0,0) do canto um cruzamento de grau 3 com a 0.
    const g = cidadeGeometry({ bbox, buildings: [], roads: [
      { c: 2, pts: new Uint16Array([0, 32768, 32768, 32768]) },
      { c: 2, pts: new Uint16Array([32768, 32768, 32768, 65535]) },
    ] }, 0, [], { sidewalks: false });
    const vs = Array.from({ length: g.ribbons.length / 9 }, (_, i) => Array.from(g.ribbons.slice(i * 9, i * 9 + 9)));
    const road0 = vs.filter((v) => v[7] === 0), road1 = vs.filter((v) => v[7] === 1);
    // Na emenda, a ponta da via 0 e o início da via 1 caem nos mesmos dois pontos (sem fresta nem sobra).
    const len0 = Math.max(...road0.map((v) => v[4]));
    const key = (v: number[]) => `${v[0].toFixed(2)},${v[1].toFixed(2)}`;
    expect(new Set(road0.filter((v) => v[4] === len0).map(key))).toEqual(new Set(road1.filter((v) => v[4] === 0).map(key)));

    const t = cidadeGeometry({ bbox, buildings: [], roads: [
      { c: 2, pts: new Uint16Array([0, 32768, 32768, 32768]) },
      { c: 0, pts: new Uint16Array([32768, 0, 32768, 32768]) },
      { c: 0, pts: new Uint16Array([32768, 32768, 32768, 65535]) },
    ] }, 0, [], { sidewalks: false });
    const r0 = Array.from({ length: t.ribbons.length / 9 }, (_, i) => Array.from(t.ribbons.slice(i * 9, i * 9 + 9))).filter((v) => v[7] === 0);
    const far = r0.reduce((b, v) => (v[4] > b[4] ? v : b));
    // Fim da via 0 no cruzamento: esticada 4,5 m; o cruzamento mede 8 m (meia avenida) + 3 m de calçada.
    expect(far[6]).toBeCloseTo(-4.5 - 11, 3);
    expect(far[5]).toBe(1e4);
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
    const car: Agente = { car: true, t: 0, path: 0, s: net.paths[0].len - 1, dir: 1, v: 10, u: 10, o: 0 };
    const lone: Agente = { car: true, t: 0, path: 2, s: net.paths[2].len - 1, dir: 1, v: 10, u: 10, o: 0 };
    const walker: Agente = { car: false, t: 0, path: 0, s: net.paths[0].len - 0.2, dir: 1, v: 1, u: 1, o: -9.5 };
    stepAgents(net, [car, lone, walker], 0.5);
    expect(car).toMatchObject({ path: 1, dir: 1 });
    expect(car.s).toBeCloseTo(4, 3);
    expect(lone).toMatchObject({ path: 2, dir: -1 });
    expect(lone.s).toBeCloseTo(net.paths[2].len - 4, 3);
    expect(walker).toMatchObject({ path: 0, dir: -1, o: -9.5 }); // pessoa não troca de rua: dá meia-volta na mesma calçada
  });

  it("um ponto por agente: carro na mão direita, pessoa na calçada", () => {
    const v = agentVertices(net, [
      { car: false, t: 0, path: 1, s: 10, dir: 1, v: 1, u: 1, o: 4.5 },
      { car: true, t: 0, path: 1, s: 100, dir: 1, v: 10, u: 10, o: 0 },
      { car: true, t: 0, path: 1, s: 100, dir: -1, v: 10, u: 10, o: 0 },
    ]);
    expect(v).toHaveLength(12); // x, y, z, tipo
    expect([v[0] < 0, v[2], v[3]]).toEqual([true, 0, 2]); // pessoa: calçada à esquerda (oeste) da rua que vai para o norte
    expect([v[4], v[7]]).toEqual([expect.closeTo(2.2, 1), 0]); // para o norte: mão direita a leste, farol
    expect([v[8], v[11]]).toEqual([expect.closeTo(-2.2, 1), 1]); // para o sul: a oeste, lanterna
  });

  it("sorteia agentes só em ruas que existem", () => {
    const people = spawnAgents(net, 50, false);
    expect(people).toHaveLength(50);
    expect(people.every((p) => p.path >= 0 && p.path < 3 && p.s >= 0 && p.s <= net.paths[p.path].len)).toBe(true);
    expect(spawnAgents(rede({ ...c, roads: [] }), 10, true)).toHaveLength(0);
  });

  it("fila: quem chega perto do da frente desacelera e não o atravessa", () => {
    const front: Agente = { car: true, t: 1, path: 0, s: 300, dir: 1, v: 6, u: 6, o: 0 };
    const back: Agente = { car: true, t: 0, path: 0, s: 290, dir: 1, v: 15, u: 15, o: 0 };
    const other: Agente = { car: true, t: 0, path: 0, s: 295, dir: -1, v: 15, u: 15, o: 0 }; // contramão não entra na fila
    for (let i = 0; i < 40; i++) {
      stepAgents(net, [back, front, other], 0.1);
      expect(front.s - back.s - VEHICLE_LEN[1] / 2 - VEHICLE_LEN[0] / 2).toBeGreaterThan(2); // folga de ~2,5 m, nunca encosta
    }
    expect(back.u).toBeLessThan(back.v);
    expect(other.u).toBe(15);
  });

  it("entrada ocupada: o carro espera na ponta em vez de entrar em cima do outro", () => {
    const parked: Agente = { car: true, t: 0, path: 1, s: 1, dir: 1, v: 0, u: 0, o: 0 };
    const car: Agente = { car: true, t: 0, path: 0, s: net.paths[0].len - 0.5, dir: 1, v: 10, u: 10, o: 0 };
    stepAgents(net, [parked, car], 0.5);
    expect(car.path).toBe(0);
    expect(car.u).toBe(0);
  });

  // Cruz de avenidas: semáforo no centro.
  const cross = rede({ ...c, roads: [
    { c: 0, pts: new Uint16Array([0, 32768, 32768, 32768]) },
    { c: 0, pts: new Uint16Array([32768, 32768, 65535, 32768]) },
    { c: 1, pts: new Uint16Array([32768, 0, 32768, 32768]) },
    { c: 1, pts: new Uint16Array([32768, 32768, 32768, 65535]) },
  ] });

  it("semáforo vermelho: o carro para antes da faixa e segue no verde", () => {
    expect(cross.lights).toHaveLength(1);
    const l = cross.lights[0], len = cross.paths[0].len;
    const car: Agente = { car: true, t: 0, path: 0, s: len - 50, dir: 1, v: 12, u: 12, o: 0 };
    const [, , hx, hy] = agentPose(cross, car);
    cross.clock = 0;
    while (lightState(l, cross.clock, hx, hy) !== 2) cross.clock += 0.5; // começa no vermelho
    for (let i = 0; i < 80; i++) {
      stepAgents(cross, [car], 0.1);
      if (lightState(l, cross.clock, hx, hy) === 2) expect(len - car.s).toBeGreaterThan(l.stop);
    }
    for (let i = 0; i < 300 && car.path === 0; i++) stepAgents(cross, [car], 0.1);
    expect(car.path).not.toBe(0);
  });

  it("semáforo em 3D: um poste por braço, e o foco tem a mesma cor que o carro vê", () => {
    const d = decoVertices({ ...c, roads: [] }, cross, () => 0.5);
    const vs = Array.from({ length: d.length / 7 }, (_, i) => Array.from(d.slice(i * 7, i * 7 + 7)));
    expect(vs.filter((v) => v[3] === 5)).toHaveLength(4 * 4); // 4 braços × (poste + braço) × 2 vértices
    const heads = vs.filter((v) => v[3] === 4);
    expect(heads).toHaveLength(4 * 4);
    // O foco de quem chega pela via 0 (de oeste, rumo leste) fica na mão direita (sul) da via e na cor do `lightState`.
    const l = cross.lights[0];
    for (const clock of [0, 5, 11, 13, 20]) {
      const [, , hx, hy] = agentPose(cross, { car: true, t: 0, path: 0, s: 10, dir: 1, v: 0, u: 0, o: 0 });
      const near = heads.reduce((b, v) => (v[0] < b[0] ? v : b)); // o mais a oeste: o braço da via 0
      const t = (clock + near[4] + near[5]) % CYCLE;
      expect(t < 10 ? 0 : t < 12 ? 1 : 2).toBe(lightState(l, clock, hx, hy));
      expect(near[1]).toBeLessThan(l.y);
    }
  });

  it("minutos de simulação sem ninguém atravessar ninguém", () => {
    // Grade 5 × 5 de ruas (avenidas nas linhas pares), com semáforos nos cruzamentos.
    const roads: Cidade["roads"] = [];
    const at = (i: number) => Math.round((i * 65535) / 4);
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 4; j++) {
        roads.push({ c: i % 2 ? 2 : 1, pts: new Uint16Array([at(j), at(i), at(j + 1), at(i)]) });
        roads.push({ c: i % 2 ? 2 : 1, pts: new Uint16Array([at(i), at(j), at(i), at(j + 1)]) });
      }
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const g = rede({ ...c, roads });
    const agents = clearOverlaps(g, [...spawnAgents(g, 80, true, rand), ...spawnAgents(g, 120, false, rand)], undefined, rand);
    let moved = 0;
    const dim = (a: Agente): [number, number] => (a.car ? [VEHICLE_LEN[a.t], VEHICLE_W[a.t]] : [0.5, 0.5]);
    for (let step = 0; step < 1800; step++) { // 3 min a 10 quadros/s
      stepAgents(g, agents, 0.1, rand);
      const poses = agents.map((a) => agentPose(g, a));
      for (let i = 0; i < agents.length; i++)
        for (let j = i + 1; j < agents.length; j++)
          if (agents[i].car === agents[j].car && overlap(poses[i], poses[j], dim(agents[i]), dim(agents[j])))
            throw new Error(`sobreposição no passo ${step}: ${JSON.stringify([agents[i], agents[j]])}`);
      if (step >= 1200) moved += agents.filter((a) => a.car && a.u > 0.5).length;
    }
    // Sem travamento: no último minuto, a maioria dos carros anda.
    expect(moved / 600 / agents.filter((a) => a.car).length).toBeGreaterThan(0.5);
  });

  it("com straight, na ponta segue pela rua mais reta", () => {
    // Rua 0 do oeste ao centro; 1 do centro ao norte (curva); 2 do centro ao leste (reta).
    const cross = rede({ ...c, roads: [
      { c: 1, pts: new Uint16Array([0, 32768, 32768, 32768]) },
      { c: 1, pts: new Uint16Array([32768, 32768, 32768, 65535]) },
      { c: 1, pts: new Uint16Array([32768, 32768, 65535, 32768]) },
    ] });
    for (let i = 0; i < 10; i++) {
      const bus: Agente = { car: true, t: 1, path: 0, s: cross.paths[0].len - 1, dir: 1, v: 10, u: 10, o: 0, straight: true };
      stepAgents(cross, [bus], 0.5);
      expect(bus.path).toBe(2);
    }
  });

  it("pessoa nunca pisa no asfalto: nasce na calçada e dá meia-volta na beira da avenida e da rua", () => {
    // Avenida (classe 0) de oeste a leste pelo centro; rua local (classe 3) do centro ao norte.
    const t = rede({ ...c, roads: [
      { c: 0, pts: new Uint16Array([0, 32768, 65535, 32768]) },
      { c: 3, pts: new Uint16Array([32768, 32768, 32768, 65535]) },
    ] });
    const [ax, ay] = Array.from(t.paths[1].pts.subarray(0, 2)); // o cruzamento
    const onAsphalt = (a: Agente) => {
      const [x, y] = agentPose(t, a);
      return Math.abs(y - ay) < 8 || (y > ay && Math.abs(x - ax) < 3);
    };
    const people = [
      ...spawnAgents(t, 200, false, ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(7)),
      { car: false, t: 0, path: 1, s: 40, dir: -1, v: 1.5, u: 1.5, o: 4.5 } as Agente, // desce a rua local até a avenida
      { car: false, t: 0, path: 0, s: t.paths[0].len / 2 - 40, dir: 1, v: 1.5, u: 1.5, o: 9.5 } as Agente, // calçada norte da avenida, rumo à rua
    ];
    expect(people.filter(onAsphalt)).toEqual([]);
    const turned = new Set<Agente>();
    for (let i = 0; i < 120; i++) {
      const dirs = people.map((p) => p.dir);
      stepAgents(t, people, 0.5);
      people.forEach((p, j) => { if (p.dir !== dirs[j]) turned.add(p); });
      expect(people.filter(onAsphalt)).toEqual([]);
    }
    expect(turned.has(people[200]) && turned.has(people[201])).toBe(true);
  });

  it("ferrovia (classe 4) não entra na rede nem recebe agentes", () => {
    const trem = rede({ ...c, roads: [{ c: 4, pts: new Uint16Array([0, 100, 65535, 100]) }] });
    expect(trem.links.size).toBe(0);
    expect(spawnAgents(trem, 10, true)).toHaveLength(0);
    expect(nearestOnNet(trem, 0, 0)[0]).toBe(-1);
  });

  it("modelos: só perto da câmera; lanterna atrás do ônibus; pessoa com pernas e braços", () => {
    const bus: Agente = { car: true, t: 1, path: 0, s: 200, dir: 1, v: 8, u: 8, o: 0 };
    const walker: Agente = { car: false, t: 0, path: 0, s: 200, dir: 1, v: 1, u: 1, o: 4.5 };
    const [lc, tc] = modelCapacity([bus, walker]);
    const lines = new Float32Array(lc), tris = new Float32Array(tc);
    const [x, y, hx, hy] = agentPose(net, bus);
    expect([hx, hy]).toEqual([expect.closeTo(1, 5), 0]); // rua 0 vai para o leste
    expect(y).toBeCloseTo(net.paths[0].pts[1] - 2.2, 3); // mão direita = sul
    const [nl, nt] = modelVertices(net, [bus, walker], [x, y], lines, tris);
    expect(nl * 4).toBe(lc);
    expect(nt * 4).toBe(tc);
    const lanternas = Array.from({ length: nt }, (_, i) => i).filter((i) => tris[i * 4 + 3] === 1);
    expect(lanternas.length).toBeGreaterThan(0);
    expect(lanternas.every((i) => tris[i * 4] < x - 5)).toBe(true);
    const pessoa = Array.from({ length: nl }, (_, i) => lines[i * 4 + 3]).filter((k) => k === 1);
    expect(pessoa).toHaveLength(modelCapacity([walker])[0] / 4); // tronco, cabeça, 2 pernas e 2 braços
    expect(modelVertices(net, [bus, walker], [x + 5000, y], lines, tris)).toEqual([0, 0]);
  });
});

describe("prédios sólidos, marcos e projeção", () => {
  const ring = (pts: number[]) => ({ h: 9, pts: new Uint16Array(pts) });
  const c: Cidade = {
    bbox: BOX,
    buildings: [ring([30000, 30000, 30000, 34000, 34000, 34000, 34000, 30000]), ring([50000, 50000, 52000, 50000, 52000, 52000, 50000, 52000])],
    roads: [],
  };

  it("paredes de frente para fora, mesmo com contorno no sentido horário", () => {
    const { faces, size } = cidadeGeometry(c);
    expect(faces).toHaveLength(2 * 10 * 15); // 2 prédios × (8 de parede + 2 de telhado)
    for (let t = 0; t < 16; t++) {
      const v = (k: number) => [0, 1, 2].map((j) => faces[t * 15 + k * 5 + j]);
      const [a, b, d] = [v(0), v(1), v(2)];
      // Normal do triângulo pela ordem dos vértices (frente = anti-horário) e o vetor do centro do prédio até a parede.
      const n = [(b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2])];
      const q = t < 8 ? 32000 : 51000; // centro quantizado do 1º (horário) e do 2º prédio (anti-horário)
      const out = [(a[0] + b[0]) / 2 - (q / 65535 - 0.5) * size[0], (a[1] + b[1]) / 2 - (q / 65535 - 0.5) * size[1]];
      expect(n[0] * out[0] + n[1] * out[1]).toBeGreaterThan(0);
    }
    for (let t = 16; t < 20; t++) { // telhados no fim, a 9 m, de frente para cima
      const v = (k: number) => [0, 1, 2, 4].map((j) => faces[t * 15 + k * 5 + j]);
      const [a, b, d] = [v(0), v(1), v(2)];
      expect([a[2], b[2], d[2], a[3]]).toEqual([9, 9, 9, ROOF]);
      expect((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])).toBeGreaterThan(0);
    }
  });

  it("telhado de prédio em L: triângulos anti-horários que somam a área do contorno", () => {
    const L: [number, number][] = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]];
    const t = earcut(L);
    expect(t).toHaveLength(12);
    const area = (a: number, b: number, c: number) => ((L[b][0] - L[a][0]) * (L[c][1] - L[a][1]) - (L[b][1] - L[a][1]) * (L[c][0] - L[a][0])) / 2;
    const areas = Array.from({ length: 4 }, (_, i) => area(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]));
    expect(areas.every((x) => x > 0)).toBe(true);
    expect(areas.reduce((a, b) => a + b)).toBeCloseTo(64, 6);
  });

  it("dá faces só aos maiores prédios e linhas até maxLines", () => {
    const g = cidadeGeometry(c, 1, [], { maxLines: 2 });
    expect(g.faces).toHaveLength(12 * 15); // 1 prédio: 8 de parede + 2 de telhado; o outro contornado: só o telhado
    expect(g.lines).toHaveLength(2 * 4 * 24); // 2 prédios × 4 lados × 3 arestas
    expect(cidadeGeometry(c, 2, [], { maxLines: 0 }).lines).toHaveLength(0);
  });

  it("realça o prédio que contém o marco; marco fora de prédio fica sem realce", () => {
    const size = cidadeGeometry(c).size;
    const [lat, lon] = toLatLon(c, size, ((32000 / 65535) - 0.5) * size[0], ((32000 / 65535) - 0.5) * size[1]);
    const inside = toMeters(c, size, lat, lon);
    const g = cidadeGeometry(c, Infinity, [inside, [-0.3 * size[0], -0.3 * size[1]]]);
    expect(g.markH).toEqual([9, 0]);
    expect(g.lines[3]).toBe(1); // primeiro prédio: marcado
    expect(g.lines[g.lines.length - 1]).toBe(0);
    expect(g.faces[3]).toBeGreaterThan(2); // luz + 2 × marco
  });

  it("projeta o alvo da câmera no meio da tela e esconde o que está atrás", () => {
    const m = viewProjection({ tx: 10, ty: 20, az: 0, el: 30, dist: 500 }, 1);
    const [px, py, w] = project(m, 10, 20, 0)!;
    expect([px, py]).toEqual([expect.closeTo(0.5, 5), expect.closeTo(0.5, 5)]);
    expect(w).toBeCloseTo(500, 3);
    expect(project(m, 10, -2000, 0)).toBeNull(); // atrás da câmera (ela olha para o norte)
  });
});


describe("simplificação, orçamento de faces, pontes e áreas", () => {
  it("tira vértice colinear e segura o marcado", () => {
    const pts = [[-40.39, -20.34], [-40.389, -20.34], [-40.388, -20.34]];
    expect(simplify(pts, 1)).toHaveLength(2);
    expect(simplify(pts, 1, (i: number) => i === 1)).toHaveLength(3);
  });

  it("paredes para os maiores, telhado para os seguintes, sem passar dos triângulos", () => {
    const sq = new Uint16Array([0, 0, 10, 0, 10, 10, 0, 10]); // 4 vértices: paredes + telhado 10, só telhado 2
    const c: Cidade = { bbox: BOX, buildings: Array.from({ length: 10 }, () => ({ h: 9, pts: sq })), roads: [] };
    expect(faceBudget(c, 40, 0.5)).toEqual({ faces: 2, roofs: 10, tris: 36 });
  });

  it("ponte sobe até a altura do vão no meio e vai para o fim do chão; área vira chão com a classe dela", () => {
    const bin = encode({ bbox: BOX, buildings: [], roads: [{ c: 0 | (1 << 4), pts: [[-40.4, -20.34], [-40.38, -20.34]] }],
      areas: [{ k: 0, pts: [[-40.4, -20.35], [-40.399, -20.35], [-40.399, -20.349]] }] });
    const back = decodeCidade(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
    expect(back.roads[0].pts.length).toBeGreaterThan(100); // vértices a cada ~200 unidades no tabuleiro
    const g = cidadeGeometry(back, 0);
    const n = g.ribbons.length / RIBBON, z = Array.from({ length: n - g.bridgeFrom }, (_, i) => g.ribbons[(g.bridgeFrom + i) * RIBBON + 8]);
    expect(g.bridgeFrom).toBe(9); // terreno (6) + área (3)
    expect(g.ribbons[6 * RIBBON + 3]).toBe(-2);
    expect(Math.max(...z)).toBeGreaterThan(60);
    expect(g.faces.length).toBeGreaterThan(0); // tabuleiro e pilares
  });
});

describe("modelo dos marcos", () => {
  it("parte o prédio do marco em blocos de alturas próprias, põe o corpo redondo na frente e devolve cúpula e abóbada", () => {
    const sq = new Uint16Array([30000, 30000, 35535, 30000, 35535, 35535, 30000, 35535]);
    const c: Cidade = { bbox: BOX, buildings: [{ h: 3, pts: new Uint16Array([0, 0, 10, 0, 10, 10]) }, { h: 9, pts: sq }], roads: [] };
    const size = cidadeGeometry(c).size, mark = toMeters(c, size, -20.34, -40.39);
    const m = modelar(c, [mark], [{ h: 10, partes: [{ n: [0, 1], d: 0, h: 30 }], cilindros: [{ c: [0, 0], r: 5, h: 12, cupula: 4 }],
      abobadas: [{ a: [-20, 0], b: [20, 0], r: 3, z: 10 }] }]);
    expect(m.cidade.buildings.map((b) => [b.h, !!b.marco])).toEqual([[30, true], [10, true], [12, true], [3, false]]);
    expect(Math.max(...m.faces.filter((_, i) => i % 5 === 2))).toBeCloseTo(16, 5); // topo da cúpula
    expect(m.lines.length).toBeGreaterThan(0);
    const g = cidadeGeometry(m.cidade, Infinity, [mark], { extra: m });
    expect(g.faces.length).toBeGreaterThan(cidadeGeometry(m.cidade).faces.length);
  });
});
