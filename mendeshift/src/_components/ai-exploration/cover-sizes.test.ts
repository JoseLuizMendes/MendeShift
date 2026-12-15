import { describe, expect, it } from "vitest";
import { coverSizes } from "./sala";

describe("coverSizes", () => {
  it("em tela mais estreita que a imagem, pede altura × proporção", () => {
    expect(coverSizes(1.5)).toBe("(max-aspect-ratio: 1500/1000) 150vh, 100vw");
  });
});
