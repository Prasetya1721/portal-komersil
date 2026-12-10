"use client";

import React from "react";
import { CheckCircle2, Info, OctagonAlert, X } from "lucide-react";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: "info" | "success" | "warning" | "danger";
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed top-4 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:w-96 pointer-events-none no-print"
    >
      {toasts.map((t) => {
        const tone = t.tone ?? "info";
        const Icon =
          tone === "success"
            ? CheckCircle2
            : tone === "danger" || tone === "warning"
            ? OctagonAlert
            : Info;
        const iconColor =
          tone === "success"
            ? "text-[var(--success)]"
            : tone === "danger"
            ? "text-[var(--danger)]"
            : tone === "warning"
            ? "text-[var(--warning)]"
            : "text-[var(--info)]";

        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 rounded-[var(--radius-md)] border border-gray-200 bg-white p-3.5 shadow-[var(--shadow-md)]"
          >
            <Icon size={18} className={`mt-0.5 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-900">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-xs text-gray-600">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Tutup pemberitahuan"
              className="text-gray-400 hover:text-gray-700 cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
