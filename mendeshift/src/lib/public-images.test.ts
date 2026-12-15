import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// O otimizador do Next (is-animated) acha que um WebP é animado se os bytes "ANIM"
// aparecem em qualquer ponto do arquivo, inclusive por acaso dentro da imagem
// comprimida. Aí ele não otimiza e entrega o original inteiro (ex.: 6536 px, 2,4 MB).
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

describe("imagens de public/", () => {
  const webps = walk("public").filter((f) => f.endsWith(".webp"));

  it("nenhum WebP estático contém os bytes ANIM (o Next deixaria de otimizar)", () => {
    const flagged = webps.filter((f) => {
      const data = readFileSync(f);
      const animated = data.subarray(12, 16).toString("latin1") === "VP8X" && (data[20] & 0x02) !== 0;
      return !animated && data.includes("ANIM");
    });
    expect(flagged).toEqual([]);
  });
});
