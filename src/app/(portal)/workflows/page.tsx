"use client";

import * as React from "react";
import {
  GitBranch,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { toast } from "@/components/ui/toast";

interface WorkflowRecord {
  id: string;
  code: string;
  title: string;
  type: string;
  employee: string;
  details: string;
  entity: string;
  level: string;
  status: string;
  approvedBy?: string | null;
  createdAt: string;
}

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = React.useState<WorkflowRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const loadWorkflows = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/workflows?limit=50");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Unable to load workflows.");
        return;
      }
      setWorkflows(Array.isArray(data.workflows) ? data.workflows : []);
    } catch {
      setError("Network error while loading workflows.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    fetch("/api/workflows?limit=50")
      .then(async (res) => ({ ok: res.ok, data: await res.json().catch(() => ({})) }))
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok) {
          setError(data.error || "Unable to load workflows.");
          return;
        }
        setWorkflows(Array.isArray(data.workflows) ? data.workflows : []);
      })
      .catch(() => {
        if (active) setError("Network error while loading workflows.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDecision = async (id: string, decision: "APPROVED" | "REJECTED") => {
    if (busyId) return;
    setBusyId(id);
    try {
      const res = await fetch("/api/workflows", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Action Failed", data.error || "Unable to update workflow item.");
        return;
      }
      setWorkflows((prev) =>
        prev.map((w) =>
          w.id === id
            ? { ...w, status: decision, approvedBy: data.workflow?.approvedBy || w.approvedBy }
            : w
        )
      );
      toast.success("Workflow Updated", data.message || `Item marked as ${decision}.`);
    } catch {
      toast.error("Network Error", "Could not reach workflow API.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#071B2B] dark:text-[#f0f7f9]">
            Unified Workflow &amp; Approval Engine
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
            Transaction-safe approval queue synced with Leave, Attendance, Timesheets, and Self-Service requests.
          </p>
        </div>
      </div>

      <div className="p-4 rounded-xl border border-[#B9E4E8] dark:border-[#163854] bg-[#eaf7f9] dark:bg-[#0a2134] text-xs text-zinc-700 dark:text-zinc-200 flex items-start gap-3">
        <ShieldCheck className="w-4 h-4 text-[#167D8D] dark:text-[#B9E4E8] shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          All approval transitions execute inside database transactions with status guards and synchronized updates to source records.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={loadWorkflows}
            className="font-semibold underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      <div className="rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs overflow-hidden">
        <div className="p-4 border-b border-[#EEEEEE] dark:border-[#163854] flex items-center justify-between">
          <h2 className="font-bold text-sm text-[#071B2B] dark:text-[#f0f7f9]">
            Workflow Queue ({workflows.length})
          </h2>
          <button
            type="button"
            onClick={loadWorkflows}
            className="text-xs font-semibold text-[#167D8D] dark:text-[#B9E4E8] hover:underline"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            Loading workflows...
          </div>
        ) : workflows.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-600 dark:text-zinc-300">
            No workflow approval items found for your organization.
          </div>
        ) : (
          <div className="divide-y divide-[#EEEEEE] dark:divide-[#163854] text-xs">
            {workflows.map((wf) => (
              <div
                key={wf.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-50 dark:hover:bg-[#12334f]/40 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-[#eaf7f9] dark:bg-[#12334f] text-[#167D8D] dark:text-[#B9E4E8] shrink-0">
                    <GitBranch className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-sm text-[#071B2B] dark:text-[#f0f7f9] flex flex-wrap items-center gap-2">
                      {wf.title}
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-mono bg-zinc-100 dark:bg-[#071B2B] text-zinc-700 dark:text-zinc-300">
                        {wf.code}
                      </span>
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-300">{wf.details}</p>
                    <p className="text-[11px] text-zinc-500 dark:text-[#8ca3b5]">
                      {wf.type} &middot; {wf.employee} &middot; {wf.level}
                      {wf.approvedBy ? ` · Decided by ${wf.approvedBy}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                  {wf.status === "PENDING" ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === wf.id}
                        onClick={() => handleDecision(wf.id, "APPROVED")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === wf.id}
                        onClick={() => handleDecision(wf.id, "REJECTED")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Reject
                      </button>
                    </>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] px-2.5 py-1 rounded-full font-semibold ${
                        wf.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                      }`}
                    >
                      {wf.status === "APPROVED" ? (
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <Clock className="w-3 h-3" aria-hidden="true" />
                      )}
                      {wf.status}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
