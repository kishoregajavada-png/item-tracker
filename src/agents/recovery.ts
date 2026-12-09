import {
  ALLOWED_STATUS_TRANSITIONS,
  PICKUP_DESKS,
} from "../domain/constants";
import type {
  AppNotification,
  AuditEntry,
  HandoverBooking,
  NotificationKind,
  PickupDesk,
  RecoveryStatus,
} from "../domain/types";

export const RECOVERY_AGENT_NAME = "Recovery Coordinator Agent";

function createId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${randomPart}`;
}

export interface TransitionResult {
  ok: true;
  from: RecoveryStatus;
  to: RecoveryStatus;
  auditEntry: AuditEntry;
}

export interface TransitionError {
  ok: false;
  error: string;
}

export function canTransitionStatus(
  from: RecoveryStatus,
  to: RecoveryStatus,
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

export function transitionItemStatus(
  itemId: string,
  from: RecoveryStatus,
  to: RecoveryStatus,
  detail: string,
  actor = RECOVERY_AGENT_NAME,
  matchId?: string,
  nowIso = new Date().toISOString(),
): TransitionResult | TransitionError {
  if (!canTransitionStatus(from, to)) {
    const allowed = ALLOWED_STATUS_TRANSITIONS[from];
    const allowedText =
      allowed.length > 0 ? allowed.join(" or ") : "no further transitions";
    return {
      ok: false,
      error: `Invalid status transition from "${from}" to "${to}". Allowed next stage(s): ${allowedText}.`,
    };
  }

  return {
    ok: true,
    from,
    to,
    auditEntry: {
      id: createId("audit"),
      timestamp: nowIso,
      actor,
      action: `Status updated: ${from} → ${to}`,
      itemId,
      matchId,
      detail,
    },
  };
}

export function createNotification(
  kind: NotificationKind,
  title: string,
  message: string,
  options?: {
    itemId?: string;
    matchId?: string;
    nowIso?: string;
  },
): AppNotification {
  return {
    id: createId("notif"),
    timestamp: options?.nowIso ?? new Date().toISOString(),
    kind,
    title,
    message,
    itemId: options?.itemId,
    matchId: options?.matchId,
    read: false,
  };
}

export function createAuditEntry(
  actor: string,
  action: string,
  detail: string,
  options?: {
    itemId?: string;
    matchId?: string;
    nowIso?: string;
  },
): AuditEntry {
  return {
    id: createId("audit"),
    timestamp: options?.nowIso ?? new Date().toISOString(),
    actor,
    action,
    itemId: options?.itemId,
    matchId: options?.matchId,
    detail,
  };
}

export interface HandoverSlotOption {
  slotIso: string;
  slotLabel: string;
  dayLabel: string;
  isPast: boolean;
}

const DAILY_HOURS = [10, 13, 16] as const;

/**
 * Generates pickup time slots over the next 3 days (today, +1 day, +2 days).
 */
export function generateHandoverSlots(
  now: Date = new Date(),
): HandoverSlotOption[] {
  const slots: HandoverSlotOption[] = [];

  for (let dayOffset = 0; dayOffset < 3; dayOffset += 1) {
    const dayBase = new Date(now);
    dayBase.setDate(now.getDate() + dayOffset);

    const dayLabel =
      dayOffset === 0
        ? "Today"
        : dayOffset === 1
          ? "Tomorrow"
          : dayBase.toLocaleDateString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
            });

    for (const hour of DAILY_HOURS) {
      const slotDate = new Date(
        dayBase.getFullYear(),
        dayBase.getMonth(),
        dayBase.getDate(),
        hour,
        0,
        0,
        0,
      );

      const timeLabel = slotDate.toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
      });

      slots.push({
        slotIso: slotDate.toISOString(),
        slotLabel: `${dayLabel}, ${timeLabel}`,
        dayLabel,
        isPast: slotDate.getTime() <= now.getTime(),
      });
    }
  }

  return slots;
}

export interface ScheduleHandoverSuccess {
  ok: true;
  booking: HandoverBooking;
  auditEntry: AuditEntry;
  notification: AppNotification;
}

export interface ScheduleHandoverError {
  ok: false;
  error: string;
}

export function scheduleHandover(
  params: {
    itemId: string;
    itemLabel: string;
    currentStatus: RecoveryStatus;
    matchId?: string;
    desk: PickupDesk;
    slotIso: string;
    slotLabel: string;
  },
  existingBookings: readonly HandoverBooking[],
  now: Date = new Date(),
): ScheduleHandoverSuccess | ScheduleHandoverError {
  if (!PICKUP_DESKS.includes(params.desk)) {
    return {
      ok: false,
      error: `Unknown pickup desk "${params.desk}".`,
    };
  }

  const slotMs = Date.parse(params.slotIso);
  if (Number.isNaN(slotMs) || slotMs <= now.getTime()) {
    return {
      ok: false,
      error: "Cannot schedule a handover in the past. Please choose an upcoming slot.",
    };
  }

  if (!canTransitionStatus(params.currentStatus, "Handover Scheduled")) {
    return {
      ok: false,
      error: `Item must be in "Verifying" status before scheduling handover (currently "${params.currentStatus}").`,
    };
  }

  const isDoubleBooked = existingBookings.some(
    (b) => b.desk === params.desk && b.slotIso === params.slotIso,
  );
  if (isDoubleBooked) {
    return {
      ok: false,
      error: `${params.desk} is already booked for ${params.slotLabel}. Please pick another slot or desk.`,
    };
  }

  const nowIso = now.toISOString();
  const booking: HandoverBooking = {
    id: createId("handover"),
    itemId: params.itemId,
    matchId: params.matchId,
    desk: params.desk,
    slotIso: params.slotIso,
    slotLabel: params.slotLabel,
    scheduledAt: nowIso,
  };

  const auditEntry = createAuditEntry(
    RECOVERY_AGENT_NAME,
    "Handover scheduled",
    `Scheduled pickup at ${params.desk} for ${params.slotLabel}.`,
    {
      itemId: params.itemId,
      matchId: params.matchId,
      nowIso,
    },
  );

  const notification = createNotification(
    "handover",
    "Handover Scheduled",
    `Pickup for ${params.itemLabel} confirmed at ${params.desk} (${params.slotLabel}).`,
    {
      itemId: params.itemId,
      matchId: params.matchId,
      nowIso,
    },
  );

  return {
    ok: true,
    booking,
    auditEntry,
    notification,
  };
}
