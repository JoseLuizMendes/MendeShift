import { labStudies } from "./lab-studies";

/**
 * Pastas da AI Exploration (nomes escolhidos pelo Zeca, 2026-12-18).
 * Cada slide da sala mora em exatamente uma pasta; a ordem aqui é a ordem na tela.
 */
export const LAB_PASTAS = [
  { slug: "galeria-ia", ids: labStudies.map((s) => s.id) },
  { slug: "imagens-interativas", ids: ["graphite", "signal", "wardrobe"] },
  { slug: "projetos-3d", ids: ["cariacica", "vitoria"] },
] as const satisfies readonly { slug: string; ids: readonly string[] }[];

export type LabPasta = (typeof LAB_PASTAS)[number]["slug"];

/** Pasta de um slide (links antigos /ai-exploration#<id>). */
export const pastaDe = (id: string) => LAB_PASTAS.find((p) => (p.ids as readonly string[]).includes(id))?.slug;
