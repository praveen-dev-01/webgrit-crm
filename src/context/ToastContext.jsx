import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from "lucide-react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message, type = "info", duration = 3500) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
    return id;
  }, []);

  const toast = useMemo(
    () => ({
      success: (msg) => showToast(msg, "success"),
      error: (msg) => showToast(msg, "error", 5000),
      info: (msg) => showToast(msg, "info"),
      warning: (msg) => showToast(msg, "warning", 4500),
    }),
    [showToast]
  );

  // Wait: useCallback expects a function, so let's build stable helpers instead
  const confirm = useCallback(({ title, message, confirmText = "Confirm", danger = false }) => {
    return new Promise((resolve) => {
      setConfirmState({
        title: title || "Please Confirm",
        message,
        confirmText,
        danger,
        resolve,
      });
    });
  }, []);

  const handleConfirmClose = (result) => {
    if (confirmState?.resolve) {
      confirmState.resolve(result);
    }
    setConfirmState(null);
  };

  return (
    <ToastContext.Provider
      value={{
        showToast,
        success: (msg) => showToast(msg, "success"),
        error: (msg) => showToast(msg, "error", 5000),
        info: (msg) => showToast(msg, "info"),
        warning: (msg) => showToast(msg, "warning", 4500),
        confirm,
        toast,
      }}
    >
      {children}

      {/* Toast Stack */}
      <div className="fixed bottom-20 md:bottom-6 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => {
          const styles = {
            success: "bg-emerald-600 text-white border-emerald-500",
            error: "bg-red-600 text-white border-red-500",
            warning: "bg-amber-500 text-white border-amber-400",
            info: "bg-slate-900 dark:bg-slate-800 text-white border-slate-700",
          };
          const Icons = {
            success: CheckCircle2,
            error: AlertCircle,
            warning: AlertTriangle,
            info: Info,
          };
          const Icon = Icons[t.type] || Info;
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl border shadow-xl text-sm font-medium animate-in slide-in-from-right-4 fade-in duration-200 ${styles[t.type] || styles.info}`}
            >
              <Icon size={18} className="shrink-0 mt-0.5" />
              <span className="flex-1 leading-snug">{t.message}</span>
              <button
                onClick={() => dismissToast(t.id)}
                className="opacity-75 hover:opacity-100 p-0.5 rounded"
                aria-label="Dismiss notification"
              >
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Global Confirmation Modal */}
      {confirmState && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm"
          onClick={() => handleConfirmClose(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-2xl max-w-md w-full p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold font-syne text-gray-900 dark:text-white mb-2">
              {confirmState.title}
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed mb-6">
              {confirmState.message}
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => handleConfirmClose(false)}
                className="px-4 py-2 rounded-lg text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleConfirmClose(true)}
                className={`px-4 py-2 rounded-lg text-sm font-bold text-white transition-colors ${
                  confirmState.danger
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-[#026cfe] hover:bg-[#0256cc]"
                }`}
              >
                {confirmState.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
