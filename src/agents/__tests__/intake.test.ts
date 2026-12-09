import { describe, expect, it } from "vitest";
import {
  INTAKE_PROGRESS_STEPS,
  quantizeRgbaPixelsToNamedColors,
  runIntakeAgent,
} from "../intake";
import { getPublicItemSummary } from "../../domain/privacy";

describe("Intake & Vision Triage Agent", () => {
  it("extracts top dominant named colors from RGBA pixels", () => {
    // 4 navy pixels (#1e3a5f), 2 white pixels, 1 transparent pixel
    const pixels = new Uint8ClampedArray([
      30, 58, 95, 255,
      30, 58, 95, 255,
      30, 58, 95, 255,
      30, 58, 95, 255,
      248, 250, 252, 255,
      248, 250, 252, 255,
      220, 38, 38, 0, // transparent, should be ignored
    ]);

    const colors = quantizeRgbaPixelsToNamedColors(pixels, 3);
    expect(colors[0]).toBe("navy");
    expect(colors).toContain("white");
    expect(colors).not.toContain("red");
  });

  it("flags ID/Cards as sensitive, extracts tags, and masks public summary", async () => {
    const steps: string[] = [];
    const result = await runIntakeAgent(
      {
        kind: "lost",
        title: "Student ID Card #20249901",
        category: "ID/Cards",
        publicDescription:
          "Lost student ID card 20249901 with gold star sticker near Library.",
        location: "Library",
        occurredAt: "2026-12-09T10:00:00.000Z",
        hiddenDetails: {
          serialDigits: "9901",
          freeText: "blue lanyard attached",
        },
      },
      {
        stepDelayMs: 0,
        onStep: (step) => steps.push(step),
      },
    );

    expect(steps).toEqual([...INTAKE_PROGRESS_STEPS]);
    expect(result.item.tags.isSensitive).toBe(true);
    expect(result.item.tags.sensitivityReason).toBeTruthy();
    expect(result.item.tags.visibleText).toContain("20249901");
    expect(result.item.tags.stickersMarks.length).toBeGreaterThan(0);
    expect(result.auditEntry.action).toBe("Intake completed");

    const publicSummary = getPublicItemSummary(result.item, false);
    expect(publicSummary.isMasked).toBe(true);
    expect(publicSummary.publicDescription).toBe(
      "Campus ID card – details hidden until verified.",
    );
    expect(publicSummary.visibleText).toEqual([]);
  });
});
