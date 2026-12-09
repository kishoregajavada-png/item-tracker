import { describe, expect, it, vi } from "vitest";
import { createSampleCampusData } from "../../domain/sampleData";
import {
  getApiBaseUrl,
  getHandoverSlots,
  recomputeMatches,
  requestHandoverSchedule,
  requestStatusTransition,
  startVerificationSession,
  submitIntakeReport,
  submitVerificationChallenge,
} from "../detectiveApi";

describe("detectiveApi service wrapper", () => {
  it("falls back to local agent execution when VITE_API_URL is unset", async () => {
    expect(getApiBaseUrl("")).toBeNull();

    const intake = await submitIntakeReport(
      {
        kind: "lost",
        title: "Black Backpack",
        category: "Bags/Wallets",
        publicDescription:
          "Black canvas backpack left in Lecture Hall 2 with silver zipper.",
        location: "Lecture Hall",
        occurredAt: "2026-12-09T10:00:00.000Z",
        hiddenDetails: {
          pocketContents: "front pocket: blue pen",
          freeText: "",
        },
      },
      { stepDelayMs: 0 },
    );
    expect(intake.item.status).toBe("Reported");

    const { items } = createSampleCampusData(new Date("2026-12-09T11:00:00.000Z"));
    const matches = await recomputeMatches(items);
    expect(matches.length).toBeGreaterThanOrEqual(1);

    const foundEarbuds = items.find((i) => i.id === "sample-earbuds");
    expect(foundEarbuds).toBeDefined();
    if (!foundEarbuds) return;

    const verification = await startVerificationSession(
      matches[0].id,
      foundEarbuds,
    );
    expect(verification.publicChallenges.length).toBeGreaterThanOrEqual(2);
    for (const c of verification.publicChallenges) {
      expect("expectedAnswer" in c).toBe(false);
    }

    const answers: Record<string, string> = {};
    for (const ch of verification.session.challenges) {
      answers[ch.id] = ch.expectedAnswer;
    }

    const verdict = await submitVerificationChallenge({
      matchId: matches[0].id,
      challenges: verification.session.challenges,
      answersByChallengeId: answers,
      attemptsUsedAfterSubmit: 1,
    });
    expect(verdict.passed).toBe(true);

    const fixedNow = new Date("2026-12-09T11:00:00.000Z");
    const slots = await getHandoverSlots(fixedNow);
    const openSlot = slots.find((s) => !s.isPast);
    expect(openSlot).toBeDefined();
    if (!openSlot) return;

    const scheduled = await requestHandoverSchedule(
      {
        itemId: foundEarbuds.id,
        itemLabel: "Wireless Earbuds",
        currentStatus: "Verifying",
        desk: "Library Help Desk",
        slotIso: openSlot.slotIso,
        slotLabel: openSlot.slotLabel,
      },
      [],
      fixedNow,
    );
    expect(scheduled.ok).toBe(true);

    const transition = await requestStatusTransition({
      itemId: foundEarbuds.id,
      from: "Handover Scheduled",
      to: "Recovered",
      detail: "Picked up at desk",
    });
    expect(transition.ok).toBe(true);
  });

  it("calls remote API endpoint when apiUrl is configured and falls back on network failure", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const { items } = createSampleCampusData(new Date("2026-12-09T11:00:00.000Z"));
    const remoteResult = await recomputeMatches(items, [], {
      apiUrl: "https://api.example.edu/",
      fetchImpl: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe(
      "https://api.example.edu/api/matches/recompute",
    );
    expect(remoteResult).toEqual([]);

    const failingFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error("Network offline"));

    const fallbackResult = await recomputeMatches(items, [], {
      apiUrl: "https://api.example.edu",
      fetchImpl: failingFetch,
      fallbackOnError: true,
    });
    expect(fallbackResult.length).toBeGreaterThanOrEqual(1);
  });
});
