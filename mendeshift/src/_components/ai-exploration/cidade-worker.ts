// Monta a cidade fora da thread principal: no celular, decodificar, modelar e gerar a geometria travava a página por ~1,7 s.
import { cidadeGeometry, decodeCidade, decoVertices, faceBudget, modelar, rede, toMeters, type Cidade, type Modelo, type Rede } from "@/lib/cidade";

export type Pedido = {
  src: string;
  marcos: { lat: number; lon: number; modelo?: Modelo }[];
  budget: { tris: number; lines: number; trees: number; sidewalks: boolean };
};

/** O que volta: a cidade só com o bbox e as contagens (o resto já virou geometria). */
export type Montada = {
  city: Cidade & { nb: number; nr: number }; size: readonly [number, number]; marcos: [number, number][];
  geo: ReturnType<typeof cidadeGeometry>; net: Rede; deco: Float32Array;
};

self.onmessage = async ({ data: { src, marcos: ms, budget } }: MessageEvent<Pedido>) => {
  try {
    const buf = await fetch(src).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))));
    const city = decodeCidade(buf);
    const size = cidadeGeometry({ ...city, buildings: [], roads: [] }).size;
    const marcos = ms.map((m) => toMeters(city, size, m.lat, m.lon));
    const mod = modelar(city, marcos, ms.map((m) => m.modelo));
    const fb = faceBudget(mod.cidade, budget.tris);
    const geo = cidadeGeometry(mod.cidade, fb.faces, marcos, { maxLines: budget.lines, maxRoofs: fb.roofs, sidewalks: budget.sidewalks, extra: mod });
    const net = rede(city);
    const deco = decoVertices(city, net, Math.random, budget.trees);
    const resumo: Montada["city"] = { bbox: city.bbox, buildings: [], roads: [], nb: city.buildings.length, nr: city.roads.length };
    self.postMessage({ city: resumo, size, marcos, geo, net, deco } satisfies Montada, { transfer: [geo.lines.buffer, geo.faces.buffer, geo.ribbons.buffer, deco.buffer] });
  } catch (e) {
    self.postMessage({ erro: String(e) });
  }
};
