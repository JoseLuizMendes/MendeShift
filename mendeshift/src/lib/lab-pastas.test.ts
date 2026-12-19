import { describe, expect, it } from "vitest";
import { LAB_PASTAS, pastaDe } from "./lab-pastas";
import { labStudies } from "./lab-studies";

describe("LAB_PASTAS", () => {
  it("cada slide está em uma pasta só", () => {
    const ids = LAB_PASTAS.flatMap((p) => [...p.ids]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([...labStudies.map((s) => s.id), "graphite", "signal", "wardrobe", "cariacica", "vitoria"]);
  });
  it("acha a pasta de um slide", () => {
    expect(pastaDe("cariacica")).toBe("projetos-3d");
    expect(pastaDe("nada")).toBeUndefined();
  });
});
