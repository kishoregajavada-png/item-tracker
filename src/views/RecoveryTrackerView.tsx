import { useMemo, useState } from "react";
import { generateHandoverSlots } from "../agents/recovery";
import {
  AlertTriangleIcon,
  CalendarClockIcon,
  CheckIcon,
  LockIcon,
  RouteTrackerIcon,
  ShieldCheckIcon,
} from "../components/Icons";
import { PICKUP_DESKS, PIPELINE_STAGES } from "../domain/constants";
import { getPublicItemSummary } from "../domain/privacy";
import type { Item, Match, PickupDesk } from "../domain/types";
import { useDetective } from "../store/context";

interface HandoverSchedulerProps {
  item: Item;
  verifiedMatch: Match;
}

function HandoverScheduler({ item, verifiedMatch }: HandoverSchedulerProps) {
  const { state, scheduleItemHandover } = useDetective();
  const [slots] = useState(() => generateHandoverSlots());

  const [desk, setDesk] = useState<PickupDesk>(PICKUP_DESKS[0]);

  const firstAvailableSlot = useMemo(() => {
    return slots.find(
      (s) =>
        !s.isPast &&
        !state.bookings.some(
          (b) => b.desk === desk && b.slotIso === s.slotIso,
        ),
    );
  }, [slots, state.bookings, desk]);

  const [selectedSlotIso, setSelectedSlotIso] = useState<string>(
    () => firstAvailableSlot?.slotIso ?? "",
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveSlotIso =
    slots.some(
      (s) =>
        s.slotIso === selectedSlotIso &&
        !s.isPast &&
        !state.bookings.some(
          (b) => b.desk === desk && b.slotIso === s.slotIso,
        ),
    )
      ? selectedSlotIso
      : (firstAvailableSlot?.slotIso ?? "");

  const handleSchedule = () => {
    const slot = slots.find((s) => s.slotIso === effectiveSlotIso);
    if (!slot) {
      setErrorMsg("Please choose an available future pickup slot.");
      return;
    }

    const outcome = scheduleItemHandover({
      itemId: item.id,
      matchId: verifiedMatch.id,
      desk,
      slotIso: slot.slotIso,
      slotLabel: slot.slotLabel,
    });

    if (!outcome.ok && outcome.error) {
      setErrorMsg(outcome.error);
    } else {
      setErrorMsg(null);
    }
  };

  return (
    <div className="scheduler-box" aria-label="Schedule handover pickup">
      <div className="scheduler-box__title">
        <CalendarClockIcon size={16} />
        <span>Schedule Campus Handover</span>
      </div>
      <div className="scheduler-box__controls">
        <div className="field">
          <label className="field__label" htmlFor={`desk-${item.id}`}>
            Pickup Desk
          </label>
          <select
            id={`desk-${item.id}`}
            className="input"
            value={desk}
            onChange={(e) => setDesk(e.target.value as PickupDesk)}
          >
            {PICKUP_DESKS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="field__label" htmlFor={`slot-${item.id}`}>
            Time Slot (Next 3 Days)
          </label>
          <select
            id={`slot-${item.id}`}
            className="input"
            value={effectiveSlotIso}
            onChange={(e) => setSelectedSlotIso(e.target.value)}
          >
            {slots.map((slot) => {
              const booked = state.bookings.some(
                (b) => b.desk === desk && b.slotIso === slot.slotIso,
              );
              const disabled = slot.isPast || booked;
              return (
                <option
                  key={slot.slotIso}
                  value={slot.slotIso}
                  disabled={disabled}
                >
                  {slot.slotLabel}
                  {slot.isPast ? " (Past)" : booked ? " (Booked)" : ""}
                </option>
              );
            })}
          </select>
        </div>

        <button
          type="button"
          className="btn btn--primary btn--sm scheduler-box__btn"
          onClick={handleSchedule}
          disabled={!effectiveSlotIso}
        >
          Confirm Handover
        </button>
      </div>
      {errorMsg && (
        <p className="field__error" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
}

export function RecoveryTrackerView() {
  const {
    state,
    selectMatchForVerification,
    markItemRecovered,
    clearAuditLog,
    setActiveTab,
    loadSampleData,
  } = useDetective();

  const [itemFilter, setItemFilter] = useState<string>("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const verifiedItemIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of state.matches) {
      if (m.status === "verified") {
        ids.add(m.lostId);
        ids.add(m.foundId);
      }
    }
    return ids;
  }, [state.matches]);

  const itemLabelsById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of state.items) {
      const summary = getPublicItemSummary(item, verifiedItemIds.has(item.id));
      map.set(item.id, `${summary.title} (${summary.location})`);
    }
    return map;
  }, [state.items, verifiedItemIds]);

  const filteredAuditLog = useMemo(() => {
    const reversed = [...state.auditLog].reverse();
    if (itemFilter === "all") return reversed;
    return reversed.filter((entry) => entry.itemId === itemFilter);
  }, [state.auditLog, itemFilter]);

  if (state.items.length === 0) {
    return (
      <section className="card empty-state" aria-labelledby="tracker-empty-title">
        <RouteTrackerIcon size={32} />
        <h2 id="tracker-empty-title">No Active Recovery Pipelines</h2>
        <p>
          Report a lost or found item (or load the sample campus dataset) to
          track recovery stages, schedule desk handovers, and inspect the audit
          trail.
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
      </section>
    );
  }

  return (
    <div className="view-grid view-grid--tracker">
      <section className="stack" aria-labelledby="tracker-items-heading">
        <div className="card card--compact">
          <h2 id="tracker-items-heading" className="card__title">
            Item Recovery Pipeline
          </h2>
          <p className="card__subtitle">
            Strict stage transitions managed by the Recovery Coordinator Agent.
          </p>
        </div>

        {state.items.map((item) => {
          const isVerified = verifiedItemIds.has(item.id);
          const summary = getPublicItemSummary(item, isVerified);
          const isSelected = state.selectedTrackerItemId === item.id;
          const isFlagged = item.status === "Flagged for Review";

          const currentStageIdx = isFlagged
            ? PIPELINE_STAGES.indexOf("Verifying")
            : PIPELINE_STAGES.indexOf(item.status);

          const topMatch = state.matches.find(
            (m) =>
              (m.lostId === item.id || m.foundId === item.id) &&
              m.status !== "dismissed",
          );
          const verifiedMatch = state.matches.find(
            (m) =>
              m.status === "verified" &&
              (m.lostId === item.id || m.foundId === item.id),
          );

          const booking = state.bookings.find(
            (b) =>
              b.itemId === item.id ||
              (verifiedMatch && b.matchId === verifiedMatch.id),
          );

          return (
            <article
              key={item.id}
              className={`card tracker-card ${isSelected ? "tracker-card--selected" : ""}`}
            >
              <div className="tracker-card__header">
                <div className="tracker-card__identity">
                  <img
                    src={summary.imageUrl}
                    alt={summary.title}
                    className="tracker-card__thumb"
                  />
                  <div>
                    <div className="tracker-card__badges">
                      <span
                        className={`badge ${summary.kind === "lost" ? "badge--red" : "badge--green"}`}
                      >
                        {summary.kind === "lost" ? "Lost" : "Found"}
                      </span>
                      <span className="badge badge--gray">
                        {summary.location}
                      </span>
                      {summary.isSensitive && (
                        <span className="badge badge--amber">
                          <LockIcon size={11} />
                          <span>Sensitive</span>
                        </span>
                      )}
                    </div>
                    <h3 className="tracker-card__title">{summary.title}</h3>
                    <p className="tracker-card__desc">
                      {summary.publicDescription}
                    </p>
                  </div>
                </div>

                <span
                  className={`badge ${
                    item.status === "Recovered"
                      ? "badge--green"
                      : isFlagged
                        ? "badge--red"
                        : item.status === "Handover Scheduled"
                          ? "badge--green"
                          : "badge--amber"
                  }`}
                >
                  {item.status}
                </span>
              </div>

              <ol
                className="stepper"
                aria-label={`Recovery stages for ${summary.title}`}
              >
                {PIPELINE_STAGES.map((stage, idx) => {
                  const isCompleted =
                    item.status === "Recovered"
                      ? true
                      : idx < currentStageIdx;
                  const isCurrent = !isFlagged && idx === currentStageIdx;
                  return (
                    <li
                      key={stage}
                      className={`stepper__step ${isCompleted ? "stepper__step--done" : ""} ${isCurrent ? "stepper__step--current" : ""}`}
                    >
                      <span className="stepper__dot" aria-hidden="true">
                        {isCompleted ? <CheckIcon size={12} /> : idx + 1}
                      </span>
                      <span className="stepper__label">{stage}</span>
                    </li>
                  );
                })}
              </ol>

              {isFlagged && (
                <div className="banner banner--red" role="status">
                  <AlertTriangleIcon size={16} />
                  <div className="banner__content">
                    <strong>Flagged for Review</strong>
                    <p>
                      Escalated to Campus Security desk for manual ownership
                      inspection.
                    </p>
                  </div>
                </div>
              )}

              <div className="tracker-card__footer">
                {item.status === "Reported" && (
                  <span className="muted-text">
                    Awaiting a cross-modal match (score ≥ 40%).
                  </span>
                )}

                {item.status === "Matched" && topMatch && (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => selectMatchForVerification(topMatch.id)}
                  >
                    <ShieldCheckIcon size={15} />
                    <span>Start verification</span>
                  </button>
                )}

                {item.status === "Verifying" && !verifiedMatch && (
                  <div className="tracker-card__inline-actions">
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled
                    >
                      Awaiting verification verdict…
                    </button>
                    {topMatch && (
                      <button
                        type="button"
                        className="btn-link"
                        onClick={() => selectMatchForVerification(topMatch.id)}
                      >
                        Resume Q&amp;A
                      </button>
                    )}
                  </div>
                )}

                {item.status === "Verifying" && verifiedMatch && (
                  <HandoverScheduler item={item} verifiedMatch={verifiedMatch} />
                )}

                {item.status === "Handover Scheduled" && (
                  <div className="handover-confirmed">
                    {booking && (
                      <div className="handover-confirmed__meta">
                        <CalendarClockIcon size={16} />
                        <span>
                          <strong>{booking.desk}</strong> • {booking.slotLabel}
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={() => markItemRecovered(item.id)}
                    >
                      <CheckIcon size={15} />
                      <span>Mark as Recovered</span>
                    </button>
                  </div>
                )}

                {item.status === "Recovered" && (
                  <span className="recovered-note">
                    <CheckIcon size={15} />
                    <span>Recovery complete. Case closed.</span>
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </section>

      <aside className="card audit-panel" aria-labelledby="audit-log-heading">
        <div className="audit-panel__header">
          <div>
            <h2 id="audit-log-heading" className="card__title">
              Activity Log
            </h2>
            <p className="card__subtitle">
              Reverse-chronological agent &amp; user audit trail.
            </p>
          </div>
        </div>

        <div className="audit-panel__controls">
          <div className="field">
            <label className="sr-only" htmlFor="audit-item-filter">
              Filter activity log by item
            </label>
            <select
              id="audit-item-filter"
              className="input"
              value={itemFilter}
              onChange={(e) => setItemFilter(e.target.value)}
            >
              <option value="all">All items ({state.auditLog.length})</option>
              {state.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {itemLabelsById.get(item.id) ?? item.category}
                </option>
              ))}
            </select>
          </div>

          {state.auditLog.length > 0 && (
            <div className="clear-log-group">
              {confirmClear ? (
                <>
                  <button
                    type="button"
                    className="btn btn--danger btn--sm"
                    onClick={() => {
                      clearAuditLog();
                      setConfirmClear(false);
                    }}
                  >
                    Confirm clear
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => setConfirmClear(false)}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setConfirmClear(true)}
                >
                  Clear log
                </button>
              )}
            </div>
          )}
        </div>

        {filteredAuditLog.length === 0 ? (
          <div className="empty-state empty-state--compact">
            <p>No activity entries matching this filter.</p>
          </div>
        ) : (
          <ol className="audit-list">
            {filteredAuditLog.map((entry) => {
              const actorDisplay =
                entry.actor === "User" ? "You" : entry.actor;
              const isUser = entry.actor === "User";
              return (
                <li key={entry.id} className="audit-entry">
                  <div className="audit-entry__top">
                    <span
                      className={`badge ${isUser ? "badge--green" : "badge--navy"}`}
                    >
                      {actorDisplay}
                    </span>
                    <time
                      className="audit-entry__time"
                      dateTime={entry.timestamp}
                    >
                      {new Date(entry.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </time>
                  </div>
                  <div className="audit-entry__action">{entry.action}</div>
                  <p className="audit-entry__detail">{entry.detail}</p>
                </li>
              );
            })}
          </ol>
        )}
      </aside>
    </div>
  );
}
