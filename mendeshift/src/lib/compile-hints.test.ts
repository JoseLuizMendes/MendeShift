import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { addCompileHints, HINT } from "../../scripts/compile-hints.mjs";

describe("compile-hints (pós-build)", () => {
  it("marca só os rootMainFiles, uma vez", () => {
    const next = mkdtempSync(join(tmpdir(), "hints-"));
    mkdirSync(join(next, "static/chunks"), { recursive: true });
    mkdirSync(join(next, "server/app/[locale]/page"), { recursive: true });
    writeFileSync(join(next, "static/chunks/root.js"), "root()");
    writeFileSync(join(next, "static/chunks/lazy.js"), "lazy()");
    writeFileSync(
      join(next, "server/app/[locale]/page/build-manifest.json"),
      JSON.stringify({ rootMainFiles: ["static/chunks/root.js"], polyfillFiles: ["static/chunks/lazy.js"] }),
    );
    expect(addCompileHints(next)).toEqual(["static/chunks/root.js"]);
    expect(addCompileHints(next)).toEqual([]);
    expect(readFileSync(join(next, "static/chunks/root.js"), "utf8")).toBe(HINT + "root()");
    expect(readFileSync(join(next, "static/chunks/lazy.js"), "utf8")).toBe("lazy()");
  });
});
