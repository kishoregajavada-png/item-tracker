import {
  KNOWN_BRANDS,
  NAMED_COLOR_PALETTE,
  PRESET_IMAGES,
} from "../domain/constants";
import type {
  AuditEntry,
  IntakeReportInput,
  Item,
  Tags,
} from "../domain/types";

export const INTAKE_AGENT_NAME = "Intake & Vision Triage Agent";

export const INTAKE_PROGRESS_STEPS = [
  "Analyzing image",
  "Extracting attributes",
  "Checking privacy",
] as const;

export type IntakeProgressStep = (typeof INTAKE_PROGRESS_STEPS)[number];

export interface IntakeResult {
  item: Item;
  auditEntry: AuditEntry;
}

function createId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${randomPart}`;
}

function nearestNamedColor(r: number, g: number, b: number): string {
  let bestName = NAMED_COLOR_PALETTE[0].name;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const entry of NAMED_COLOR_PALETTE) {
    const dr = r - entry.rgb[0];
    const dg = g - entry.rgb[1];
    const db = b - entry.rgb[2];
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestName = entry.name;
    }
  }

  return bestName;
}

/**
 * Quantizes an RGBA pixel buffer (such as a 32x32 canvas ImageData.data)
 * into the top 2-3 named dominant colors.
 */
export function quantizeRgbaPixelsToNamedColors(
  pixels: Uint8ClampedArray | readonly number[],
  maxColors = 3,
): string[] {
  const counts = new Map<string, number>();

  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha < 128) continue;
    const colorName = nearestNamedColor(pixels[i], pixels[i + 1], pixels[i + 2]);
    counts.set(colorName, (counts.get(colorName) ?? 0) + 1);
  }

  if (counts.size === 0) {
    return ["gray"];
  }

  const sorted = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);

  return sorted.slice(0, Math.max(1, Math.min(3, maxColors)));
}

/**
 * Downscales an image URL to 32x32 on an offscreen canvas and extracts
 * the top 2-3 dominant named colors. Falls back gracefully in headless/non-DOM environments.
 */
export async function sampleDominantColorsFromImageUrl(
  imageUrl: string,
  fallbackColors: readonly string[] = [],
): Promise<string[]> {
  if (
    !imageUrl ||
    typeof document === "undefined" ||
    typeof Image === "undefined"
  ) {
    return fallbackColors.length > 0 ? [...fallbackColors] : ["gray"];
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    const resolveFallback = () => {
      resolve(fallbackColors.length > 0 ? [...fallbackColors] : ["gray"]);
    };

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolveFallback();
          return;
        }
        ctx.drawImage(img, 0, 0, 32, 32);
        const imageData = ctx.getImageData(0, 0, 32, 32);
        const colors = quantizeRgbaPixelsToNamedColors(imageData.data, 3);
        resolve(colors);
      } catch {
        resolveFallback();
      }
    };

    img.onerror = resolveFallback;
    img.src = imageUrl;
  });
}

const COLOR_KEYWORDS = NAMED_COLOR_PALETTE.map((c) => c.name);

export function extractColorsFromText(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const color of COLOR_KEYWORDS) {
    const pattern = new RegExp(`\\b${color}\\b`, "i");
    if (pattern.test(lower) && !found.includes(color)) {
      found.push(color);
    }
  }
  return found.slice(0, 3);
}

export function extractStickersAndMarks(text: string): string[] {
  const marks: string[] = [];
  const lower = text.toLowerCase();

  const phraseRegex =
    /\b(?:[a-z0-9-]+\s+){0,2}(?:sticker|stickers|scratch|scratches|scratched|dent|dented|scuff|scuffed|engraving|engraved|crack|cracked|decal|patch|initials|monogram)\b/gi;
  const matches = text.match(phraseRegex) ?? [];
  for (const raw of matches) {
    const cleaned = raw.trim().toLowerCase();
    if (cleaned && !marks.includes(cleaned)) {
      marks.push(cleaned);
    }
  }

  if (marks.length === 0) {
    const fallbackKeywords = ["sticker", "scratch", "dent", "scuff", "crack"];
    for (const kw of fallbackKeywords) {
      if (lower.includes(kw)) {
        marks.push(kw);
      }
    }
  }

  return marks;
}

export function extractVisibleText(text: string): string[] {
  const results: string[] = [];

  // Student ID / campus badge / serial-like tokens (e.g., STU-48291, 20241892, ID#4412)
  const idPatterns =
    /\b(?:[A-Z]{2,4}-?\d{4,8}|\d{6,10}|(?:id|card|hall|block|room)\s*#?\s*[A-Z0-9-]{1,8})\b/gi;
  const idMatches = text.match(idPatterns) ?? [];
  for (const m of idMatches) {
    const cleaned = m.trim();
    if (cleaned && !results.includes(cleaned)) {
      results.push(cleaned);
    }
  }

  // Quoted text snippets
  const quotedPattern = /["']([^"']{2,32})["']/g;
  let qMatch = quotedPattern.exec(text);
  while (qMatch !== null) {
    const val = qMatch[1].trim();
    if (val && !results.includes(val)) {
      results.push(val);
    }
    qMatch = quotedPattern.exec(text);
  }

  return results;
}

export function extractBrand(text: string): string | undefined {
  const lower = text.toLowerCase();
  for (const brand of KNOWN_BRANDS) {
    const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    if (regex.test(lower)) {
      return brand
        .split(" ")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
    }
  }
  return undefined;
}

export function detectSensitivity(
  category: IntakeReportInput["category"],
  title: string,
  description: string,
): { isSensitive: boolean; sensitivityReason?: string } {
  const combined = `${title} ${description}`.toLowerCase();

  if (category === "ID/Cards") {
    return {
      isSensitive: true,
      sensitivityReason: "ID/Cards items may expose student or personal identity.",
    };
  }

  const cardOrIdPattern =
    /\b(?:student\s*id|campus\s*id|id\s*card|bank\s*card|debit\s*card|credit\s*card|atm\s*card|passport|driver'?s?\s*licen[cs]e|access\s*card|keycard|smart\s*card)\b/i;
  if (cardOrIdPattern.test(combined)) {
    return {
      isSensitive: true,
      sensitivityReason: "Mentions personal ID, access card, or bank card.",
    };
  }

  const keysPattern = /\b(?:keys?|keychain|room\s*key|dorm\s*key|car\s*key)\b/i;
  if (keysPattern.test(combined)) {
    return {
      isSensitive: true,
      sensitivityReason: "Contains keys that could compromise personal security.",
    };
  }

  const numericIdPattern = /\b(?:\d{7,12}|[a-z]{2,4}-\d{4,8})\b/i;
  if (numericIdPattern.test(combined)) {
    return {
      isSensitive: true,
      sensitivityReason: "Matches an identification or card number pattern.",
    };
  }

  return { isSensitive: false };
}

/**
 * Pure synchronous tag derivation helper (useful for deterministic testing).
 */
export function buildTagsFromAttributes(
  input: IntakeReportInput,
  sampledColors: readonly string[],
): Tags {
  const combinedText = `${input.title} ${input.publicDescription}`;
  const textColors = extractColorsFromText(combinedText);
  const mergedColors: string[] = [];

  for (const c of [...textColors, ...sampledColors]) {
    if (!mergedColors.includes(c)) {
      mergedColors.push(c);
    }
  }

  const visibleText = extractVisibleText(combinedText);
  const stickersMarks = extractStickersAndMarks(combinedText);
  const brand = extractBrand(combinedText);
  const sensitivity = detectSensitivity(
    input.category,
    input.title,
    input.publicDescription,
  );

  return {
    color: mergedColors.length > 0 ? mergedColors.slice(0, 3) : ["gray"],
    category: input.category,
    brand,
    visibleText,
    stickersMarks,
    isSensitive: sensitivity.isSensitive,
    sensitivityReason: sensitivity.sensitivityReason,
  };
}

function resolvePreset(input: IntakeReportInput) {
  if (input.presetId) {
    const byId = PRESET_IMAGES.find((p) => p.id === input.presetId);
    if (byId) return byId;
  }
  return PRESET_IMAGES.find((p) => p.category === input.category) ?? PRESET_IMAGES[0];
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface RunIntakeOptions {
  stepDelayMs?: number;
  onStep?: (step: IntakeProgressStep, index: number) => void;
  nowIso?: string;
  itemId?: string;
}

/**
 * Runs the Intake & Vision Triage Agent on a submitted report.
 * Pure async module with zero React dependencies.
 */
export async function runIntakeAgent(
  input: IntakeReportInput,
  options: RunIntakeOptions = {},
): Promise<IntakeResult> {
  const stepDelayMs = options.stepDelayMs ?? 400;
  const preset = resolvePreset(input);
  const resolvedImageUrl = input.imageUrl || preset.dataUrl;
  const isCustomImage = Boolean(
    input.imageUrl &&
      !PRESET_IMAGES.some((p) => p.dataUrl === input.imageUrl),
  );

  options.onStep?.(INTAKE_PROGRESS_STEPS[0], 0);
  let dominantColors: string[];
  if (isCustomImage) {
    dominantColors = await sampleDominantColorsFromImageUrl(
      resolvedImageUrl,
      input.declaredColors ?? preset.colors,
    );
  } else {
    dominantColors =
      input.declaredColors && input.declaredColors.length > 0
        ? [...input.declaredColors]
        : [...preset.colors];
  }
  await sleep(stepDelayMs);

  options.onStep?.(INTAKE_PROGRESS_STEPS[1], 1);
  const tags = buildTagsFromAttributes(input, dominantColors);
  await sleep(stepDelayMs);

  options.onStep?.(INTAKE_PROGRESS_STEPS[2], 2);
  await sleep(stepDelayMs);

  const nowIso = options.nowIso ?? new Date().toISOString();
  const itemId = options.itemId ?? createId("item");

  const item: Item = {
    id: itemId,
    kind: input.kind,
    title: input.title.trim(),
    category: input.category,
    publicDescription: input.publicDescription.trim(),
    imageUrl: resolvedImageUrl,
    location: input.location,
    occurredAt: input.occurredAt,
    hiddenDetails: {
      ...input.hiddenDetails,
      freeText: input.hiddenDetails.freeText.trim(),
    },
    tags,
    status: "Reported",
    createdAt: nowIso,
    ...(input.ownerId ? { ownerId: input.ownerId } : {}),
  };

  const tagParts = [
    `colors=[${tags.color.join(", ")}]`,
    `category=${tags.category}`,
    tags.brand ? `brand=${tags.brand}` : null,
    tags.stickersMarks.length > 0
      ? `marks=${tags.stickersMarks.length}`
      : null,
    tags.visibleText.length > 0 ? `textTokens=${tags.visibleText.length}` : null,
    tags.isSensitive ? "sensitive=true" : "sensitive=false",
  ].filter(Boolean);

  const auditEntry: AuditEntry = {
    id: createId("audit"),
    timestamp: nowIso,
    actor: INTAKE_AGENT_NAME,
    action: "Intake completed",
    itemId: item.id,
    detail: `Extracted tags (${tagParts.join("; ")}) for ${item.kind} item at ${item.location}.`,
  };

  return { item, auditEntry };
}
