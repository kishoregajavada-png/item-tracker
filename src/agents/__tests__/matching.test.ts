import { describe, expect, it } from "vitest";
import {
  computePairMatch,
  runMatchingAgent,
  scoreLocationProximity,
  scoreTimeWindow,
} from "../matching";
import { createSampleCampusData } from "../../domain/sampleData";
import type { Item } from "../../domain/types";

function makeItem(overrides: Partial<Item>): Item {
  return {
    id: "item-1",
    kind: "lost",
    title: "Black Backpack",
    category: "Bags/Wallets",
    publicDescription: "Black canvas backpack with silver zipper and laptop sleeve.",
    imageUrl: "",
    location: "Lecture Hall",
    occurredAt: "2026-12-09T10:00:00.000Z",
    hiddenDetails: { freeText: "blue pen inside" },
    tags: {
      color: ["black", "silver"],
      category: "Bags/Wallets",
      visibleText: [],
      stickersMarks: [],
      isSensitive: false,
    },
    status: "Reported",
    createdAt: "2026-12-09T10:05:00.000Z",
    ...overrides,
  };
}

describe("Cross-Modal Matching Agent", () => {
  it("scores same, adjacent, and distant locations accurately", () => {
    expect(scoreLocationProximity("Library", "Library").score).toBe(1.0);
    expect(scoreLocationProximity("Library", "Cafeteria").score).toBe(0.6);
    expect(scoreLocationProximity("Library", "Gate/Shuttle").score).toBe(0.2);
  });

  it("applies exponential time decay with higher score for found shortly after loss", () => {
    const within20Min = scoreTimeWindow(
      "2026-12-09T10:00:00.000Z",
      "2026-12-09T10:20:00.000Z",
    );
    const at4Hours = scoreTimeWindow(
      "2026-12-09T10:00:00.000Z",
      "2026-12-09T14:00:00.000Z",
    );
    const at30Hours = scoreTimeWindow(
      "2026-12-09T10:00:00.000Z",
      "2026-12-10T16:00:00.000Z",
    );

    expect(within20Min.score).toBe(1.0);
    expect(at4Hours.score).toBeGreaterThan(0.45);
    expect(at4Hours.score).toBeLessThan(0.55);
    expect(at30Hours.score).toBeLessThan(0.05);
  });

  it("matches plausible lost/found pairs >= 40 and sorts descending", () => {
    const lost = makeItem({ id: "lost-1", kind: "lost" });
    const strongFound = makeItem({
      id: "found-strong",
      kind: "found",
      occurredAt: "2026-12-09T10:15:00.000Z",
    });
    const weakFound = makeItem({
      id: "found-weak",
      kind: "found",
      title: "Red Notebook",
      category: "Books/Notes",
      publicDescription: "Spiral red notebook",
      location: "Gate/Shuttle",
      occurredAt: "2026-12-11T10:00:00.000Z",
      tags: {
        color: ["red"],
        category: "Books/Notes",
        visibleText: [],
        stickersMarks: [],
        isSensitive: false,
      },
    });

    const matches = runMatchingAgent([lost, weakFound, strongFound]);
    expect(matches.length).toBe(1);
    expect(matches[0].foundId).toBe("found-strong");
    expect(matches[0].total).toBeGreaterThanOrEqual(90);

    const lowPair = computePairMatch(lost, weakFound);
    expect(lowPair.total).toBeLessThan(40);
  });

  it("generates at least one plausible match from sample campus data", () => {
    const { items } = createSampleCampusData(new Date("2026-12-09T11:00:00.000Z"));
    expect(items).toHaveLength(4);
    const matches = runMatchingAgent(items);
    expect(matches.length).toBeGreaterThanOrEqual(1);
  });
});
