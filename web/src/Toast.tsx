import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

type Toast = { owner: symbol; message: string };
const ToastContext = createContext<
  ((owner: symbol, message: string) => void) | null
>(null);
export const TOAST_DURATION_MS = 4500;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const notify = useCallback((owner: symbol, message: string) => {
    setToast((previous) =>
      message
        ? { owner, message }
        : previous?.owner === owner
          ? null
          : previous,
    );
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(
      () => setToast((current) => (current === toast ? null : current)),
      TOAST_DURATION_MS,
    );
    return () => window.clearTimeout(timer);
  }, [toast]);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      {createPortal(
        <div
          className="toast-viewport"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {toast && (
            <div className="app-toast">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="m8 12 3 3 5-6" />
              </svg>
              <span>{toast.message}</span>
              <button
                type="button"
                className="toast-dismiss"
                aria-label="Fermer la notification"
                onClick={() => setToast(null)}
              >
                ×
              </button>
            </div>
          )}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const notify = useContext(ToastContext);
  const owner = useRef(Symbol());
  return useCallback(
    (message: string) => notify?.(owner.current, message),
    [notify],
  );
}
