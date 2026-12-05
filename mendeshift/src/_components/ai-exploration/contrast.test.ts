import { describe, expect, it } from "vitest";
import { coverCrop, DARK, decideTone, LIGHT, luminance, ratio } from "./contrast";

const fill = (v: number, n = 100) => Array(n).fill(luminance(v, v, v));

describe("decideTone", () => {
  it("fundo escuro: texto claro, sem faixa", () => {
    expect(decideTone(fill(30))).toEqual({ tom: "claro", faixa: false });
  });
  it("fundo claro: texto escuro, sem faixa", () => {
    expect(decideTone(fill(230))).toEqual({ tom: "escuro", faixa: false });
  });
  it("fundo escuro com manchas claras: o pior caso manda e pede faixa", () => {
    const lums = [...fill(20, 80), ...fill(250, 20)];
    expect(decideTone(lums)).toEqual({ tom: "claro", faixa: true });
  });
  it("fundo médio e texturizado: pede faixa", () => {
    const lums = [...fill(40, 30), ...fill(120, 40), ...fill(200, 30)];
    expect(decideTone(lums)).toEqual({ tom: "claro", faixa: true });
  });
  it("o tom escolhido passa do mínimo quando não há faixa", () => {
    for (const v of [0, 60, 90, 150, 200, 255]) {
      const t = decideTone(fill(v));
      if (t.faixa) continue;
      const text = luminance(...(t.tom === "claro" ? LIGHT : DARK));
      expect(ratio(text, luminance(v, v, v))).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("coverCrop", () => {
  it("imagem larga em tela alta corta as laterais", () => {
    expect(coverCrop(1600, 900, 390, 844)).toMatchObject({ sy: 0, sh: 900 });
  });
});
