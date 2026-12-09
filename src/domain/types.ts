export type ItemKind = "lost" | "found";

export type Category =
  | "ID/Cards"
  | "Electronics"
  | "Bags/Wallets"
  | "Bottles/Accessories"
  | "Books/Notes"
  | "Other";

export type CampusLocation =
  | "Library"
  | "Lecture Hall"
  | "Lab Block"
  | "Cafeteria"
  | "Gate/Shuttle";

export type RecoveryStatus =
  | "Reported"
  | "Matched"
  | "Verifying"
  | "Handover Scheduled"
  | "Recovered"
  | "Flagged for Review";

export type MatchStatus =
  | "suggested"
  | "verifying"
  | "verified"
  | "flagged"
  | "dismissed";

export type HiddenDetailKey =
  | "pocketContents"
  | "stickersMarks"
  | "serialDigits"
  | "lockScreenHint"
  | "wallpaper"
  | "caseColor"
  | "custom";

export interface HiddenDetails {
  pocketContents?: string;
  stickersMarks?: string;
  serialDigits?: string;
  lockScreenHint?: string;
  wallpaper?: string;
  caseColor?: string;
  freeText: string;
  extraPairs?: Array<{ key: string; value: string }>;
}

export interface Tags {
  color: string[];
  category: Category;
  brand?: string;
  visibleText: string[];
  stickersMarks: string[];
  isSensitive: boolean;
  sensitivityReason?: string;
}

export interface Item {
  id: string;
  kind: ItemKind;
  title: string;
  category: Category;
  publicDescription: string;
  imageUrl: string;
  location: CampusLocation;
  occurredAt: string;
  hiddenDetails: HiddenDetails;
  tags: Tags;
  status: RecoveryStatus;
  createdAt: string;
  ownerId?: string;
}

export interface MatchScores {
  visual: number;
  description: number;
  location: number;
  time: number;
}

export interface MatchComponentReasons {
  visual: string;
  description: string;
  location: string;
  time: string;
}

export interface Match {
  id: string;
  lostId: string;
  foundId: string;
  scores: MatchScores;
  total: number;
  reasons: string[];
  componentReasons: MatchComponentReasons;
  status: MatchStatus;
}

export type ChallengeStatus = "pending" | "correct" | "borderline" | "incorrect";

export interface Challenge {
  id: string;
  matchId: string;
  targetItemId: string;
  question: string;
  answerKind: HiddenDetailKey;
  expectedAnswer: string;
  status: ChallengeStatus;
}

export type PublicChallenge = Omit<Challenge, "expectedAnswer">;

export type VerificationVerdictKind =
  | "pending"
  | "verified"
  | "borderline"
  | "flagged";

export interface QuestionFeedback {
  challengeId: string;
  status: ChallengeStatus;
  message: "Correct" | "Close, but not quite" | "Doesn't match the finder's record";
}

export interface VerificationVerdict {
  score: number;
  totalQuestions: number;
  passed: boolean;
  borderline: boolean;
  flagged: boolean;
  verdict: VerificationVerdictKind;
  feedback: QuestionFeedback[];
}

export interface VerificationSession {
  matchId: string;
  targetItemId: string;
  attemptsUsed: number;
  maxAttempts: number;
  verdict: VerificationVerdictKind;
  score: number;
  challenges: Challenge[];
  lastFeedback: QuestionFeedback[];
  lastAnswers: Record<string, string>;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  itemId?: string;
  matchId?: string;
  detail: string;
}

export type NotificationKind = "match" | "verified" | "handover" | "flagged" | "info";

export interface AppNotification {
  id: string;
  timestamp: string;
  kind: NotificationKind;
  title: string;
  message: string;
  itemId?: string;
  matchId?: string;
  read: boolean;
}

export type PickupDesk =
  | "Library Help Desk"
  | "Security Office, Gate"
  | "Student Services";

export interface HandoverBooking {
  id: string;
  itemId: string;
  matchId?: string;
  desk: PickupDesk;
  slotIso: string;
  slotLabel: string;
  scheduledAt: string;
}

export type AppTab = "report" | "matches" | "verification" | "tracker";

export interface IntakeReportInput {
  kind: ItemKind;
  title: string;
  category: Category;
  publicDescription: string;
  imageUrl?: string;
  presetId?: string;
  declaredColors?: string[];
  location: CampusLocation;
  occurredAt: string;
  hiddenDetails: HiddenDetails;
  ownerId?: string;
}

export interface PresetImage {
  id: string;
  label: string;
  category: Category;
  colors: string[];
  dataUrl: string;
}
