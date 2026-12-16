import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));

import { cvFilename, isCvLocale, QUIET_MS, rotateVersions, secondsUntilQuiet } from "./cv";

describe("secondsUntilQuiet", () => {
  const edited = "2026-12-15T18:00:00.000Z";
  const t = Date.parse(edited);

  it("waits the rest of the quiet window while editing", () => {
    expect(secondsUntilQuiet(edited, t + 60_000)).toBe(QUIET_MS / 1000 - 60);
  });

  it("is quiet once the window has passed", () => {
    expect(secondsUntilQuiet(edited, t + QUIET_MS)).toBe(0);
  });
});

describe("rotateVersions", () => {
  it("records the first version with no previous", () => {
    expect(rotateVersions(null, "a")).toEqual({ current: "a", previous: null });
  });

  it("keeps only current and previous", () => {
    expect(rotateVersions({ current: "b", previous: "a" }, "c")).toEqual({ current: "c", previous: "b" });
  });

  it("skips a version already recorded", () => {
    expect(rotateVersions({ current: "b", previous: "a" }, "b")).toBeNull();
  });
});

it("accepts only configured locales", () => {
  expect(isCvLocale("pt")).toBe(true);
  expect(isCvLocale("es")).toBe(false);
  expect(isCvLocale("toString")).toBe(false);
});

describe("cvFilename", () => {
  it("muda a cada versão", () => {
    expect(cvFilename("pt", "2026-12-16T14:32:05.123Z")).toBe("Jose-Luiz-Mendes-CV-PT-20261216-1432.pdf");
  });
});
