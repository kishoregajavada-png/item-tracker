import {
  INTAKE_PROGRESS_STEPS,
  runIntakeAgent,
  type IntakeProgressStep,
  type IntakeResult,
  type RunIntakeOptions,
} from "../agents/intake";
import { runMatchingAgent } from "../agents/matching";
import {
  generateHandoverSlots,
  scheduleHandover,
  transitionItemStatus,
  type HandoverSlotOption,
  type ScheduleHandoverError,
  type ScheduleHandoverSuccess,
  type TransitionError,
  type TransitionResult,
} from "../agents/recovery";
import {
  createInitialVerificationSession,
  evaluateVerificationSubmission,
  MAX_VERIFICATION_ATTEMPTS,
} from "../agents/verification";
import { toPublicChallenges } from "../domain/privacy";
import type {
  Challenge,
  HandoverBooking,
  IntakeReportInput,
  Item,
  Match,
  PickupDesk,
  PublicChallenge,
  RecoveryStatus,
  VerificationSession,
  VerificationVerdict,
} from "../domain/types";

export interface ApiServiceOptions {
  /** Override base URL; defaults to import.meta.env.VITE_API_URL if set. */
  apiUrl?: string;
  /** Fall back to local agent execution if remote fetch fails (default: true). */
  fallbackOnError?: boolean;
  /** Custom fetch implementation (useful for testing). */
  fetchImpl?: typeof fetch;
}

export function getApiBaseUrl(overrideUrl?: string): string | null {
  const envUrl =
    typeof import.meta !== "undefined" && import.meta.env
      ? (import.meta.env.VITE_API_URL as string | undefined)
      : undefined;
  const raw = (overrideUrl ?? envUrl ?? "").trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

async function requestRemoteJson<TResponse>(
  baseUrl: string,
  path: string,
  init: { method: "GET" | "POST" | "PATCH"; body?: unknown },
  fetchImpl: typeof fetch = fetch,
): Promise<TResponse> {
  const response = await fetchImpl(`${baseUrl}${path}`, {
    method: init.method,
    headers: {
      "Content-Type": "application/json",
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });

  if (!response.ok) {
    throw new Error(
      `Detective API request failed (${response.status} ${response.statusText})`,
    );
  }

  return (await response.json()) as TResponse;
}

function emitProgressSteps(
  onStep?: (step: IntakeProgressStep, index: number) => void,
): void {
  if (!onStep) return;
  INTAKE_PROGRESS_STEPS.forEach((step, idx) => {
    onStep(step, idx);
  });
}

/**
 * Wraps the Intake & Vision Triage Agent (`POST /api/items/intake`).
 */
export async function submitIntakeReport(
  input: IntakeReportInput,
  options: RunIntakeOptions & ApiServiceOptions = {},
): Promise<IntakeResult> {
  const baseUrl = getApiBaseUrl(options.apiUrl);
  const fallbackOnError = options.fallbackOnError ?? true;

  if (baseUrl) {
    try {
      emitProgressSteps(options.onStep);
      return await requestRemoteJson<IntakeResult>(
        baseUrl,
        "/api/items/intake",
        { method: "POST", body: input },
        options.fetchImpl,
      );
    } catch (error) {
      if (!fallbackOnError) throw error;
    }
  }

  return runIntakeAgent(input, {
    stepDelayMs: options.stepDelayMs,
    onStep: options.onStep,
    nowIso: options.nowIso,
    itemId: options.itemId,
  });
}

/**
 * Wraps the Cross-Modal Matching Agent (`POST /api/matches/recompute`).
 */
export async function recomputeMatches(
  items: readonly Item[],
  existingMatches: readonly Match[] = [],
  options: ApiServiceOptions = {},
): Promise<Match[]> {
  const baseUrl = getApiBaseUrl(options.apiUrl);
  const fallbackOnError = options.fallbackOnError ?? true;

  if (baseUrl) {
    try {
      return await requestRemoteJson<Match[]>(
        baseUrl,
        "/api/matches/recompute",
        { method: "POST", body: { items, existingMatches } },
        options.fetchImpl,
      );
    } catch (error) {
      if (!fallbackOnError) throw error;
    }
  }

  return runMatchingAgent(items, existingMatches);
}

export interface StartVerificationResult {
  session: VerificationSession;
  publicChallenges: PublicChallenge[];
}

/**
 * Wraps Ownership Verification challenge creation (`POST /api/verifications/:matchId/start`).
 */
export async function startVerificationSession(
  matchId: string,
  foundItem: Item,
  options: ApiServiceOptions = {},
): Promise<StartVerificationResult> {
  const baseUrl = getApiBaseUrl(options.apiUrl);
  const fallbackOnError = options.fallbackOnError ?? true;

  if (baseUrl) {
    try {
      return await requestRemoteJson<StartVerificationResult>(
        baseUrl,
        `/api/verifications/${encodeURIComponent(matchId)}/start`,
        { method: "POST", body: { foundItemId: foundItem.id } },
        options.fetchImpl,
      );
    } catch (error) {
      if (!fallbackOnError) throw error;
    }
  }

  const session = createInitialVerificationSession(matchId, foundItem);
  return {
    session,
    publicChallenges: toPublicChallenges(session.challenges),
  };
}

export interface SubmitVerificationParams {
  matchId: string;
  challenges: readonly Challenge[];
  answersByChallengeId: Record<string, string>;
  attemptsUsedAfterSubmit: number;
  maxAttempts?: number;
}

/**
 * Wraps Ownership Verification answer evaluation (`POST /api/verifications/:matchId/submit`).
 */
export async function submitVerificationChallenge(
  params: SubmitVerificationParams,
  options: ApiServiceOptions = {},
): Promise<VerificationVerdict> {
  const baseUrl = getApiBaseUrl(options.apiUrl);
  const fallbackOnError = options.fallbackOnError ?? true;

  if (baseUrl) {
    try {
      return await requestRemoteJson<VerificationVerdict>(
        baseUrl,
        `/api/verifications/${encodeURIComponent(params.matchId)}/submit`,
        {
          method: "POST",
          body: {
            answersByChallengeId: params.answersByChallengeId,
            attemptsUsedAfterSubmit: params.attemptsUsedAfterSubmit,
          },
        },
        options.fetchImpl,
      );
    } catch (error) {
      if (!fallbackOnError) throw error;
    }
  }

  return evaluateVerificationSubmission(
    params.challenges,
    params.answersByChallengeId,
    params.attemptsUsedAfterSubmit,
    params.maxAttempts ?? MAX_VERIFICATION_ATTEMPTS,
  );
}

/**
 * Wraps Recovery Coordinator slot generation (`GET /api/handovers/slots`).
 */
export async function getHandoverSlots(
  now: Date = new Date(),
  options: ApiServiceOptions = {},
): Promise<HandoverSlotOption[]> {
  const baseUrl = getApiBaseUrl(options.apiUrl);
  const fallbackOnError = options.fallbackOnError ?? true;

  if (baseUrl) {
    try {
      return await requestRemoteJson<HandoverSlotOption[]>(
        baseUrl,
        "/api/handovers/slots",
        { method: "GET" },
        options.fetchImpl,
      );
    } catch (error) {
      if (!fallbackOnError) throw error;
    }
  }

  return generateHandoverSlots(now);
}

export interface RequestHandoverParams {
  itemId: string;
  itemLabel: string;
  currentStatus: RecoveryStatus;
  matchId?: string;
  desk: PickupDesk;
  slotIso: string;
  slotLabel: string;
}

/**
 * Wraps Recovery Coordinator handover scheduling (`POST /api/handovers`).
 */
export async function requestHandoverSchedule(
  params: RequestHandoverParams,
  existingBookings: readonly HandoverBooking[],
  now: Date = new Date(),
  options: ApiServiceOptions = {},
): Promise<ScheduleHandoverSuccess | ScheduleHandoverError> {
  const baseUrl = getApiBaseUrl(options.apiUrl);
  const fallbackOnError = options.fallbackOnError ?? true;

  if (baseUrl) {
    try {
      return await requestRemoteJson<
        ScheduleHandoverSuccess | ScheduleHandoverError
      >(
        baseUrl,
        "/api/handovers",
        { method: "POST", body: params },
        options.fetchImpl,
      );
    } catch (error) {
      if (!fallbackOnError) throw error;
    }
  }

  return scheduleHandover(params, existingBookings, now);
}

export interface RequestStatusTransitionParams {
  itemId: string;
  from: RecoveryStatus;
  to: RecoveryStatus;
  detail: string;
  actor?: string;
  matchId?: string;
  nowIso?: string;
}

/**
 * Wraps Recovery Coordinator pipeline status transitions (`PATCH /api/items/:id/status`).
 */
export async function requestStatusTransition(
  params: RequestStatusTransitionParams,
  options: ApiServiceOptions = {},
): Promise<TransitionResult | TransitionError> {
  const baseUrl = getApiBaseUrl(options.apiUrl);
  const fallbackOnError = options.fallbackOnError ?? true;

  if (baseUrl) {
    try {
      return await requestRemoteJson<TransitionResult | TransitionError>(
        baseUrl,
        `/api/items/${encodeURIComponent(params.itemId)}/status`,
        {
          method: "PATCH",
          body: {
            from: params.from,
            to: params.to,
            detail: params.detail,
            actor: params.actor,
            matchId: params.matchId,
          },
        },
        options.fetchImpl,
      );
    } catch (error) {
      if (!fallbackOnError) throw error;
    }
  }

  return transitionItemStatus(
    params.itemId,
    params.from,
    params.to,
    params.detail,
    params.actor,
    params.matchId,
    params.nowIso,
  );
}

export const detectiveApi = {
  getApiBaseUrl,
  submitIntakeReport,
  recomputeMatches,
  startVerificationSession,
  submitVerificationChallenge,
  getHandoverSlots,
  requestHandoverSchedule,
  requestStatusTransition,
};
