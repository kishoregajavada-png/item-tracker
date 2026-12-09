import { LOCATION_ADJACENCY, STOPWORDS } from "../domain/constants";
import type {
  CampusLocation,
  Item,
  Match,
  MatchComponentReasons,
  MatchScores,
} from "../domain/types";

export const MATCHING_AGENT_NAME = "Cross-Modal Matching Agent";
export const MATCH_SCORE_THRESHOLD = 40;

const WEIGHTS = {
  visual: 0.35,
  description: 0.25,
  location: 0.2,
  time: 0.2,
} as const;

function jaccardSimilarity(a: readonly string[], b: readonly string[]): number {
  const setA = new Set(a.map((s) => s.toLowerCase().trim()).filter(Boolean));
  const setB = new Set(b.map((s) => s.toLowerCase().trim()).filter(Boolean));

  if (setA.size === 0 && setB.size === 0) return 0;
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const val of setA) {
    if (setB.has(val)) intersection += 1;
  }

  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function tokenizeDescription(text: string): string[] {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));

  return tokens.map((t) => (t.length > 4 && t.endsWith("s") ? t.slice(0, -1) : t));
}

export function scoreVisualAndAttributes(
  lost: Item,
  found: Item,
): { score: number; reason: string } {
  const sameCategory = lost.category === found.category ? 1 : 0;
  const colorOverlap = jaccardSimilarity(lost.tags.color, found.tags.color);

  const lostColors = new Set(lost.tags.color.map((c) => c.toLowerCase()));
  const sharedColors = found.tags.color.filter((c) =>
    lostColors.has(c.toLowerCase()),
  );

  const hasBrandInfo = Boolean(lost.tags.brand || found.tags.brand);
  const brandMatch =
    lost.tags.brand &&
    found.tags.brand &&
    lost.tags.brand.toLowerCase() === found.tags.brand.toLowerCase()
      ? 1
      : 0;

  const hasMarks =
    lost.tags.stickersMarks.length > 0 || found.tags.stickersMarks.length > 0;
  const marksOverlap = jaccardSimilarity(
    lost.tags.stickersMarks,
    found.tags.stickersMarks,
  );

  let weightedSum = sameCategory * 0.45 + colorOverlap * 0.35;
  let totalWeight = 0.8;

  if (hasBrandInfo) {
    weightedSum += brandMatch * 0.1;
    totalWeight += 0.1;
  }
  if (hasMarks) {
    weightedSum += marksOverlap * 0.1;
    totalWeight += 0.1;
  }

  const score = Math.min(1, Math.max(0, weightedSum / totalWeight));

  const reasonParts: string[] = [];
  if (sameCategory) {
    reasonParts.push(`Same category (${lost.category})`);
  } else {
    reasonParts.push(`Different categories (${lost.category} vs ${found.category})`);
  }
  if (sharedColors.length > 0) {
    reasonParts.push(`matching color: ${sharedColors.join(", ")}`);
  }
  if (brandMatch && lost.tags.brand) {
    reasonParts.push(`same brand (${lost.tags.brand})`);
  }
  if (marksOverlap > 0) {
    reasonParts.push("matching surface marks/stickers");
  }

  return {
    score,
    reason: reasonParts.join("; "),
  };
}

export function scoreDescriptionSimilarity(
  lost: Item,
  found: Item,
): { score: number; reason: string } {
  const lostTokens = tokenizeDescription(`${lost.title} ${lost.publicDescription}`);
  const foundTokens = tokenizeDescription(
    `${found.title} ${found.publicDescription}`,
  );

  const setA = new Set(lostTokens);
  const setB = new Set(foundTokens);
  const shared: string[] = [];
  for (const token of setA) {
    if (setB.has(token)) shared.push(token);
  }

  const unionSize = new Set([...setA, ...setB]).size;
  const score = unionSize === 0 ? 0 : shared.length / unionSize;

  const reason =
    shared.length > 0
      ? `Shared keywords: ${shared.slice(0, 4).join(", ")}`
      : "Low keyword overlap in descriptions";

  return { score, reason };
}

export function scoreLocationProximity(
  lostLocation: CampusLocation,
  foundLocation: CampusLocation,
): { score: number; reason: string } {
  if (lostLocation === foundLocation) {
    return {
      score: 1.0,
      reason: `Same location (${foundLocation})`,
    };
  }

  const adjacentZones = LOCATION_ADJACENCY[lostLocation] ?? [];
  if (adjacentZones.includes(foundLocation)) {
    return {
      score: 0.6,
      reason: `Adjacent zones (${lostLocation} ↔ ${foundLocation})`,
    };
  }

  return {
    score: 0.2,
    reason: `Distant zones (${lostLocation} vs ${foundLocation})`,
  };
}

export function scoreTimeWindow(
  lostOccurredAt: string,
  foundOccurredAt: string,
): { score: number; reason: string } {
  const lostMs = Date.parse(lostOccurredAt);
  const foundMs = Date.parse(foundOccurredAt);

  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) {
    return { score: 0.5, reason: "Time window estimated" };
  }

  const diffMs = foundMs - lostMs;
  const absMinutes = Math.round(Math.abs(diffMs) / 60000);
  const absHours = Math.abs(diffMs) / 3600000;

  let baseScore: number;
  if (absHours <= 0.5) {
    baseScore = 1.0;
  } else {
    // k = ln(2) / 3.5 so 4 hours yields ~0.50 and >24 hours approaches 0
    const decayRate = Math.LN2 / 3.5;
    baseScore = Math.exp(-decayRate * (absHours - 0.5));
  }

  // Found reported shortly after loss scores higher than found reported well before loss
  const foundBeforeLossPenalty = diffMs < -30 * 60000 ? 0.8 : 1.0;
  const score = Math.min(1, Math.max(0, baseScore * foundBeforeLossPenalty));

  let timeLabel: string;
  if (absMinutes < 60) {
    timeLabel = `${absMinutes} min`;
  } else if (absHours < 24) {
    timeLabel = `${absHours.toFixed(1).replace(/\.0$/, "")} hr`;
  } else {
    const days = Math.round(absHours / 24);
    timeLabel = `${days} day${days === 1 ? "" : "s"}`;
  }

  const direction = diffMs >= 0 ? "after loss" : "before reported loss";
  return {
    score,
    reason:
      absMinutes <= 5
        ? "Reported within 5 min of loss"
        : `Found ${timeLabel} ${direction}`,
  };
}

export function computePairMatch(
  lost: Item,
  found: Item,
  existingStatus?: Match["status"],
): Match {
  const visual = scoreVisualAndAttributes(lost, found);
  const description = scoreDescriptionSimilarity(lost, found);
  const location = scoreLocationProximity(lost.location, found.location);
  const time = scoreTimeWindow(lost.occurredAt, found.occurredAt);

  const scores: MatchScores = {
    visual: Number(visual.score.toFixed(3)),
    description: Number(description.score.toFixed(3)),
    location: Number(location.score.toFixed(3)),
    time: Number(time.score.toFixed(3)),
  };

  const rawTotal =
    scores.visual * WEIGHTS.visual +
    scores.description * WEIGHTS.description +
    scores.location * WEIGHTS.location +
    scores.time * WEIGHTS.time;

  const total = Math.round(rawTotal * 100);

  const componentReasons: MatchComponentReasons = {
    visual: visual.reason,
    description: description.reason,
    location: location.reason,
    time: time.reason,
  };

  const reasons = [
    location.reason,
    time.reason,
    visual.reason,
    description.reason,
  ];

  return {
    id: `match-${lost.id}-${found.id}`,
    lostId: lost.id,
    foundId: found.id,
    scores,
    total,
    reasons,
    componentReasons,
    status: existingStatus ?? "suggested",
  };
}

/**
 * Runs Cross-Modal Matching across all lost and found items.
 * Returns Match records with total >= 40, sorted descending by total score.
 */
export function runMatchingAgent(
  items: readonly Item[],
  existingMatches: readonly Match[] = [],
): Match[] {
  const lostItems = items.filter((i) => i.kind === "lost");
  const foundItems = items.filter((i) => i.kind === "found");

  const statusByPairId = new Map<string, Match["status"]>();
  for (const m of existingMatches) {
    statusByPairId.set(m.id, m.status);
  }

  const results: Match[] = [];

  for (const lost of lostItems) {
    for (const found of foundItems) {
      const pairId = `match-${lost.id}-${found.id}`;
      const candidate = computePairMatch(lost, found, statusByPairId.get(pairId));
      if (candidate.total >= MATCH_SCORE_THRESHOLD) {
        results.push(candidate);
      }
    }
  }

  return results.sort((a, b) => b.total - a.total);
}
