import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from "react";
import type { IntakeProgressStep } from "../agents/intake";
import { MATCHING_AGENT_NAME, runMatchingAgent } from "../agents/matching";
import {
  recomputeMatches,
  submitIntakeReport,
} from "../services/detectiveApi";
import {
  createAuditEntry,
  createNotification,
  RECOVERY_AGENT_NAME,
  scheduleHandover,
  transitionItemStatus,
} from "../agents/recovery";
import {
  createInitialVerificationSession,
  evaluateVerificationSubmission,
  VERIFICATION_AGENT_NAME,
} from "../agents/verification";
import { createSampleCampusData } from "../domain/sampleData";
import type {
  AppNotification,
  AppTab,
  AuditEntry,
  HandoverBooking,
  IntakeReportInput,
  Item,
  Match,
  PickupDesk,
  VerificationSession,
} from "../domain/types";
import {
  DetectiveContext,
  type ActionOutcome,
  type DetectiveContextValue,
  type DetectiveState,
  type SubmitReportResult,
  type ToastMessage,
} from "./context";

const STORAGE_KEY = "lost_found_detective_state_v1";

function createToastId(): string {
  return `toast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const EMPTY_STATE: DetectiveState = {
  items: [],
  matches: [],
  verificationSessions: {},
  bookings: [],
  auditLog: [],
  notifications: [],
  toasts: [],
  activeTab: "report",
  selectedMatchId: null,
  selectedTrackerItemId: null,
  sampleDataLoaded: false,
};

interface PersistedSlice {
  items: Item[];
  matches: Match[];
  verificationSessions: Record<string, VerificationSession>;
  bookings: HandoverBooking[];
  auditLog: AuditEntry[];
  notifications: AppNotification[];
  sampleDataLoaded: boolean;
}

function loadInitialState(): DetectiveState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedSlice>;
    if (!Array.isArray(parsed.items)) return EMPTY_STATE;

    return {
      ...EMPTY_STATE,
      items: parsed.items,
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      verificationSessions:
        parsed.verificationSessions &&
        typeof parsed.verificationSessions === "object"
          ? parsed.verificationSessions
          : {},
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : [],
      sampleDataLoaded: Boolean(parsed.sampleDataLoaded),
    };
  } catch {
    return EMPTY_STATE;
  }
}

type DetectiveAction =
  | { type: "SET_TAB"; tab: AppTab }
  | { type: "ADD_TOAST"; toast: ToastMessage }
  | { type: "DISMISS_TOAST"; toastId: string }
  | { type: "MARK_NOTIFICATIONS_READ" }
  | { type: "CLEAR_AUDIT_LOG" }
  | { type: "RESET_ALL" }
  | {
      type: "INGEST_ITEM_AND_MATCHES";
      item: Item;
      intakeAudit: AuditEntry;
      matches: Match[];
      updatedItems: Item[];
      extraAudits: AuditEntry[];
      extraNotifications: AppNotification[];
      toast: ToastMessage;
    }
  | {
      type: "LOAD_SAMPLE_DATA";
      items: Item[];
      matches: Match[];
      audits: AuditEntry[];
      notifications: AppNotification[];
      toast: ToastMessage;
    }
  | {
      type: "START_VERIFICATION";
      matchId: string;
      session: VerificationSession;
      updatedItems: Item[];
      updatedMatches: Match[];
      audits: AuditEntry[];
    }
  | {
      type: "UPDATE_VERIFICATION";
      matchId: string;
      session: VerificationSession;
      updatedItems: Item[];
      updatedMatches: Match[];
      audits: AuditEntry[];
      notifications: AppNotification[];
      toast: ToastMessage;
    }
  | {
      type: "NAVIGATE_TO_TRACKER";
      itemId: string;
    }
  | {
      type: "COMPLETE_HANDOVER_BOOKING";
      booking: HandoverBooking;
      updatedItems: Item[];
      audits: AuditEntry[];
      notifications: AppNotification[];
      toast: ToastMessage;
    }
  | {
      type: "MARK_RECOVERED";
      updatedItems: Item[];
      audits: AuditEntry[];
      notifications: AppNotification[];
      toast: ToastMessage;
    };

function detectiveReducer(
  state: DetectiveState,
  action: DetectiveAction,
): DetectiveState {
  switch (action.type) {
    case "SET_TAB":
      return { ...state, activeTab: action.tab };

    case "ADD_TOAST":
      return {
        ...state,
        toasts: [...state.toasts.slice(-3), action.toast],
      };

    case "DISMISS_TOAST":
      return {
        ...state,
        toasts: state.toasts.filter((t) => t.id !== action.toastId),
      };

    case "MARK_NOTIFICATIONS_READ":
      return {
        ...state,
        notifications: state.notifications.map((n) => ({ ...n, read: true })),
      };

    case "CLEAR_AUDIT_LOG":
      return {
        ...state,
        auditLog: [],
        toasts: [
          ...state.toasts.slice(-3),
          {
            id: createToastId(),
            kind: "info",
            title: "Activity log cleared",
            message: "All audit entries have been removed.",
          },
        ],
      };

    case "RESET_ALL":
      return {
        ...EMPTY_STATE,
        toasts: [
          {
            id: createToastId(),
            kind: "info",
            title: "Workspace reset",
            message: "Cleared all reports, matches, and activity logs.",
          },
        ],
      };

    case "INGEST_ITEM_AND_MATCHES":
      return {
        ...state,
        items: action.updatedItems,
        matches: action.matches,
        auditLog: [
          ...state.auditLog,
          action.intakeAudit,
          ...action.extraAudits,
        ],
        notifications: [...action.extraNotifications, ...state.notifications],
        toasts: [...state.toasts.slice(-3), action.toast],
      };

    case "LOAD_SAMPLE_DATA":
      return {
        ...state,
        items: action.items,
        matches: action.matches,
        auditLog: [...state.auditLog, ...action.audits],
        notifications: [...action.notifications, ...state.notifications],
        sampleDataLoaded: true,
        toasts: [...state.toasts.slice(-3), action.toast],
      };

    case "START_VERIFICATION":
      return {
        ...state,
        items: action.updatedItems,
        matches: action.updatedMatches,
        verificationSessions: {
          ...state.verificationSessions,
          [action.matchId]: action.session,
        },
        auditLog: [...state.auditLog, ...action.audits],
        selectedMatchId: action.matchId,
        activeTab: "verification",
      };

    case "UPDATE_VERIFICATION":
      return {
        ...state,
        items: action.updatedItems,
        matches: action.updatedMatches,
        verificationSessions: {
          ...state.verificationSessions,
          [action.matchId]: action.session,
        },
        auditLog: [...state.auditLog, ...action.audits],
        notifications: [...action.notifications, ...state.notifications],
        toasts: [...state.toasts.slice(-3), action.toast],
      };

    case "NAVIGATE_TO_TRACKER":
      return {
        ...state,
        selectedTrackerItemId: action.itemId,
        activeTab: "tracker",
      };

    case "COMPLETE_HANDOVER_BOOKING":
      return {
        ...state,
        items: action.updatedItems,
        bookings: [...state.bookings, action.booking],
        auditLog: [...state.auditLog, ...action.audits],
        notifications: [...action.notifications, ...state.notifications],
        toasts: [...state.toasts.slice(-3), action.toast],
      };

    case "MARK_RECOVERED":
      return {
        ...state,
        items: action.updatedItems,
        auditLog: [...state.auditLog, ...action.audits],
        notifications: [...action.notifications, ...state.notifications],
        toasts: [...state.toasts.slice(-3), action.toast],
      };
  }
}

function advanceReportedItemsToMatched(
  items: readonly Item[],
  matches: readonly Match[],
): { updatedItems: Item[]; audits: AuditEntry[] } {
  const matchedItemIds = new Set<string>();
  for (const m of matches) {
    matchedItemIds.add(m.lostId);
    matchedItemIds.add(m.foundId);
  }

  const audits: AuditEntry[] = [];
  const updatedItems = items.map((item) => {
    if (item.status === "Reported" && matchedItemIds.has(item.id)) {
      const transition = transitionItemStatus(
        item.id,
        "Reported",
        "Matched",
        `Cross-modal match score met threshold (>= 40%).`,
        MATCHING_AGENT_NAME,
      );
      if (transition.ok) {
        audits.push(transition.auditEntry);
        return { ...item, status: transition.to };
      }
    }
    return item;
  });

  return { updatedItems, audits };
}

export function DetectiveProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(
    detectiveReducer,
    undefined,
    loadInitialState,
  );

  useEffect(() => {
    try {
      const payload: PersistedSlice = {
        items: state.items,
        matches: state.matches,
        verificationSessions: state.verificationSessions,
        bookings: state.bookings,
        auditLog: state.auditLog,
        notifications: state.notifications,
        sampleDataLoaded: state.sampleDataLoaded,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / privacy mode failures
    }
  }, [
    state.items,
    state.matches,
    state.verificationSessions,
    state.bookings,
    state.auditLog,
    state.notifications,
    state.sampleDataLoaded,
  ]);

  const setActiveTab = useCallback((tab: AppTab) => {
    dispatch({ type: "SET_TAB", tab });
  }, []);

  const dismissToast = useCallback((toastId: string) => {
    dispatch({ type: "DISMISS_TOAST", toastId });
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    dispatch({ type: "MARK_NOTIFICATIONS_READ" });
  }, []);

  const clearAuditLog = useCallback(() => {
    dispatch({ type: "CLEAR_AUDIT_LOG" });
  }, []);

  const resetAllData = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
    dispatch({ type: "RESET_ALL" });
  }, []);

  const submitReport = useCallback(
    async (
      input: IntakeReportInput,
      onProgressStep?: (step: IntakeProgressStep, index: number) => void,
    ): Promise<SubmitReportResult> => {
      const { item, auditEntry } = await submitIntakeReport(input, {
        onStep: onProgressStep,
        stepDelayMs: 400,
      });

      const nextItemsRaw = [item, ...state.items];
      const nextMatches = await recomputeMatches(nextItemsRaw, state.matches);

      const previousMatchIds = new Set(state.matches.map((m) => m.id));
      const newMatches = nextMatches.filter((m) => !previousMatchIds.has(m.id));

      const { updatedItems, audits: matchAudits } =
        advanceReportedItemsToMatched(nextItemsRaw, nextMatches);

      const extraNotifications: AppNotification[] = [];
      if (newMatches.length > 0) {
        const top = newMatches[0];
        extraNotifications.push(
          createNotification(
            "match",
            "New Detective Match Found",
            `${newMatches.length} potential match${newMatches.length > 1 ? "es" : ""} detected (top score: ${top.total}%).`,
            { itemId: item.id, matchId: top.id },
          ),
        );
      }

      const finalItem =
        updatedItems.find((i) => i.id === item.id) ?? item;

      dispatch({
        type: "INGEST_ITEM_AND_MATCHES",
        item: finalItem,
        intakeAudit: auditEntry,
        matches: nextMatches,
        updatedItems,
        extraAudits: matchAudits,
        extraNotifications,
        toast: {
          id: createToastId(),
          kind: newMatches.length > 0 ? "success" : "info",
          title:
            newMatches.length > 0
              ? `Report submitted • ${newMatches.length} match${newMatches.length > 1 ? "es" : ""} found`
              : "Report submitted",
          message:
            newMatches.length > 0
              ? `Cross-Modal Matching Agent scored up to ${newMatches[0].total}%.`
              : "Intake agent tagged your report and is watching for matches.",
        },
      });

      return { item: finalItem, newMatchesCount: newMatches.length };
    },
    [state.items, state.matches],
  );

  const loadSampleData = useCallback(() => {
    if (state.sampleDataLoaded) return;

    const { items: sampleItems, auditEntries } = createSampleCampusData();
    const existingIds = new Set(state.items.map((i) => i.id));
    const mergedItems = [
      ...state.items,
      ...sampleItems.filter((s) => !existingIds.has(s.id)),
    ];

    const nextMatches = runMatchingAgent(mergedItems, state.matches);
    const { updatedItems, audits: matchAudits } =
      advanceReportedItemsToMatched(mergedItems, nextMatches);

    const notifications: AppNotification[] = [];
    if (nextMatches.length > 0) {
      notifications.push(
        createNotification(
          "match",
          "Sample Campus Matches Ready",
          `${nextMatches.length} plausible match${nextMatches.length > 1 ? "es" : ""} identified from the 4 sample campus reports.`,
          { matchId: nextMatches[0].id },
        ),
      );
    }

    dispatch({
      type: "LOAD_SAMPLE_DATA",
      items: updatedItems,
      matches: nextMatches,
      audits: [...auditEntries, ...matchAudits],
      notifications,
      toast: {
        id: createToastId(),
        kind: "success",
        title: "Sample Campus Data Loaded",
        message:
          "Added Campus ID Card, Black Backpack, Steel Water Bottle, and Wireless Earbuds.",
      },
    });
  }, [state.items, state.matches, state.sampleDataLoaded]);

  const selectMatchForVerification = useCallback(
    (matchId: string) => {
      const match = state.matches.find((m) => m.id === matchId);
      if (!match) return;

      const foundItem = state.items.find((i) => i.id === match.foundId);
      if (!foundItem) return;

      const existingSession = state.verificationSessions[matchId];
      const session =
        existingSession ?? createInitialVerificationSession(matchId, foundItem);

      const audits: AuditEntry[] = [];
      const updatedItems = state.items.map((item) => {
        if (
          (item.id === match.lostId || item.id === match.foundId) &&
          item.status === "Matched"
        ) {
          const transition = transitionItemStatus(
            item.id,
            "Matched",
            "Verifying",
            `Ownership verification started for match ${match.id}.`,
            VERIFICATION_AGENT_NAME,
            match.id,
          );
          if (transition.ok) {
            audits.push(transition.auditEntry);
            return { ...item, status: transition.to };
          }
        }
        return item;
      });

      const updatedMatches = state.matches.map((m) =>
        m.id === matchId && m.status === "suggested"
          ? { ...m, status: "verifying" as const }
          : m,
      );

      if (!existingSession) {
        audits.push(
          createAuditEntry(
            VERIFICATION_AGENT_NAME,
            "Verification challenges generated",
            `Prepared ${session.challenges.length} private ownership questions.`,
            { itemId: foundItem.id, matchId },
          ),
        );
      }

      dispatch({
        type: "START_VERIFICATION",
        matchId,
        session,
        updatedItems,
        updatedMatches,
        audits,
      });
    },
    [state.items, state.matches, state.verificationSessions],
  );

  const submitVerificationAnswers = useCallback(
    (matchId: string, answersByChallengeId: Record<string, string>) => {
      const match = state.matches.find((m) => m.id === matchId);
      const session = state.verificationSessions[matchId];
      if (!match || !session) return;
      if (
        session.verdict === "verified" ||
        session.verdict === "flagged" ||
        session.attemptsUsed >= session.maxAttempts
      ) {
        return;
      }

      const nextAttempts = session.attemptsUsed + 1;
      const verdict = evaluateVerificationSubmission(
        session.challenges,
        answersByChallengeId,
        nextAttempts,
        session.maxAttempts,
      );

      const updatedChallenges = session.challenges.map((ch) => {
        const fb = verdict.feedback.find((f) => f.challengeId === ch.id);
        return fb ? { ...ch, status: fb.status } : ch;
      });

      const nextSession: VerificationSession = {
        ...session,
        attemptsUsed: nextAttempts,
        verdict: verdict.verdict,
        score: verdict.score,
        challenges: updatedChallenges,
        lastFeedback: verdict.feedback,
        lastAnswers: answersByChallengeId,
      };

      const audits: AuditEntry[] = [];
      const notifications: AppNotification[] = [];
      let updatedItems = state.items;
      let updatedMatches = state.matches;
      let toast: ToastMessage;

      if (verdict.passed) {
        updatedMatches = state.matches.map((m) =>
          m.id === matchId ? { ...m, status: "verified" as const } : m,
        );
        audits.push(
          createAuditEntry(
            VERIFICATION_AGENT_NAME,
            "Ownership verified",
            `Claimant passed verification (${verdict.score}/${verdict.totalQuestions}) on attempt ${nextAttempts}.`,
            { itemId: session.targetItemId, matchId },
          ),
        );
        notifications.push(
          createNotification(
            "verified",
            "Ownership Verified",
            "Verification passed! You can now schedule a campus desk handover.",
            { itemId: session.targetItemId, matchId },
          ),
        );
        toast = {
          id: createToastId(),
          kind: "success",
          title: "Ownership Verified",
          message: "You can now schedule a pickup handover in the Tracker.",
        };
      } else if (verdict.flagged) {
        updatedMatches = state.matches.map((m) =>
          m.id === matchId ? { ...m, status: "flagged" as const } : m,
        );
        updatedItems = state.items.map((item) => {
          if (
            (item.id === match.lostId || item.id === match.foundId) &&
            item.status === "Verifying"
          ) {
            const tr = transitionItemStatus(
              item.id,
              "Verifying",
              "Flagged for Review",
              `Verification flagged after attempt ${nextAttempts} (${verdict.score}/${verdict.totalQuestions}).`,
              VERIFICATION_AGENT_NAME,
              matchId,
            );
            if (tr.ok) {
              audits.push(tr.auditEntry);
              return { ...item, status: tr.to };
            }
          }
          return item;
        });
        notifications.push(
          createNotification(
            "flagged",
            "Flagged for Campus Security Review",
            "Verification attempts did not match finder records. Sent for manual review.",
            { itemId: session.targetItemId, matchId },
          ),
        );
        toast = {
          id: createToastId(),
          kind: "error",
          title: "Flagged for Review",
          message: "Sent to campus security for manual review.",
        };
      } else {
        const remaining = session.maxAttempts - nextAttempts;
        audits.push(
          createAuditEntry(
            VERIFICATION_AGENT_NAME,
            "Verification borderline",
            `Attempt ${nextAttempts}: ${verdict.score}/${verdict.totalQuestions} matched; ${remaining} attempt(s) remaining.`,
            { itemId: session.targetItemId, matchId },
          ),
        );
        toast = {
          id: createToastId(),
          kind: "warning",
          title: "Borderline Response",
          message: `One answer didn't match. ${remaining} attempt${remaining === 1 ? "" : "s"} left.`,
        };
      }

      dispatch({
        type: "UPDATE_VERIFICATION",
        matchId,
        session: nextSession,
        updatedItems,
        updatedMatches,
        audits,
        notifications,
        toast,
      });
    },
    [state.items, state.matches, state.verificationSessions],
  );

  const navigateToTrackerForItem = useCallback((itemId: string) => {
    dispatch({ type: "NAVIGATE_TO_TRACKER", itemId });
  }, []);

  const scheduleItemHandover = useCallback(
    (params: {
      itemId: string;
      matchId?: string;
      desk: PickupDesk;
      slotIso: string;
      slotLabel: string;
    }): ActionOutcome => {
      const targetItem = state.items.find((i) => i.id === params.itemId);
      if (!targetItem) {
        return { ok: false, error: "Selected item could not be found." };
      }

      const itemLabel = targetItem.tags.isSensitive
        ? `${targetItem.category} item`
        : targetItem.title;

      const result = scheduleHandover(
        {
          itemId: targetItem.id,
          itemLabel,
          currentStatus: targetItem.status,
          matchId: params.matchId,
          desk: params.desk,
          slotIso: params.slotIso,
          slotLabel: params.slotLabel,
        },
        state.bookings,
      );

      if (!result.ok) {
        dispatch({
          type: "ADD_TOAST",
          toast: {
            id: createToastId(),
            kind: "error",
            title: "Scheduling Blocked",
            message: result.error,
          },
        });
        return { ok: false, error: result.error };
      }

      const verifiedMatch = params.matchId
        ? state.matches.find((m) => m.id === params.matchId)
        : state.matches.find(
            (m) =>
              m.status === "verified" &&
              (m.lostId === targetItem.id || m.foundId === targetItem.id),
          );

      const audits: AuditEntry[] = [result.auditEntry];
      const updatedItems = state.items.map((item) => {
        const isPartner =
          verifiedMatch &&
          (item.id === verifiedMatch.lostId || item.id === verifiedMatch.foundId);
        if (
          (item.id === targetItem.id || isPartner) &&
          item.status === "Verifying"
        ) {
          const tr = transitionItemStatus(
            item.id,
            "Verifying",
            "Handover Scheduled",
            `Pickup booked at ${params.desk} (${params.slotLabel}).`,
            RECOVERY_AGENT_NAME,
            verifiedMatch?.id,
          );
          if (tr.ok) {
            audits.push(tr.auditEntry);
            return { ...item, status: tr.to };
          }
        }
        return item;
      });

      dispatch({
        type: "COMPLETE_HANDOVER_BOOKING",
        booking: result.booking,
        updatedItems,
        audits,
        notifications: [result.notification],
        toast: {
          id: createToastId(),
          kind: "success",
          title: "Handover Scheduled",
          message: `${params.desk} • ${params.slotLabel}`,
        },
      });

      return { ok: true };
    },
    [state.bookings, state.items, state.matches],
  );

  const markItemRecovered = useCallback(
    (itemId: string): ActionOutcome => {
      const targetItem = state.items.find((i) => i.id === itemId);
      if (!targetItem) {
        return { ok: false, error: "Item not found." };
      }

      const transition = transitionItemStatus(
        targetItem.id,
        targetItem.status,
        "Recovered",
        "Claimant confirmed pickup completion.",
        "User",
      );

      if (!transition.ok) {
        dispatch({
          type: "ADD_TOAST",
          toast: {
            id: createToastId(),
            kind: "error",
            title: "Invalid Status Transition",
            message: transition.error,
          },
        });
        return { ok: false, error: transition.error };
      }

      const verifiedMatch = state.matches.find(
        (m) =>
          m.status === "verified" &&
          (m.lostId === targetItem.id || m.foundId === targetItem.id),
      );

      const audits: AuditEntry[] = [transition.auditEntry];
      const updatedItems = state.items.map((item) => {
        if (item.id === targetItem.id) {
          return { ...item, status: transition.to };
        }
        const isPartner =
          verifiedMatch &&
          (item.id === verifiedMatch.lostId || item.id === verifiedMatch.foundId);
        if (isPartner && item.status === "Handover Scheduled") {
          const partnerTr = transitionItemStatus(
            item.id,
            "Handover Scheduled",
            "Recovered",
            "Matched counterpart marked recovered upon handover completion.",
            RECOVERY_AGENT_NAME,
            verifiedMatch.id,
          );
          if (partnerTr.ok) {
            audits.push(partnerTr.auditEntry);
            return { ...item, status: partnerTr.to };
          }
        }
        return item;
      });

      const notification = createNotification(
        "handover",
        "Item Marked Recovered",
        "Case closed! Thank you for using The Lost & Found Detective.",
        { itemId: targetItem.id, matchId: verifiedMatch?.id },
      );

      dispatch({
        type: "MARK_RECOVERED",
        updatedItems,
        audits,
        notifications: [notification],
        toast: {
          id: createToastId(),
          kind: "success",
          title: "Item Recovered",
          message: "Recovery pipeline completed and logged.",
        },
      });

      return { ok: true };
    },
    [state.items, state.matches],
  );

  const value = useMemo<DetectiveContextValue>(
    () => ({
      state,
      setActiveTab,
      selectMatchForVerification,
      navigateToTrackerForItem,
      submitReport,
      loadSampleData,
      resetAllData,
      submitVerificationAnswers,
      scheduleItemHandover,
      markItemRecovered,
      clearAuditLog,
      markAllNotificationsRead,
      dismissToast,
    }),
    [
      state,
      setActiveTab,
      selectMatchForVerification,
      navigateToTrackerForItem,
      submitReport,
      loadSampleData,
      resetAllData,
      submitVerificationAnswers,
      scheduleItemHandover,
      markItemRecovered,
      clearAuditLog,
      markAllNotificationsRead,
      dismissToast,
    ],
  );

  return (
    <DetectiveContext.Provider value={value}>
      {children}
    </DetectiveContext.Provider>
  );
}
