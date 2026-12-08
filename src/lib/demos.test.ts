import { describe, expect, it } from "vitest";
import { DEMOS, demoHost, groupDemos } from "./demos";

describe("demos", () => {
  it("lists every site once, with a secure address", () => {
    const urls = DEMOS.map((d) => d.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) expect(new URL(url).protocol).toBe("https:");
  });

  it("sorts niches and the sites inside them A to Z", () => {
    const groups = groupDemos(DEMOS);
    const niches = groups.map((g) => g.niche);
    expect(niches).toEqual([...niches].sort((a, b) => a.localeCompare(b)));
    for (const g of groups) {
      const names = g.demos.map((d) => d.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    }
    expect(groups.flatMap((g) => g.demos)).toHaveLength(DEMOS.length);
  });

  it("filters by niche, name, place or address", () => {
    expect(groupDemos(DEMOS, "hvac").map((g) => g.niche)).toEqual(["HVAC & Plumbing"]);
    expect(groupDemos(DEMOS, " Brix ")[0].demos.map((d) => d.name)).toEqual(["Brix Brewhouse"]);
    expect(groupDemos(DEMOS, "costa rica")[0].demos[0].name).toBe("Casa Esmeralda");
    expect(groupDemos(DEMOS, "zzz")).toEqual([]);
  });

  it("shortens an address for display", () => {
    expect(demoHost("https://www.terpsfosteringfutures.com")).toBe("terpsfosteringfutures.com");
  });
});
