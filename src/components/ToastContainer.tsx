import { useEffect } from "react";
import { useDetective } from "../store/context";
import {
  AlertTriangleIcon,
  CheckIcon,
  CloseIcon,
} from "./Icons";

export function ToastContainer() {
  const { state, dismissToast } = useDetective();

  useEffect(() => {
    if (state.toasts.length === 0) return;
    const latest = state.toasts[state.toasts.length - 1];
    const timer = window.setTimeout(() => {
      dismissToast(latest.id);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [state.toasts, dismissToast]);

  if (state.toasts.length === 0) return null;

  return (
    <div
      className="toast-container"
      aria-live="polite"
      aria-label="Notifications"
    >
      {state.toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast toast--${toast.kind}`}
          role="status"
        >
          <div className="toast__icon" aria-hidden="true">
            {toast.kind === "success" ? (
              <CheckIcon size={16} />
            ) : (
              <AlertTriangleIcon size={16} />
            )}
          </div>
          <div className="toast__body">
            <div className="toast__title">{toast.title}</div>
            <div className="toast__message">{toast.message}</div>
          </div>
          <button
            type="button"
            className="toast__close"
            aria-label={`Dismiss ${toast.title}`}
            onClick={() => dismissToast(toast.id)}
          >
            <CloseIcon size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
