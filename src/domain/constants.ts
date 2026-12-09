import type {
  CampusLocation,
  Category,
  PickupDesk,
  PresetImage,
  RecoveryStatus,
} from "./types";

export const CAMPUS_EMAIL_DOMAIN = "aurora.edu.in"; // Change this to match your campus email domain

export const CATEGORIES: readonly Category[] = [
  "ID/Cards",
  "Electronics",
  "Bags/Wallets",
  "Bottles/Accessories",
  "Books/Notes",
  "Other",
];

export const CAMPUS_LOCATIONS: readonly CampusLocation[] = [
  "Library",
  "Lecture Hall",
  "Lab Block",
  "Cafeteria",
  "Gate/Shuttle",
];

/**
 * Zone adjacency graph:
 * Library - Lecture Hall - Lab Block - Cafeteria - Gate/Shuttle,
 * with Library - Cafeteria also adjacent.
 */
export const LOCATION_ADJACENCY: Record<CampusLocation, readonly CampusLocation[]> = {
  Library: ["Lecture Hall", "Cafeteria"],
  "Lecture Hall": ["Library", "Lab Block"],
  "Lab Block": ["Lecture Hall", "Cafeteria"],
  Cafeteria: ["Library", "Lab Block", "Gate/Shuttle"],
  "Gate/Shuttle": ["Cafeteria"],
};

export const PICKUP_DESKS: readonly PickupDesk[] = [
  "Library Help Desk",
  "Security Office, Gate",
  "Student Services",
];

export const PIPELINE_STAGES: readonly RecoveryStatus[] = [
  "Reported",
  "Matched",
  "Verifying",
  "Handover Scheduled",
  "Recovered",
];

export const ALLOWED_STATUS_TRANSITIONS: Record<
  RecoveryStatus,
  readonly RecoveryStatus[]
> = {
  Reported: ["Matched"],
  Matched: ["Verifying"],
  Verifying: ["Handover Scheduled", "Flagged for Review"],
  "Handover Scheduled": ["Recovered"],
  Recovered: [],
  "Flagged for Review": [],
};

export const STOPWORDS = new Set<string>([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "has",
  "have",
  "he",
  "in",
  "is",
  "it",
  "its",
  "near",
  "of",
  "on",
  "or",
  "that",
  "the",
  "this",
  "to",
  "was",
  "were",
  "with",
  "left",
  "found",
  "lost",
  "item",
  "campus",
  "outside",
  "inside",
  "around",
]);

export const VERIFICATION_SYNONYMS: Record<string, string> = {
  navy: "blue",
  azure: "blue",
  cobalt: "blue",
  cyan: "blue",
  crimson: "red",
  scarlet: "red",
  maroon: "red",
  emerald: "green",
  olive: "green",
  mint: "green",
  grey: "gray",
  silver: "gray",
  slate: "gray",
  metallic: "gray",
  charcoal: "black",
  ebony: "black",
  obsidian: "black",
  gold: "yellow",
  amber: "orange",
  violet: "purple",
  lavender: "purple",
  tan: "brown",
  beige: "brown",
  flask: "bottle",
  thermos: "bottle",
  tumbler: "bottle",
  canteen: "bottle",
  bag: "backpack",
  rucksack: "backpack",
  knapsack: "backpack",
  satchel: "backpack",
  id: "card",
  badge: "card",
  pass: "card",
  earphones: "earbuds",
  airpods: "earbuds",
  headphones: "earbuds",
  buds: "earbuds",
  charger: "cable",
  cord: "cable",
  wire: "cable",
  phone: "mobile",
  cellphone: "mobile",
  smartphone: "mobile",
  notebook: "journal",
  diary: "journal",
  notepad: "journal",
  pen: "ballpoint",
  keys: "keychain",
  keyring: "keychain",
  lanyard: "strap",
  mountains: "mountain",
  peaks: "mountain",
  peak: "mountain",
  stars: "star",
  dogs: "dog",
  puppy: "dog",
  cats: "cat",
  kitten: "cat",
  digits: "number",
  numbers: "number",
  zero: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
};

export interface ColorReference {
  name: string;
  rgb: readonly [number, number, number];
}

export const NAMED_COLOR_PALETTE: readonly ColorReference[] = [
  { name: "black", rgb: [24, 24, 27] },
  { name: "white", rgb: [248, 250, 252] },
  { name: "gray", rgb: [113, 128, 150] },
  { name: "silver", rgb: [195, 203, 214] },
  { name: "navy", rgb: [30, 58, 95] },
  { name: "blue", rgb: [37, 99, 235] },
  { name: "teal", rgb: [13, 148, 136] },
  { name: "green", rgb: [22, 163, 74] },
  { name: "yellow", rgb: [234, 179, 8] },
  { name: "amber", rgb: [245, 158, 11] },
  { name: "orange", rgb: [234, 88, 12] },
  { name: "red", rgb: [220, 38, 38] },
  { name: "pink", rgb: [219, 39, 119] },
  { name: "purple", rgb: [124, 58, 237] },
  { name: "brown", rgb: [120, 74, 42] },
];

export const KNOWN_BRANDS: readonly string[] = [
  "apple",
  "samsung",
  "sony",
  "bose",
  "jbl",
  "anker",
  "dell",
  "lenovo",
  "hp",
  "jansport",
  "north face",
  "nike",
  "adidas",
  "hydro flask",
  "yeti",
  "stanley",
  "contigo",
  "moleskine",
  "casio",
  "logitech",
];

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export const PRESET_IMAGES: readonly PresetImage[] = [
  {
    id: "preset-id-card",
    label: "Campus ID Card",
    category: "ID/Cards",
    colors: ["navy", "white", "amber"],
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
        <rect width="240" height="160" rx="14" fill="#eef2f6"/>
        <rect x="34" y="28" width="172" height="104" rx="10" fill="#ffffff" stroke="#1e3a5f" stroke-width="3"/>
        <rect x="34" y="28" width="172" height="24" rx="8" fill="#1e3a5f"/>
        <rect x="48" y="64" width="38" height="44" rx="5" fill="#cbd5e1"/>
        <circle cx="67" cy="79" r="9" fill="#64748b"/>
        <path d="M53 102c3-8 25-8 28 0" fill="#64748b"/>
        <rect x="98" y="68" width="88" height="9" rx="4" fill="#1e3a5f" opacity="0.8"/>
        <rect x="98" y="85" width="66" height="7" rx="3.5" fill="#94a3b8"/>
        <rect x="98" y="99" width="48" height="7" rx="3.5" fill="#f59e0b"/>
      </svg>
    `),
  },
  {
    id: "preset-backpack",
    label: "Black Backpack",
    category: "Bags/Wallets",
    colors: ["black", "gray", "silver"],
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
        <rect width="240" height="160" rx="14" fill="#eef2f6"/>
        <path d="M98 30c0-10 44-10 44 0" fill="none" stroke="#1e293b" stroke-width="7" stroke-linecap="round"/>
        <rect x="74" y="34" width="92" height="104" rx="22" fill="#1e293b"/>
        <rect x="84" y="78" width="72" height="44" rx="10" fill="#334155"/>
        <line x1="90" y1="88" x2="150" y2="88" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
        <rect x="115" y="85" width="10" height="8" rx="2" fill="#e2e8f0"/>
        <circle cx="138" cy="58" r="7" fill="#64748b"/>
      </svg>
    `),
  },
  {
    id: "preset-bottle",
    label: "Steel Water Bottle",
    category: "Bottles/Accessories",
    colors: ["silver", "black", "teal"],
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
        <rect width="240" height="160" rx="14" fill="#eef2f6"/>
        <rect x="103" y="20" width="34" height="16" rx="4" fill="#1e293b"/>
        <rect x="93" y="36" width="54" height="104" rx="14" fill="#cbd5e1" stroke="#64748b" stroke-width="2"/>
        <rect x="100" y="44" width="12" height="88" rx="6" fill="#f8fafc" opacity="0.65"/>
        <polygon points="106,96 120,76 134,96" fill="#0d9488"/>
        <polygon points="114,96 125,82 135,96" fill="#1e3a5f" opacity="0.85"/>
      </svg>
    `),
  },
  {
    id: "preset-earbuds",
    label: "Wireless Earbuds",
    category: "Electronics",
    colors: ["white", "black", "gray"],
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
        <rect width="240" height="160" rx="14" fill="#eef2f6"/>
        <rect x="76" y="40" width="88" height="82" rx="26" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/>
        <line x1="78" y1="68" x2="162" y2="68" stroke="#94a3b8" stroke-width="2"/>
        <circle cx="102" cy="54" r="9" fill="#1e293b"/>
        <circle cx="138" cy="54" r="9" fill="#1e293b"/>
        <circle cx="120" cy="92" r="4" fill="#16a34a"/>
      </svg>
    `),
  },
  {
    id: "preset-notebook",
    label: "Spiral Notebook",
    category: "Books/Notes",
    colors: ["navy", "amber", "white"],
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
        <rect width="240" height="160" rx="14" fill="#eef2f6"/>
        <rect x="72" y="24" width="96" height="114" rx="8" fill="#1e3a5f"/>
        <rect x="86" y="42" width="66" height="24" rx="4" fill="#ffffff"/>
        <rect x="92" y="50" width="54" height="6" rx="3" fill="#f59e0b"/>
        <g fill="#cbd5e1">
          <circle cx="72" cy="40" r="4"/><circle cx="72" cy="58" r="4"/>
          <circle cx="72" cy="76" r="4"/><circle cx="72" cy="94" r="4"/>
          <circle cx="72" cy="112" r="4"/>
        </g>
      </svg>
    `),
  },
  {
    id: "preset-keys",
    label: "Keys & Lanyard",
    category: "Other",
    colors: ["amber", "silver", "navy"],
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
        <rect width="240" height="160" rx="14" fill="#eef2f6"/>
        <path d="M84 32 L120 76 L156 32" fill="none" stroke="#1e3a5f" stroke-width="10" stroke-linecap="round"/>
        <circle cx="120" cy="82" r="14" fill="none" stroke="#94a3b8" stroke-width="5"/>
        <rect x="115" y="96" width="10" height="36" rx="3" fill="#94a3b8"/>
        <rect x="125" y="114" width="8" height="6" fill="#94a3b8"/>
        <rect x="125" y="124" width="10" height="6" fill="#94a3b8"/>
        <rect x="96" y="70" width="16" height="22" rx="4" fill="#f59e0b"/>
      </svg>
    `),
  },
];
