import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  return (
    <div className="fixed bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-[100] flex flex-col gap-2 pointer-events-none">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
};

const ToastItem: React.FC<{ toast: ToastMessage; onDismiss: (id: string) => void }> = ({
  toast,
  onDismiss,
}) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, 4000);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const bgColors = {
    success: 'bg-zinc-900/95 border-emerald-500/40 text-emerald-200 backdrop-blur-xl shadow-2xl shadow-emerald-950/60',
    error: 'bg-zinc-900/95 border-rose-500/40 text-rose-200 backdrop-blur-xl shadow-2xl shadow-rose-950/60',
    info: 'bg-zinc-900/95 border-blue-500/40 text-blue-200 backdrop-blur-xl shadow-2xl shadow-blue-950/60',
  };

  const icons = {
    success: <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />,
    error: <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />,
    info: <Info className="w-5 h-5 text-blue-400 shrink-0" />,
  };

  return (
    <div
      className={`pointer-events-auto flex items-center justify-between p-3.5 rounded-xl border transition-all animate-slide-up ${
        bgColors[toast.type]
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {icons[toast.type]}
        <p className="text-xs sm:text-sm font-medium leading-snug break-words min-w-0">{toast.text}</p>
      </div>
      <button
        onClick={() => onDismiss(toast.id)}
        className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0 ml-2 cursor-pointer"
        title="Dismiss notification"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
