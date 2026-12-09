import { VERIFICATION_SYNONYMS } from "../domain/constants";
import type {
  Challenge,
  ChallengeStatus,
  HiddenDetailKey,
  Item,
  PublicChallenge,
  QuestionFeedback,
  VerificationSession,
  VerificationVerdict,
} from "../domain/types";

export const VERIFICATION_AGENT_NAME = "Ownership Verification Agent";
export const MAX_VERIFICATION_ATTEMPTS = 3;

const FILLER_WORDS = new Set<string>([
  "a",
  "an",
  "the",
  "and",
  "or",
  "with",
  "is",
  "are",
  "was",
  "in",
  "on",
  "at",
  "of",
  "to",
  "for",
  "my",
  "it",
  "has",
  "have",
  "its",
  "there",
  "inside",
  "under",
]);

/**
 * Computes Levenshtein edit distance between two strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j];
    }
  }

  return prev[b.length];
}

export function normalizeAnswerText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizeForVerification(raw: string): string[] {
  const normalized = normalizeAnswerText(raw);
  if (!normalized) return [];

  return normalized
    .split(" ")
    .filter((token) => token.length > 0 && !FILLER_WORDS.has(token))
    .map((token) => VERIFICATION_SYNONYMS[token] ?? token);
}

function tokensMatch(expectedToken: string, candidateToken: string): boolean {
  if (expectedToken === candidateToken) return true;
  if (expectedToken.length > 4 && candidateToken.length > 4) {
    return levenshteinDistance(expectedToken, candidateToken) <= 1;
  }
  return false;
}

function extractPocketQuestion(rawValue: string): {
  question: string;
  answer: string;
} {
  const colonIdx = rawValue.indexOf(":");
  if (colonIdx > 0 && colonIdx < 32) {
    const label = rawValue.slice(0, colonIdx).trim().toLowerCase();
    const answer = rawValue.slice(colonIdx + 1).trim();
    if (label.includes("front")) {
      return {
        question: "What is inside the front zippered pocket?",
        answer: answer || rawValue,
      };
    }
    if (label.includes("side")) {
      return {
        question: "What is stored in the side pocket?",
        answer: answer || rawValue,
      };
    }
    if (label.includes("inner") || label.includes("inside")) {
      return {
        question: "What is inside the inner compartment?",
        answer: answer || rawValue,
      };
    }
  }

  return {
    question: "What specific items are inside the zippered pocket or compartment?",
    answer: rawValue,
  };
}

function ensureQuestionDoesNotLeak(
  question: string,
  expectedAnswer: string,
  publicText: string,
): string {
  const answerTokens = tokenizeForVerification(expectedAnswer).filter(
    (t) => t.length >= 3,
  );
  const qLower = question.toLowerCase();

  const leaksAnswer = answerTokens.some((tok) => qLower.includes(tok));
  if (leaksAnswer) {
    return "What hidden identifying detail did you record for this part of the item?";
  }

  // Also avoid echoing non-generic public-tag details if they overlap with the answer
  const publicTokens = new Set(tokenizeForVerification(publicText));
  const riskyOverlap = answerTokens.some((tok) => publicTokens.has(tok));
  if (riskyOverlap && question.toLowerCase().includes("sticker")) {
    return "What private marking or detail on the item is not visible in the public listing?";
  }

  return question;
}

interface CandidatePrompt {
  answerKind: HiddenDetailKey;
  question: string;
  expectedAnswer: string;
}

function buildCandidatePrompts(item: Item): CandidatePrompt[] {
  const details = item.hiddenDetails;
  const publicSummary = `${item.title} ${item.publicDescription} ${item.tags.color.join(" ")} ${item.tags.stickersMarks.join(" ")}`;
  const candidates: CandidatePrompt[] = [];

  if (details.pocketContents?.trim()) {
    const { question, answer } = extractPocketQuestion(
      details.pocketContents.trim(),
    );
    candidates.push({
      answerKind: "pocketContents",
      question: ensureQuestionDoesNotLeak(question, answer, publicSummary),
      expectedAnswer: answer,
    });
  }

  if (details.stickersMarks?.trim()) {
    candidates.push({
      answerKind: "stickersMarks",
      question: ensureQuestionDoesNotLeak(
        "What hidden sticker, engraving, or internal mark is on the item?",
        details.stickersMarks.trim(),
        publicSummary,
      ),
      expectedAnswer: details.stickersMarks.trim(),
    });
  }

  if (details.serialDigits?.trim()) {
    candidates.push({
      answerKind: "serialDigits",
      question: ensureQuestionDoesNotLeak(
        "What are the last 4 digits or characters of the serial, ID, or badge number?",
        details.serialDigits.trim(),
        publicSummary,
      ),
      expectedAnswer: details.serialDigits.trim(),
    });
  }

  if (details.lockScreenHint?.trim()) {
    candidates.push({
      answerKind: "lockScreenHint",
      question: ensureQuestionDoesNotLeak(
        "What is the lock-screen, wallpaper, or startup note/clue?",
        details.lockScreenHint.trim(),
        publicSummary,
      ),
      expectedAnswer: details.lockScreenHint.trim(),
    });
  }

  if (details.wallpaper?.trim()) {
    candidates.push({
      answerKind: "wallpaper",
      question: ensureQuestionDoesNotLeak(
        "What image or theme appears on the wallpaper or inner cover?",
        details.wallpaper.trim(),
        publicSummary,
      ),
      expectedAnswer: details.wallpaper.trim(),
    });
  }

  if (details.caseColor?.trim()) {
    candidates.push({
      answerKind: "caseColor",
      question: ensureQuestionDoesNotLeak(
        "What is the color or style of the inner lining, sleeve, or protective insert?",
        details.caseColor.trim(),
        publicSummary,
      ),
      expectedAnswer: details.caseColor.trim(),
    });
  }

  if (details.extraPairs) {
    for (const pair of details.extraPairs) {
      if (pair.key.trim() && pair.value.trim()) {
        candidates.push({
          answerKind: "custom",
          question: ensureQuestionDoesNotLeak(
            `What detail matches the item's "${pair.key.trim()}"?`,
            pair.value.trim(),
            publicSummary,
          ),
          expectedAnswer: pair.value.trim(),
        });
      }
    }
  }

  if (details.freeText.trim() && candidates.length < 3) {
    const clauses = details.freeText
      .split(/[.;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);

    const remainingSlots = 3 - candidates.length;
    for (let i = 0; i < Math.min(remainingSlots, clauses.length); i += 1) {
      const clause = clauses[i];
      const question =
        i === 0
          ? "What other specific hidden detail or personal item distinguishes this object?"
          : "Can you name one more unique internal detail or mark from your report?";
      candidates.push({
        answerKind: "custom",
        question: ensureQuestionDoesNotLeak(question, clause, publicSummary),
        expectedAnswer: clause,
      });
    }
  }

  // Guarantee at least 2 questions even if the reporter provided minimal hiddenDetails
  if (candidates.length === 0) {
    candidates.push(
      {
        answerKind: "custom",
        question: "Which campus building or exact spot was this item located in?",
        expectedAnswer: item.location,
      },
      {
        answerKind: "custom",
        question: "What primary color best describes the item?",
        expectedAnswer: item.tags.color[0] ?? "black",
      },
    );
  } else if (candidates.length === 1) {
    candidates.push({
      answerKind: "custom",
      question: "Which campus building or zone was this item reported in?",
      expectedAnswer: item.location,
    });
  }

  return candidates.slice(0, 3);
}

/**
 * Generates 2-3 ownership verification challenges derived from the found item's hiddenDetails.
 */
export function generateVerificationChallenges(
  matchId: string,
  foundItem: Item,
): Challenge[] {
  const prompts = buildCandidatePrompts(foundItem);
  return prompts.map((prompt, index) => ({
    id: `chal-${matchId}-${index + 1}`,
    matchId,
    targetItemId: foundItem.id,
    question: prompt.question,
    answerKind: prompt.answerKind,
    expectedAnswer: prompt.expectedAnswer,
    status: "pending",
  }));
}

export function evaluateSingleAnswer(
  challenge: Challenge,
  userAnswer: string,
): { status: ChallengeStatus; message: QuestionFeedback["message"] } {
  const trimmedUser = userAnswer.trim();
  if (!trimmedUser) {
    return {
      status: "incorrect",
      message: "Doesn't match the finder's record",
    };
  }

  const normExpected = normalizeAnswerText(challenge.expectedAnswer);
  const normUser = normalizeAnswerText(trimmedUser);

  if (normExpected === normUser) {
    return { status: "correct", message: "Correct" };
  }

  // Digit-focused check for serial / ID digits
  if (challenge.answerKind === "serialDigits") {
    const expDigits = challenge.expectedAnswer.replace(/[^a-z0-9]/gi, "").toLowerCase();
    const usrDigits = trimmedUser.replace(/[^a-z0-9]/gi, "").toLowerCase();
    if (expDigits && usrDigits.includes(expDigits)) {
      return { status: "correct", message: "Correct" };
    }
    if (expDigits.length >= 4 && usrDigits.endsWith(expDigits.slice(-4))) {
      return { status: "correct", message: "Correct" };
    }
    if (
      expDigits.length > 4 &&
      usrDigits.length > 4 &&
      levenshteinDistance(expDigits, usrDigits) <= 1
    ) {
      return { status: "borderline", message: "Close, but not quite" };
    }
    return {
      status: "incorrect",
      message: "Doesn't match the finder's record",
    };
  }

  const expectedTokens = tokenizeForVerification(challenge.expectedAnswer);
  const userTokens = tokenizeForVerification(trimmedUser);

  if (expectedTokens.length === 0 || userTokens.length === 0) {
    return {
      status: "incorrect",
      message: "Doesn't match the finder's record",
    };
  }

  let matchedCount = 0;
  for (const exp of expectedTokens) {
    if (userTokens.some((usr) => tokensMatch(exp, usr))) {
      matchedCount += 1;
    }
  }

  const recall = matchedCount / expectedTokens.length;

  if (recall >= 0.65) {
    return { status: "correct", message: "Correct" };
  }

  if (recall >= 0.35) {
    return { status: "borderline", message: "Close, but not quite" };
  }

  return {
    status: "incorrect",
    message: "Doesn't match the finder's record",
  };
}

/**
 * Evaluates a complete submission of verification answers.
 * Never reveals expectedAnswer in the returned verdict or feedback.
 */
export function evaluateVerificationSubmission(
  challenges: readonly Challenge[],
  answersByChallengeId: Record<string, string>,
  attemptsUsedAfterSubmit: number,
  maxAttempts = MAX_VERIFICATION_ATTEMPTS,
): VerificationVerdict {
  const feedback: QuestionFeedback[] = challenges.map((challenge) => {
    const response = evaluateSingleAnswer(
      challenge,
      answersByChallengeId[challenge.id] ?? "",
    );
    return {
      challengeId: challenge.id,
      status: response.status,
      message: response.message,
    };
  });

  const totalQuestions = challenges.length;
  const correctCount = feedback.filter((f) => f.status === "correct").length;
  const wrongCount = totalQuestions - correctCount;
  const passThreshold = Math.ceil((2 / 3) * totalQuestions);

  let passed = false;
  let borderline = false;
  let flagged = false;

  if (wrongCount === 0 || (totalQuestions >= 4 && correctCount >= passThreshold && wrongCount <= 1)) {
    passed = true;
  } else if (wrongCount === 1 && correctCount >= 1) {
    if (attemptsUsedAfterSubmit >= maxAttempts) {
      flagged = true;
    } else {
      borderline = true;
    }
  } else {
    flagged = true;
  }

  if (!passed && attemptsUsedAfterSubmit >= maxAttempts) {
    borderline = false;
    flagged = true;
  }

  const verdict: VerificationVerdict["verdict"] = passed
    ? "verified"
    : flagged
      ? "flagged"
      : "borderline";

  return {
    score: correctCount,
    totalQuestions,
    passed,
    borderline,
    flagged,
    verdict,
    feedback,
  };
}

export function createInitialVerificationSession(
  matchId: string,
  foundItem: Item,
): VerificationSession {
  return {
    matchId,
    targetItemId: foundItem.id,
    attemptsUsed: 0,
    maxAttempts: MAX_VERIFICATION_ATTEMPTS,
    verdict: "pending",
    score: 0,
    challenges: generateVerificationChallenges(matchId, foundItem),
    lastFeedback: [],
    lastAnswers: {},
  };
}

export function toPublicChallengesFromSession(
  session: VerificationSession,
): PublicChallenge[] {
  return session.challenges.map(({ expectedAnswer: _hidden, ...pub }) => pub);
}
