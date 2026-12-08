// Geometry for the Ventures map: ventures are spokes around the LEU core.
//
// All numbers are SVG user units in a viewBox centred on the core.

export const MAP = {
  coreRadius: 58,
  innerRadius: 84, // where the spokes start
  outerRadius: 300, // tip of each spoke, where the venture's beacon sits
  labelRadius: 350,
} as const;

// Leaves room for labels on every side.
export const VIEWBOX = { x: -580, y: -405, width: 1160, height: 810 } as const;

// Evenly spaced rings between the core and the rim.
export const RINGS = 5;
export const RING_WIDTH = (MAP.outerRadius - MAP.innerRadius) / RINGS;

export function ringStart(ring: number) {
  return MAP.innerRadius + ring * RING_WIDTH;
}

// 0 is straight up, then clockwise.
export function spokeAngle(index: number, count: number) {
  return ((-90 + (index * 360) / Math.max(count, 1)) * Math.PI) / 180;
}

// A point at radius r along an angle. Rounded so the server and the browser
// draw exactly the same numbers (their trig can differ in the last digit).
export function polar(r: number, angle: number) {
  return { x: round(Math.cos(angle) * r), y: round(Math.sin(angle) * r) };
}

// Label text sizes in map units. On a phone the whole map is shrunk to about
// a third, so its labels are drawn bigger to stay readable.
export const LABEL_SIZES = {
  desktop: { name: 22, count: 15, maxChars: 22 },
  phone: { name: 34, count: 24, maxChars: 12 },
} as const;

// Where a spoke's name and count go: beside the tip on the left and right,
// above or below it at the top and bottom. Phone labels are bigger, so their
// lines sit further apart.
export function labelPlacement(angle: number, phone = false) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const { x, y } = polar(MAP.labelRadius, angle);
  const anchor: "start" | "end" | "middle" = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle";
  const [name, count] =
    anchor === "middle"
      ? sin < 0
        ? phone ? [-26, -2] : [-20, -2]
        : phone ? [14, 40] : [14, 32]
      : phone ? [-6, 22] : [-4, 15];
  return { x, y, anchor, nameY: round(y + name), countY: round(y + count) };
}

// Long names would run off the edge of the map; the full name stays in the
// bubble and the panel.
export function shortLabel(name: string, max = 22) {
  return name.length > max ? `${name.slice(0, max - 1).trimEnd()}…` : name;
}

// Each person gets a steady colour, from tokens that are tuned for both themes.
export const PERSON_COLORS = 8;
export function personColor(index: number) {
  return index < 0 ? "var(--color-faint)" : `var(--color-person-${(index % PERSON_COLORS) + 1})`;
}

function round(n: number) {
  return Math.round(n * 10) / 10;
}
