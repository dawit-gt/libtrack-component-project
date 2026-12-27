'use client';

import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useAuth();

  return (
    <div
      role="region"
      aria-label="Notifications"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-lg border p-4 shadow-lg bg-white ${
              isSuccess
                ? 'border-emerald-200'
                : isError
                  ? 'border-rose-200'
                  : 'border-slate-200'
            }`}
          >
            {isSuccess && (
              <CheckCircle2
                className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
            {isError && (
              <AlertCircle
                className="h-5 w-5 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
            {!isSuccess && !isError && (
              <Info
                className="h-5 w-5 text-blue-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900">
                {toast.title}
              </p>
              {toast.description && (
                <p className="text-xs text-slate-600 mt-0.5 break-words">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 p-1 rounded"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
