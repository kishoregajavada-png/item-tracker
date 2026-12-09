import { describe, expect, it } from "vitest";
import {
  evaluateVerificationSubmission,
  generateVerificationChallenges,
  levenshteinDistance,
} from "../verification";
import { toPublicChallenges } from "../../domain/privacy";
import type { Item } from "../../domain/types";

const foundBackpack: Item = {
  id: "found-bp",
  kind: "found",
  title: "Black Backpack",
  category: "Bags/Wallets",
  publicDescription: "Black canvas backpack with silver zipper.",
  imageUrl: "",
  location: "Lecture Hall",
  occurredAt: "2026-12-09T10:20:00.000Z",
  hiddenDetails: {
    pocketContents: "front pocket: blue pen and a library card",
    stickersMarks: "rocket patch inside flap",
    serialDigits: "4821",
    freeText: "",
  },
  tags: {
    color: ["black", "silver"],
    category: "Bags/Wallets",
    visibleText: [],
    stickersMarks: [],
    isSensitive: false,
  },
  status: "Matched",
  createdAt: "2026-12-09T10:25:00.000Z",
};

describe("Ownership Verification Agent", () => {
  it("computes Levenshtein distance accurately", () => {
    expect(levenshteinDistance("library", "librery")).toBe(1);
    expect(levenshteinDistance("rocket", "rockit")).toBe(1);
    expect(levenshteinDistance("blue", "red")).toBe(4);
  });

  it("generates 2-3 specific questions without leaking expected answers", () => {
    const challenges = generateVerificationChallenges("match-1", foundBackpack);
    expect(challenges.length).toBe(3);

    for (const c of challenges) {
      expect(c.question.toLowerCase()).not.toContain("blue pen");
      expect(c.question.toLowerCase()).not.toContain("rocket");
      expect(c.question.toLowerCase()).not.toContain("4821");
    }

    const publicChallenges = toPublicChallenges(challenges);
    for (const pub of publicChallenges) {
      expect("expectedAnswer" in pub).toBe(false);
    }
  });

  it("passes with synonyms and Levenshtein<=1, handles borderline and flagging", () => {
    const challenges = generateVerificationChallenges("match-1", foundBackpack);

    // Passing with synonym (navy -> blue) & typo (librery -> library, rockit -> rocket)
    const passingAnswers: Record<string, string> = {
      [challenges[0].id]: "navy pen and librery card",
      [challenges[1].id]: "rockit patch inside flap",
      [challenges[2].id]: "4821",
    };
    const passVerdict = evaluateVerificationSubmission(challenges, passingAnswers, 1);
    expect(passVerdict.passed).toBe(true);
    expect(passVerdict.verdict).toBe("verified");

    // Borderline (1 wrong)
    const borderlineAnswers: Record<string, string> = {
      ...passingAnswers,
      [challenges[2].id]: "9999",
    };
    const borderlineVerdict = evaluateVerificationSubmission(
      challenges,
      borderlineAnswers,
      1,
    );
    expect(borderlineVerdict.borderline).toBe(true);
    expect(borderlineVerdict.verdict).toBe("borderline");

    // Auto-flagged on 3rd failed attempt
    const thirdAttemptVerdict = evaluateVerificationSubmission(
      challenges,
      borderlineAnswers,
      3,
    );
    expect(thirdAttemptVerdict.flagged).toBe(true);
    expect(thirdAttemptVerdict.verdict).toBe("flagged");

    // Never leak expected answers in feedback messages
    for (const fb of thirdAttemptVerdict.feedback) {
      expect(fb.message).not.toContain("4821");
      expect(fb.message).not.toContain("blue pen");
    }
  });
});
