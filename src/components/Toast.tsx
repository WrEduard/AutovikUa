import { CheckCircle2, Info, AlertCircle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function Toast() {
  const toast = useAppStore((s) => s.toast);
  if (!toast) return null;

  const Icon =
    toast.tone === 'error' ? AlertCircle : toast.tone === 'info' ? Info : CheckCircle2;

  const colorClasses =
    toast.tone === 'error'
      ? 'bg-light-error-container text-light-on-error-container border-light-error/30 dark:bg-dark-error-container dark:text-dark-on-error-container'
      : toast.tone === 'info'
        ? 'bg-light-inverse-surface text-light-inverse-on-surface border-light-outline/20 dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:border-dark-outline-variant'
        : 'bg-light-inverse-surface text-light-inverse-on-surface border-emerald-brand/40 dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:border-dark-primary/40';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] px-4 pointer-events-none w-full max-w-sm flex justify-center"
    >
      <div
        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-lg border text-sm font-medium ${colorClasses}`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span>{toast.text}</span>
      </div>
    </div>
  );
}
