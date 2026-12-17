import { describe, expect, it } from "vitest";

import { buildSiteContext } from "./site-context";

describe("buildSiteContext", () => {
  const ctx = buildSiteContext("# MendeShift\n\n- [Serviços](https://x/servicos)", [
    { title: "Post A", url: "https://x/blog/a", content: "Corpo do post A." },
    { title: "Post B", url: "https://x/blog/b", content: "Corpo do post B." },
  ]);

  it("inclui o llms.txt inteiro", () => {
    expect(ctx).toContain("- [Serviços](https://x/servicos)");
  });

  it("inclui cada artigo inteiro com o link de origem", () => {
    expect(ctx).toContain("### Post A\nFonte: https://x/blog/a\n\nCorpo do post A.");
    expect(ctx).toContain("### Post B\nFonte: https://x/blog/b\n\nCorpo do post B.");
  });

  it("manda responder só com o conteúdo e citar o link", () => {
    expect(ctx).toMatch(/cite o link/i);
  });

  it("funciona sem artigos", () => {
    expect(buildSiteContext("# MendeShift", [])).toContain("# MendeShift");
  });
});
