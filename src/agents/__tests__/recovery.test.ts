import { describe, expect, it } from "vitest";
import {
  generateHandoverSlots,
  scheduleHandover,
  transitionItemStatus,
} from "../recovery";

describe("Notification & Recovery Coordinator Agent", () => {
  it("enforces valid status transitions and rejects invalid jumps", () => {
    const valid = transitionItemStatus(
      "item-1",
      "Reported",
      "Matched",
      "Matched pair created",
    );
    expect(valid.ok).toBe(true);

    const invalid = transitionItemStatus(
      "item-1",
      "Reported",
      "Recovered",
      "Skip everything",
    );
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error).toContain("Invalid status transition");
    }
  });

  it("prevents past handover slots and double-booking the same desk and slot", () => {
    const fixedNow = new Date("2026-12-09T11:00:00.000Z");
    const slots = generateHandoverSlots(fixedNow);
    const futureSlot = slots.find((s) => !s.isPast);
    const pastSlot = new Date("2026-12-08T10:00:00.000Z").toISOString();

    expect(futureSlot).toBeDefined();
    if (!futureSlot) return;

    const pastAttempt = scheduleHandover(
      {
        itemId: "item-1",
        itemLabel: "Black Backpack",
        currentStatus: "Verifying",
        desk: "Library Help Desk",
        slotIso: pastSlot,
        slotLabel: "Yesterday",
      },
      [],
      fixedNow,
    );
    expect(pastAttempt.ok).toBe(false);

    const firstBooking = scheduleHandover(
      {
        itemId: "item-1",
        itemLabel: "Black Backpack",
        currentStatus: "Verifying",
        desk: "Library Help Desk",
        slotIso: futureSlot.slotIso,
        slotLabel: futureSlot.slotLabel,
      },
      [],
      fixedNow,
    );
    expect(firstBooking.ok).toBe(true);
    if (!firstBooking.ok) return;

    const doubleBooking = scheduleHandover(
      {
        itemId: "item-2",
        itemLabel: "Steel Water Bottle",
        currentStatus: "Verifying",
        desk: "Library Help Desk",
        slotIso: futureSlot.slotIso,
        slotLabel: futureSlot.slotLabel,
      },
      [firstBooking.booking],
      fixedNow,
    );
    expect(doubleBooking.ok).toBe(false);
    if (!doubleBooking.ok) {
      expect(doubleBooking.error).toContain("already booked");
    }
  });
});
