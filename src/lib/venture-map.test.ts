import { describe, expect, it } from "vitest";
import { LABEL_SIZES, MAP, RINGS, VIEWBOX, labelPlacement, personColor, ringStart, shortLabel, spokeAngle } from "./venture-map";

describe("spokeAngle", () => {
  it("starts at the top and goes clockwise", () => {
    expect(spokeAngle(0, 12)).toBeCloseTo(-Math.PI / 2);
    expect(spokeAngle(3, 12)).toBeCloseTo(0); // 3 o'clock
    expect(spokeAngle(6, 12)).toBeCloseTo(Math.PI / 2); // 6 o'clock
  });
});

describe("ringStart", () => {
  it("runs from just outside the core to the tip", () => {
    expect(ringStart(0)).toBe(MAP.innerRadius);
    expect(ringStart(RINGS)).toBeCloseTo(MAP.outerRadius);
  });
});

describe("labelPlacement", () => {
  it("anchors labels away from the core", () => {
    expect(labelPlacement(spokeAngle(3, 12)).anchor).toBe("start");
    expect(labelPlacement(spokeAngle(9, 12)).anchor).toBe("end");
    expect(labelPlacement(spokeAngle(0, 12)).anchor).toBe("middle");
  });

  it("spaces the bigger phone labels further apart and keeps them on the map", () => {
    for (let i = 0; i < 12; i++) {
      const a = spokeAngle(i, 12);
      const desk = labelPlacement(a);
      const phone = labelPlacement(a, true);
      expect(phone.countY - phone.nameY).toBeGreaterThan(desk.countY - desk.nameY);
      expect(phone.nameY - LABEL_SIZES.phone.name * 0.75).toBeGreaterThan(VIEWBOX.y); // cap height
      expect(phone.countY + 6).toBeLessThan(VIEWBOX.y + VIEWBOX.height);
    }
  });
});

describe("shortLabel", () => {
  it("shortens long names with an ellipsis", () => {
    expect(shortLabel("Websites")).toBe("Websites");
    expect(shortLabel("A really long venture name here", 12)).toBe("A really lo…");
  });
});

describe("personColor", () => {
  it("cycles through the person colours and greys out nobody", () => {
    expect(personColor(0)).toBe("var(--color-person-1)");
    expect(personColor(8)).toBe("var(--color-person-1)");
    expect(personColor(-1)).toBe("var(--color-faint)");
  });
});
