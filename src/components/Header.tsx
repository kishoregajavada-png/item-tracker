import { useEffect, useState, type ReactNode } from "react";
import type { AppTab } from "../domain/types";
import { useDetective } from "../store/context";
import { getSession, signOut } from "../auth/authService";
import type { AuthSession } from "../auth/types";
import { AuthModal } from "./AuthModal";
import {
  BellIcon,
  ClipboardPlusIcon,
  DatabaseIcon,
  DetectiveLogoIcon,
  RotateCcwIcon,
  RouteTrackerIcon,
  ShieldCheckIcon,
  SparkSearchIcon,
} from "./Icons";

interface TabDef {
  id: AppTab;
  label: string;
  icon: ReactNode;
}

const TABS: readonly TabDef[] = [
  { id: "report", label: "Report Item", icon: <ClipboardPlusIcon size={16} /> },
  {
    id: "matches",
    label: "Detective Matches",
    icon: <SparkSearchIcon size={16} />,
  },
  {
    id: "verification",
    label: "Verification Q&A",
    icon: <ShieldCheckIcon size={16} />,
  },
  {
    id: "tracker",
    label: "Recovery Tracker",
    icon: <RouteTrackerIcon size={16} />,
  },
];

export function Header() {
  const {
    state,
    setActiveTab,
    loadSampleData,
    resetAllData,
    markAllNotificationsRead,
  } = useDetective();
  const [notifOpen, setNotifOpen] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(() => getSession());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");

  useEffect(() => {
    setSession(getSession());
  }, []);

  const unreadCount = state.notifications.filter((n) => !n.read).length;

  const getBadgeCount = (tabId: AppTab): number | null => {
    if (tabId === "matches" && state.matches.length > 0) {
      return state.matches.length;
    }
    if (tabId === "tracker" && state.items.length > 0) {
      return state.items.length;
    }
    return null;
  };

  const toggleNotifications = () => {
    const nextOpen = !notifOpen;
    setNotifOpen(nextOpen);
    if (nextOpen && unreadCount > 0) {
      markAllNotificationsRead();
    }
  };

  const openAuth = (mode: "login" | "signup") => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const handleSignOut = () => {
    signOut();
    setSession(null);
  };

  return (
    <header className="app-header">
      <div className="app-header__inner">
        <div className="app-header__top-row">
          <div className="brand">
            <DetectiveLogoIcon size={34} />
            <div>
              <h1 className="brand__title">The Lost &amp; Found Detective</h1>
              <p className="brand__subtitle">
                Multi-Agent Campus Recovery &amp; Privacy Triage
              </p>
            </div>
          </div>

          <div className="header-actions">
            {session ? (
              <>
                <span
                  style={{
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    padding: "0.25rem 0.6rem",
                    borderRadius: "999px",
                    background: "rgba(255,255,255,0.14)",
                  }}
                >
                  {session.name}
                </span>
                <button
                  type="button"
                  className="btn btn--ghost-light btn--sm"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                >
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn--ghost-light btn--sm"
                  onClick={() => openAuth("login")}
                  aria-label="Log In"
                >
                  <span>Log In</span>
                </button>
                <button
                  type="button"
                  className="btn btn--accent btn--sm"
                  onClick={() => openAuth("signup")}
                  aria-label="Sign Up"
                >
                  <span>Sign Up</span>
                </button>
              </>
            )}

            <button
              type="button"
              className="btn btn--accent btn--sm"
              onClick={loadSampleData}
              disabled={state.sampleDataLoaded}
              aria-label="Load Sample Campus Data"
            >
              <DatabaseIcon size={15} />
              <span>
                {state.sampleDataLoaded
                  ? "Sample Data Loaded"
                  : "Load Sample Campus Data"}
              </span>
            </button>

            <button
              type="button"
              className="btn btn--ghost-light btn--sm"
              onClick={resetAllData}
              aria-label="Reset all campus data"
            >
              <RotateCcwIcon size={15} />
              <span>Reset</span>
            </button>

            <div className="notif-wrapper">
              <button
                type="button"
                className="btn btn--ghost-light btn--icon"
                onClick={toggleNotifications}
                aria-label={`Notifications (${unreadCount} unread)`}
                aria-expanded={notifOpen}
              >
                <BellIcon size={18} />
                {unreadCount > 0 && (
                  <span className="notif-badge" aria-hidden="true">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  className="notif-popover"
                  role="dialog"
                  aria-label="Notifications list"
                >
                  <div className="notif-popover__header">
                    <span>Notifications</span>
                    <button
                      type="button"
                      className="btn-link"
                      onClick={() => setNotifOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                  {state.notifications.length === 0 ? (
                    <p className="notif-popover__empty">
                      No notifications yet. Activity from Detective agents will
                      appear here.
                    </p>
                  ) : (
                    <ul className="notif-list">
                      {state.notifications.slice(0, 8).map((n) => (
                        <li key={n.id} className="notif-list__item">
                          <div className="notif-list__title">{n.title}</div>
                          <div className="notif-list__msg">{n.message}</div>
                          <div className="notif-list__time">
                            {new Date(n.timestamp).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <nav className="app-nav" aria-label="Primary sections">
          <div className="tab-list" role="tablist">
            {TABS.map((tab) => {
              const isSelected = state.activeTab === tab.id;
              const count = getBadgeCount(tab.id);
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`panel-${tab.id}`}
                  className={`tab-btn ${isSelected ? "tab-btn--active" : ""}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {count !== null && (
                    <span className="tab-count">{count}</span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(nextSession) => setSession(nextSession)}
      />
    </header>
  );
}
