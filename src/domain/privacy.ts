import type {
  CampusLocation,
  Category,
  Challenge,
  Item,
  Match,
  PublicChallenge,
} from "./types";

export const SENSITIVE_ID_MASKED_TEXT =
  "Campus ID card – details hidden until verified.";
export const SENSITIVE_GENERIC_MASKED_TEXT =
  "Sensitive item – details hidden until verified.";

export interface PublicItemSummary {
  id: string;
  kind: Item["kind"];
  title: string;
  category: Category;
  location: CampusLocation;
  colors: string[];
  occurredAt: string;
  status: Item["status"];
  isSensitive: boolean;
  publicDescription: string;
  visibleText: string[];
  stickersMarks: string[];
  brand?: string;
  imageUrl: string;
  isMasked: boolean;
}

/**
 * Produces a public-safe view of an item.
 * Never includes hiddenDetails, and masks sensitive descriptions and sensitive tag values
 * until an associated match is verified.
 */
export function getPublicItemSummary(
  item: Item,
  isVerifiedMatch = false,
): PublicItemSummary {
  const shouldMask = item.tags.isSensitive && !isVerifiedMatch;

  if (shouldMask) {
    const maskedDescription =
      item.category === "ID/Cards"
        ? SENSITIVE_ID_MASKED_TEXT
        : SENSITIVE_GENERIC_MASKED_TEXT;

    return {
      id: item.id,
      kind: item.kind,
      title: item.category === "ID/Cards" ? "Campus ID Card" : `${item.category} Item`,
      category: item.category,
      location: item.location,
      colors: item.tags.color,
      occurredAt: item.occurredAt,
      status: item.status,
      isSensitive: true,
      publicDescription: maskedDescription,
      visibleText: [],
      stickersMarks: [],
      brand: undefined,
      imageUrl: item.imageUrl,
      isMasked: true,
    };
  }

  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    category: item.category,
    location: item.location,
    colors: item.tags.color,
    occurredAt: item.occurredAt,
    status: item.status,
    isSensitive: item.tags.isSensitive,
    publicDescription: item.publicDescription,
    visibleText: item.tags.visibleText,
    stickersMarks: item.tags.stickersMarks,
    brand: item.tags.brand,
    imageUrl: item.imageUrl,
    isMasked: false,
  };
}

export interface MaskedMatchItemSummary {
  id: string;
  kind: Item["kind"];
  category: Category;
  colors: string[];
  location: CampusLocation;
  occurredAt: string;
  isSensitive: boolean;
  revealedDescription?: string;
  revealedTitle?: string;
}

/**
 * Produces the privacy-preserving match card summary for a lost or found item.
 * Shows only category, color, and location until the match is verified.
 * Only once match.status === "verified" is the finder's public description revealed.
 */
export function getMatchItemSummary(
  item: Item,
  match: Match,
): MaskedMatchItemSummary {
  const isVerified = match.status === "verified";
  return {
    id: item.id,
    kind: item.kind,
    category: item.category,
    colors: item.tags.color,
    location: item.location,
    occurredAt: item.occurredAt,
    isSensitive: item.tags.isSensitive,
    revealedTitle: isVerified ? item.title : undefined,
    revealedDescription:
      isVerified && item.kind === "found" ? item.publicDescription : undefined,
  };
}

/**
 * Strips expectedAnswer from challenges before passing them to any UI component.
 */
export function toPublicChallenges(challenges: readonly Challenge[]): PublicChallenge[] {
  return challenges.map(({ expectedAnswer: _omitted, ...rest }) => rest);
}
