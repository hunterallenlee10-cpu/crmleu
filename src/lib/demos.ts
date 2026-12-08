// Sites we've built, to show a prospect in the same line of work. The URLs are
// the production domains of our Vercel projects. To add one, add a line here
// with its niche; the list sorts itself.

export type Demo = {
  name: string;
  niche: string;
  url: string;
  place?: string;
  live?: boolean; // a client's real site on their own domain, not a sample
};

export type DemoGroup = { niche: string; demos: Demo[] };

export const DEMOS: Demo[] = [
  { name: "Mike's Automotive Detailing", niche: "Auto Detailing & Wraps", url: "https://www.mikesautomotivedetailingmd.com", place: "Leonardtown, MD", live: true },
  { name: "Redline Detail Studio", niche: "Auto Detailing & Wraps", url: "https://bring-it-dirty-detailing.vercel.app", place: "Frederick, MD" },
  { name: "Digital Skinz", niche: "Auto Detailing & Wraps", url: "https://skinz-seven.vercel.app", place: "Central Virginia" },
  { name: "Mobile Detailing Template", niche: "Auto Detailing & Wraps", url: "https://detail-theater.vercel.app" },

  { name: "Marque & Mile", niche: "Car Dealerships", url: "https://rocha-nu.vercel.app", place: "Denver, CO" },

  { name: "Ashton Innovations", niche: "Drywall & Painting", url: "https://ashton-innovations.vercel.app", place: "Fredericksburg, VA" },

  { name: "Aurelle Dental", niche: "Dental", url: "https://aurelle-dental-swart.vercel.app", place: "Baltimore & Frederick, MD" },

  { name: "Investing Mastery Signals", niche: "Finance & Investing", url: "https://www.investingmasterysignals.com", live: true },

  { name: "Northfield Heating & Air", niche: "HVAC & Plumbing", url: "https://hvactemplate.vercel.app", place: "Frederick, MD" },
  { name: "C.L. Hibbard", niche: "HVAC & Plumbing", url: "https://cl-hvac.vercel.app", place: "Hyattsville, MD" },

  { name: "Sage & Stone", niche: "Landscaping", url: "https://landscapingtemplate-eight.vercel.app", place: "St. Mary's County, MD" },
  { name: "Copperleaf Grounds Co.", niche: "Landscaping", url: "https://boltlandscaping.vercel.app", place: "West Chester, PA" },

  { name: "Terps Fostering Futures", niche: "Nonprofits", url: "https://www.terpsfosteringfutures.com", place: "University of Maryland", live: true },

  { name: "Pelican Power Wash", niche: "Pressure Washing", url: "https://pelicanpowerwash.vercel.app", place: "St. Mary's County, MD" },

  { name: "Payroll Vault Frederick", niche: "Professional Services", url: "https://payroll-vault-frederick.vercel.app", place: "Frederick, MD" },

  { name: "Kelly Robertson, Coldwell Banker Elite", niche: "Real Estate & Rentals", url: "https://realestate-orpin-phi.vercel.app", place: "Fredericksburg, VA" },
  { name: "Casa Esmeralda", niche: "Real Estate & Rentals", url: "https://casa-esmeralda-ridge.vercel.app", place: "Herradura, Costa Rica" },

  { name: "Sweetbay Restaurant & Bar", niche: "Restaurants & Food", url: "https://sweetbay-restaurant-concept.vercel.app", place: "Leonardtown, MD" },
  { name: "Brix Brewhouse", niche: "Restaurants & Food", url: "https://brixbrewhouse.com", place: "Brodheadsville, PA", live: true },
  { name: "Pearl Bakery", niche: "Restaurants & Food", url: "https://pearl-bakery-site.vercel.app", place: "Leonardtown, MD" },

  { name: "Style by Dawn", niche: "Retail & Shops", url: "https://style-by-dawn.vercel.app", place: "Leonardtown, MD" },
  { name: "Shepherd's Old Field Market", niche: "Retail & Shops", url: "https://sof-market.vercel.app", place: "Leonardtown, MD" },
  { name: "Thread T-Shirts", niche: "Retail & Shops", url: "https://tread-two.vercel.app" },

  { name: "Panda Exteriors", niche: "Roofing & Exteriors", url: "https://panda-drab.vercel.app", place: "MD, VA, PA, NJ" },

  { name: "Disco Lemonade Studio", niche: "Salons", url: "https://disco-lemonade-studio.vercel.app", place: "Leonardtown, MD" },

  { name: "G1 Baseball and Softball Training", niche: "Sports & Fitness", url: "https://g1-baseball.com", live: true },
  { name: "Pinnacle Baseball Academy", niche: "Sports & Fitness", url: "https://pinnaclebaseball.vercel.app", place: "Fredericksburg, VA" },
  { name: "Shawn Knott Pitching & Hitting", niche: "Sports & Fitness", url: "https://skb-concept.vercel.app", place: "Hollywood, MD" },
  { name: "train. Private Gym", niche: "Sports & Fitness", url: "https://train-ocmd-concept.vercel.app", place: "Ocean City, MD" },

  { name: "Two Roads Travel Service", niche: "Travel", url: "https://tworoadstravelservice.com", live: true },
];

// "www.example.com/" -> "example.com", for showing under the name.
export function demoHost(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

// Niches A to Z, and the sites in each A to Z. `query` keeps only what matches
// the niche, name, place or address.
export function groupDemos(demos: Demo[], query = ""): DemoGroup[] {
  const q = query.trim().toLowerCase();
  const byNiche = new Map<string, Demo[]>();
  for (const d of demos) {
    if (q && ![d.niche, d.name, d.place ?? "", demoHost(d.url)].some((s) => s.toLowerCase().includes(q))) continue;
    byNiche.set(d.niche, [...(byNiche.get(d.niche) ?? []), d]);
  }
  return [...byNiche.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([niche, list]) => ({ niche, demos: list.sort((a, b) => a.name.localeCompare(b.name)) }));
}
