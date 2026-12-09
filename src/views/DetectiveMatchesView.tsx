import { useMemo, useState } from "react";
import {
  CalendarClockIcon,
  LockIcon,
  ShieldCheckIcon,
  SparkSearchIcon,
} from "../components/Icons";
import { getMatchItemSummary } from "../domain/privacy";
import type { Match } from "../domain/types";
import { useDetective } from "../store/context";

type MatchFilterKind = "all" | "lost" | "found";

function scoreTone(total: number): "high" | "medium" | "low" {
  if (total >= 75) return "high";
  if (total >= 55) return "medium";
  return "low";
}

function matchStatusLabel(status: Match["status"]): {
  label: string;
  tone: string;
} {
  switch (status) {
    case "verified":
      return { label: "Verified", tone: "badge--green" };
    case "verifying":
      return { label: "Verifying", tone: "badge--amber" };
    case "flagged":
      return { label: "Flagged", tone: "badge--red" };
    case "dismissed":
      return { label: "Dismissed", tone: "badge--gray" };
    default:
      return { label: "Suggested Match", tone: "badge--gray" };
  }
}

function ScoreRing({ total }: { total: number }) {
  const tone = scoreTone(total);
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, total));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className={`score-ring score-ring--${tone}`}
      aria-label={`Match score ${clamped} percent`}
    >
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          opacity="0.18"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 32 32)"
        />
      </svg>
      <span className="score-ring__text">{clamped}%</span>
    </div>
  );
}

export function DetectiveMatchesView() {
  const {
    state,
    selectMatchForVerification,
    navigateToTrackerForItem,
    setActiveTab,
    loadSampleData,
  } = useDetective();

  const [kindFilter, setKindFilter] = useState<MatchFilterKind>("all");
  const [minScore, setMinScore] = useState<number>(40);

  const itemsById = useMemo(() => {
    const map = new Map(state.items.map((item) => [item.id, item]));
    return map;
  }, [state.items]);

  const filteredMatches = useMemo(() => {
    return state.matches
      .filter((m) => m.total >= minScore && m.status !== "dismissed")
      .sort((a, b) => b.total - a.total);
  }, [state.matches, minScore]);

  return (
    <section className="stack" aria-labelledby="matches-heading">
      <div className="card">
        <div className="matches-toolbar">
          <div>
            <h2 id="matches-heading" className="card__title">
              Detective Matches
            </h2>
            <p className="card__subtitle">
              Scores combine visual cues, description similarity, campus
              location, and time proximity.
            </p>
          </div>

          <div className="matches-controls">
            <div
              className="segmented"
              role="group"
              aria-label="Filter match perspective"
            >
              <button
                type="button"
                className={`segmented__btn ${kindFilter === "all" ? "segmented__btn--active" : ""}`}
                aria-pressed={kindFilter === "all"}
                onClick={() => setKindFilter("all")}
              >
                All
              </button>
              <button
                type="button"
                className={`segmented__btn ${kindFilter === "lost" ? "segmented__btn--active" : ""}`}
                aria-pressed={kindFilter === "lost"}
                onClick={() => setKindFilter("lost")}
              >
                Lost-only
              </button>
              <button
                type="button"
                className={`segmented__btn ${kindFilter === "found" ? "segmented__btn--active" : ""}`}
                aria-pressed={kindFilter === "found"}
                onClick={() => setKindFilter("found")}
              >
                Found-only
              </button>
            </div>

            <div className="slider-field">
              <label htmlFor="min-score-slider" className="slider-field__label">
                Min score: <strong>{minScore}%</strong>
              </label>
              <input
                id="min-score-slider"
                type="range"
                min={0}
                max={100}
                step={5}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
              />
            </div>
          </div>
        </div>
      </div>

      {filteredMatches.length === 0 ? (
        <div className="card empty-state">
          <SparkSearchIcon size={32} />
          <h3>No matches at {minScore}% or higher</h3>
          <p>
            {state.items.length === 0
              ? "Report both a lost and found item (or load the sample campus dataset) to see cross-modal detective matches."
              : state.matches.length === 0
                ? "No lost/found pairs have scored at least 40% yet. Try reporting a matching item or checking a lower threshold."
                : "Lower the minimum score slider to inspect candidate pairs."}
          </p>
          <div className="empty-state__actions">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => setActiveTab("report")}
            >
              Report an Item
            </button>
            {!state.sampleDataLoaded && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={loadSampleData}
              >
                Load Sample Campus Data
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="matches-list">
          {filteredMatches.map((match) => {
            const lostItem = itemsById.get(match.lostId);
            const foundItem = itemsById.get(match.foundId);
            if (!lostItem || !foundItem) return null;

            const lostSummary = getMatchItemSummary(lostItem, match);
            const foundSummary = getMatchItemSummary(foundItem, match);
            const statusPill = matchStatusLabel(match.status);
            const showLost = kindFilter === "all" || kindFilter === "lost";
            const showFound = kindFilter === "all" || kindFilter === "found";

            return (
              <article
                key={match.id}
                className="card match-card"
                aria-label={`Match score ${match.total}%`}
              >
                <div className="match-card__header">
                  <div className="match-card__score-wrap">
                    <ScoreRing total={match.total} />
                    <div>
                      <div className="match-card__title-row">
                        <span className={`badge ${statusPill.tone}`}>
                          {statusPill.label}
                        </span>
                        {(lostSummary.isSensitive || foundSummary.isSensitive) && (
                          <span className="badge badge--amber">
                            <LockIcon size={11} />
                            <span>Privacy Masked</span>
                          </span>
                        )}
                      </div>
                      <p className="match-card__sub">
                        Cross-modal confidence score: {match.total}%
                      </p>
                    </div>
                  </div>

                  <div className="match-card__actions">
                    {match.status === "verified" ? (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() =>
                          navigateToTrackerForItem(foundSummary.id)
                        }
                      >
                        <CalendarClockIcon size={15} />
                        <span>Schedule Handover</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => selectMatchForVerification(match.id)}
                      >
                        <ShieldCheckIcon size={15} />
                        <span>
                          {match.status === "verifying"
                            ? "Continue Verification"
                            : match.status === "flagged"
                              ? "View Flagged Case"
                              : "Verify Ownership"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div
                  className={`match-summaries ${showLost && showFound ? "match-summaries--2col" : ""}`}
                >
                  {showLost && (
                    <div className="masked-box">
                      <div className="masked-box__header">
                        <span className="badge badge--red">Lost Report</span>
                        <span className="masked-box__loc">
                          {lostSummary.location}
                        </span>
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
                        <div>
                          <dt>Reported</dt>
                          <dd>
                            {new Date(lostSummary.occurredAt).toLocaleString(
                              [],
                              {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              },
                            )}
                          </dd>
                        </div>
                      </dl>
                      {match.status !== "verified" && (
                        <p className="masked-box__shield">
                          <LockIcon size={12} />
                          <span>
                            Full description hidden until ownership is verified.
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                  {showFound && (
                    <div className="masked-box">
                      <div className="masked-box__header">
                        <span className="badge badge--green">Found Report</span>
                        <span className="masked-box__loc">
                          {foundSummary.location}
                        </span>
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
                        <div>
                          <dt>Reported</dt>
                          <dd>
                            {new Date(foundSummary.occurredAt).toLocaleString(
                              [],
                              {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              },
                            )}
                          </dd>
                        </div>
                      </dl>
                      {match.status === "verified" &&
                      foundSummary.revealedDescription ? (
                        <div className="revealed-desc">
                          <strong>
                            {foundSummary.revealedTitle ?? "Finder record"}:
                          </strong>{" "}
                          <span>{foundSummary.revealedDescription}</span>
                        </div>
                      ) : (
                        <p className="masked-box__shield">
                          <LockIcon size={12} />
                          <span>
                            Finder description masked until verification passes.
                          </span>
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="component-grid">
                  <div className="component-badge">
                    <div className="component-badge__top">
                      <span>Visual/Attributes</span>
                      <strong>{Math.round(match.scores.visual * 100)}%</strong>
                    </div>
                    <p>{match.componentReasons.visual}</p>
                  </div>
                  <div className="component-badge">
                    <div className="component-badge__top">
                      <span>Description</span>
                      <strong>
                        {Math.round(match.scores.description * 100)}%
                      </strong>
                    </div>
                    <p>{match.componentReasons.description}</p>
                  </div>
                  <div className="component-badge">
                    <div className="component-badge__top">
                      <span>Location</span>
                      <strong>
                        {Math.round(match.scores.location * 100)}%
                      </strong>
                    </div>
                    <p>{match.componentReasons.location}</p>
                  </div>
                  <div className="component-badge">
                    <div className="component-badge__top">
                      <span>Time</span>
                      <strong>{Math.round(match.scores.time * 100)}%</strong>
                    </div>
                    <p>{match.componentReasons.time}</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
