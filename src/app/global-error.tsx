"use client";

import * as React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error("PeopleOS Global Error:", error.message, error.digest || "");
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-[#071B2B] flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full p-8 rounded-2xl border border-red-200 bg-white shadow-lg text-center space-y-5">
          <div className="w-14 h-14 rounded-full bg-red-100 text-red-700 mx-auto flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold">Application Error</h1>
            <p className="text-sm text-zinc-600">
              A critical error occurred while loading PeopleOS. Please try again.
            </p>
            {error.digest && (
              <p className="p-2 rounded bg-zinc-50 text-xs font-mono text-zinc-600 border border-zinc-200">
                Reference: {error.digest}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#071B2B] text-white text-sm font-medium hover:bg-[#0c263d]"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Reload Application
          </button>
        </div>
      </body>
    </html>
  );
}
