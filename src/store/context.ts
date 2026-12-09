import { createContext, useContext } from "react";
import type { IntakeProgressStep } from "../agents/intake";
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

export interface ToastMessage {
  id: string;
  kind: "success" | "info" | "warning" | "error";
  title: string;
  message: string;
}

export interface DetectiveState {
  items: Item[];
  matches: Match[];
  verificationSessions: Record<string, VerificationSession>;
  bookings: HandoverBooking[];
  auditLog: AuditEntry[];
  notifications: AppNotification[];
  toasts: ToastMessage[];
  activeTab: AppTab;
  selectedMatchId: string | null;
  selectedTrackerItemId: string | null;
  sampleDataLoaded: boolean;
}

export interface SubmitReportResult {
  item: Item;
  newMatchesCount: number;
}

export interface ActionOutcome {
  ok: boolean;
  error?: string;
}

export interface DetectiveContextValue {
  state: DetectiveState;
  setActiveTab: (tab: AppTab) => void;
  selectMatchForVerification: (matchId: string) => void;
  navigateToTrackerForItem: (itemId: string) => void;
  submitReport: (
    input: IntakeReportInput,
    onProgressStep?: (step: IntakeProgressStep, index: number) => void,
  ) => Promise<SubmitReportResult>;
  loadSampleData: () => void;
  resetAllData: () => void;
  submitVerificationAnswers: (
    matchId: string,
    answersByChallengeId: Record<string, string>,
  ) => void;
  scheduleItemHandover: (params: {
    itemId: string;
    matchId?: string;
    desk: PickupDesk;
    slotIso: string;
    slotLabel: string;
  }) => ActionOutcome;
  markItemRecovered: (itemId: string) => ActionOutcome;
  clearAuditLog: () => void;
  markAllNotificationsRead: () => void;
  dismissToast: (toastId: string) => void;
}

export const DetectiveContext = createContext<DetectiveContextValue | null>(
  null,
);

export function useDetective(): DetectiveContextValue {
  const ctx = useContext(DetectiveContext);
  if (!ctx) {
    throw new Error("useDetective must be used within a DetectiveProvider");
  }
  return ctx;
}
