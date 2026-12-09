import { useState, type FormEvent } from "react";
import { toPublicChallengesFromSession } from "../agents/verification";
import {
  AlertTriangleIcon,
  CalendarClockIcon,
  CheckIcon,
  LockIcon,
  ShieldCheckIcon,
} from "../components/Icons";
import { getMatchItemSummary } from "../domain/privacy";
import type {
  Item,
  Match,
  QuestionFeedback,
  VerificationSession,
  VerificationVerdictKind,
} from "../domain/types";
import { useDetective } from "../store/context";

function statusPillMeta(
  verdict: VerificationVerdictKind,
  attemptsUsed: number,
): { label: string; className: string } {
  switch (verdict) {
    case "verified":
      return { label: "Verified", className: "badge--green" };
    case "borderline":
      return { label: "Borderline", className: "badge--amber" };
    case "flagged":
      return { label: "Flagged", className: "badge--red" };
    default:
      return attemptsUsed > 0
        ? { label: "In progress", className: "badge--amber" }
        : { label: "Pending", className: "badge--gray" };
  }
}

function feedbackBadgeClass(status: QuestionFeedback["status"]): string {
  switch (status) {
    case "correct":
      return "feedback-pill feedback-pill--green";
    case "borderline":
      return "feedback-pill feedback-pill--amber";
    case "incorrect":
      return "feedback-pill feedback-pill--red";
    default:
      return "feedback-pill";
  }
}

interface WorkspaceProps {
  match: Match;
  lostItem: Item;
  foundItem: Item;
  session: VerificationSession;
}

function VerificationWorkspace({
  match,
  lostItem,
  foundItem,
  session,
}: WorkspaceProps) {
  const { submitVerificationAnswers, navigateToTrackerForItem } =
    useDetective();

  const publicChallenges = toPublicChallengesFromSession(session);
  const [answers, setAnswers] = useState<Record<string, string>>(
    () => ({ ...session.lastAnswers }),
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const lostSummary = getMatchItemSummary(lostItem, match);
  const foundSummary = getMatchItemSummary(foundItem, match);
  const pill = statusPillMeta(session.verdict, session.attemptsUsed);
  const attemptsLeft = Math.max(0, session.maxAttempts - session.attemptsUsed);
  const isLocked =
    session.verdict === "verified" ||
    session.verdict === "flagged" ||
    attemptsLeft === 0;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isLocked) return;

    const missing = publicChallenges.some((ch) => !(answers[ch.id] ?? "").trim());
    if (missing) {
      setValidationError(
        "Please answer all verification questions before submitting.",
      );
      return;
    }

    setValidationError(null);
    submitVerificationAnswers(match.id, answers);
  };

  return (
    <div className="view-grid view-grid--verification">
      <aside className="card" aria-labelledby="verify-summary-heading">
        <div className="verify-summary__top">
          <h2 id="verify-summary-heading" className="card__title">
            Match Summary
          </h2>
          <span className={`badge ${pill.className}`}>{pill.label}</span>
        </div>

        <div className="attempt-counter" aria-live="polite">
          <span>Attempts</span>
          <strong>
            {session.attemptsUsed} / {session.maxAttempts} ({attemptsLeft} left)
          </strong>
        </div>

        <div className="masked-stack">
          <div className="masked-box">
            <div className="masked-box__header">
              <span className="badge badge--red">Lost Item</span>
              <span className="masked-box__loc">{lostSummary.location}</span>
            </div>
            <dl className="masked-dl">
              <div>
                <dt>Category</dt>
                <dd>{lostSummary.category}</dd>
              </div>
              <div>
                <dt>Colors</dt>
                <dd>{lostSummary.colors.join(", ")}</dd>
              </div>
            </dl>
          </div>

          <div className="masked-box">
            <div className="masked-box__header">
              <span className="badge badge--green">Found Item</span>
              <span className="masked-box__loc">{foundSummary.location}</span>
            </div>
            <dl className="masked-dl">
              <div>
                <dt>Category</dt>
                <dd>{foundSummary.category}</dd>
              </div>
              <div>
                <dt>Colors</dt>
                <dd>{foundSummary.colors.join(", ")}</dd>
              </div>
            </dl>

            {session.verdict === "verified" && foundSummary.revealedDescription ? (
              <div className="revealed-desc">
                <strong>{foundSummary.revealedTitle}:</strong>{" "}
                <span>{foundSummary.revealedDescription}</span>
              </div>
            ) : (
              <p className="masked-box__shield">
                <LockIcon size={12} />
                <span>
                  Finder description stays hidden until answers are verified.
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="match-reasons-box">
          <h3 className="match-reasons-box__title">
            Match Confidence ({match.total}%)
          </h3>
          <ul className="reason-list">
            {match.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      </aside>

      <section className="card" aria-labelledby="verify-qa-heading">
        <div className="card__header">
          <div>
            <h2 id="verify-qa-heading" className="card__title">
              Ownership Verification Q&amp;A
            </h2>
            <p className="card__subtitle">
              Answer the private questions derived from the finder&apos;s
              record. Typo-tolerant and synonym-aware matching is active.
            </p>
          </div>
          {session.attemptsUsed > 0 && (
            <span className="score-pill">
              Score: {session.score} / {publicChallenges.length}
            </span>
          )}
        </div>

        {session.verdict === "verified" && (
          <div className="banner banner--green" role="status">
            <CheckIcon size={18} />
            <div className="banner__content">
              <strong>Ownership Verified!</strong>
              <p>
                Your answers matched the finder&apos;s private record. Proceed
                to schedule a campus pickup slot.
              </p>
            </div>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => navigateToTrackerForItem(session.targetItemId)}
            >
              <CalendarClockIcon size={15} />
              <span>Schedule Handover</span>
            </button>
          </div>
        )}

        {session.verdict === "borderline" && (
          <div className="banner banner--amber" role="status">
            <AlertTriangleIcon size={18} />
            <div className="banner__content">
              <strong>Borderline Match</strong>
              <p>
                One answer didn&apos;t match. You can retry ({attemptsLeft}{" "}
                attempt{attemptsLeft === 1 ? "" : "s"} left).
              </p>
            </div>
          </div>
        )}

        {session.verdict === "flagged" && (
          <div className="banner banner--red" role="alert">
            <AlertTriangleIcon size={18} />
            <div className="banner__content">
              <strong>Verification Flagged</strong>
              <p>Sent to campus security for manual review.</p>
            </div>
          </div>
        )}

        <form className="form" onSubmit={handleSubmit} noValidate>
          {publicChallenges.map((challenge, index) => {
            const fb = session.lastFeedback.find(
              (f) => f.challengeId === challenge.id,
            );
            const inputId = `challenge-input-${challenge.id}`;

            return (
              <div key={challenge.id} className="challenge-item">
                <div className="challenge-item__header">
                  <label className="field__label" htmlFor={inputId}>
                    Question {index + 1}: {challenge.question}
                  </label>
                  {fb && (
                    <span className={feedbackBadgeClass(fb.status)}>
                      {fb.message}
                    </span>
                  )}
                </div>
                <input
                  id={inputId}
                  type="text"
                  className="input"
                  placeholder="Enter your answer..."
                  value={answers[challenge.id] ?? ""}
                  disabled={isLocked}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [challenge.id]: e.target.value,
                    }))
                  }
                />
              </div>
            );
          })}

          {validationError && (
            <p className="field__error" role="alert">
              {validationError}
            </p>
          )}

          <div className="form-actions">
            <button
              type="submit"
              className="btn btn--primary"
              disabled={isLocked}
            >
              <ShieldCheckIcon size={16} />
              <span>
                {session.verdict === "verified"
                  ? "Verified"
                  : session.verdict === "flagged"
                    ? "Retries Disabled (Flagged)"
                    : session.attemptsUsed > 0
                      ? "Resubmit Answers"
                      : "Submit Verification Answers"}
              </span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function VerificationView() {
  const { state, selectMatchForVerification, setActiveTab } = useDetective();

  const selectedMatch = state.selectedMatchId
    ? state.matches.find((m) => m.id === state.selectedMatchId)
    : undefined;

  const session = selectedMatch
    ? state.verificationSessions[selectedMatch.id]
    : undefined;
  const lostItem = selectedMatch
    ? state.items.find((i) => i.id === selectedMatch.lostId)
    : undefined;
  const foundItem = selectedMatch
    ? state.items.find((i) => i.id === selectedMatch.foundId)
    : undefined;

  if (!selectedMatch || !session || !lostItem || !foundItem) {
    return (
      <section className="card empty-state" aria-labelledby="verify-empty-title">
        <ShieldCheckIcon size={32} />
        <h2 id="verify-empty-title">No Match Selected for Verification</h2>
        <p>
          {state.matches.length > 0
            ? "Choose a candidate match from Detective Matches (or pick one below) to start the private ownership challenge."
            : "Once the Matching Agent pairs a lost and found report, you can verify ownership here using private challenge questions."}
        </p>

        {state.matches.length > 0 ? (
          <div className="quick-match-list">
            {state.matches.slice(0, 4).map((m) => {
              const found = state.items.find((i) => i.id === m.foundId);
              if (!found) return null;
              return (
                <button
                  key={m.id}
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => selectMatchForVerification(m.id)}
                >
                  Verify {found.category} at {found.location} ({m.total}%)
                </button>
              );
            })}
          </div>
        ) : (
          <div className="empty-state__actions">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => setActiveTab("matches")}
            >
              Go to Detective Matches
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setActiveTab("report")}
            >
              Report Item
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <VerificationWorkspace
      key={selectedMatch.id}
      match={selectedMatch}
      lostItem={lostItem}
      foundItem={foundItem}
      session={session}
    />
  );
}
