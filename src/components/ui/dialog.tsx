"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface AccessibleDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Accessible modal dialog primitive (WCAG 2.2 AA):
 * - role="dialog", aria-modal="true", aria-labelledby / aria-describedby
 * - Escape key closes dialog
 * - Restores focus to previously focused element on close
 * - Labeled close button
 */
export function AccessibleDialog({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: AccessibleDialogProps) {
  const titleId = React.useId();
  const descId = React.useId();
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    containerRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          "relative w-full max-w-lg rounded-2xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854] shadow-2xl p-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#167D8D]",
          className
        )}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="space-y-1">
            <h2
              id={titleId}
              className="text-lg font-semibold text-[#071B2B] dark:text-[#f0f7f9]"
            >
              {title}
            </h2>
            {description && (
              <p id={descId} className="text-sm text-zinc-600 dark:text-zinc-300">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#12334f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167D8D]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
