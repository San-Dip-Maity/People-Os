"use client";

import * as React from "react";
import {
  ShieldCheck,
  Download,
  Loader2,
} from "lucide-react";
import { toast } from "@/components/ui/toast";

interface AuditLogItem {
  id: string;
  actor: string;
  action: string;
  resource: string;
  details: string;
  ip: string;
  time: string;
  badge: string;
}

export default function AuditPage() {
  const [filterAction, setFilterAction] = React.useState("ALL");
  const [loading, setLoading] = React.useState(true);
  const [logs, setLogs] = React.useState<AuditLogItem[]>([
    {
      id: "AUD-8901",
      actor: "Alex Morgan (HR Admin)",
      action: "APPROVE",
      resource: "LeaveRequest (LR-901)",
      details: "Approved 5-day annual leave for Sarah Connor",
      ip: "192.168.1.42",
      time: "2026-11-06 15:42:10 UTC",
      badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    },
    {
      id: "AUD-8902",
      actor: "Copilot AI (Tool Sandbox)",
      action: "AI_QUERY",
      resource: "AICopilot",
      details: "Retrieved Global Leave Policy Sec 4.2 with citation",
      ip: "Internal RPC",
      time: "2026-11-06 15:30:00 UTC",
      badge: "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300",
    },
    {
      id: "AUD-8903",
      actor: "Aisha Al-Mansoor (Finance)",
      action: "LOCK_PAYROLL",
      resource: "PayrollRun (PR-NOV26)",
      details: "November 2026 payroll locked and finalized",
      ip: "10.0.4.19",
      time: "2026-11-06 14:15:22 UTC",
      badge: "bg-[#B9E4E8] text-[#071B2B]",
    },
    {
      id: "AUD-8904",
      actor: "Alex Morgan (HR Admin)",
      action: "LOGIN",
      resource: "Session",
      details: "Authenticated via password + session token",
      ip: "192.168.1.42",
      time: "2026-11-06 09:00:15 UTC",
      badge: "bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300",
    },
  ]);

  React.useEffect(() => {
    async function loadAuditLogs() {
      try {
        const res = await fetch(`/api/audit${filterAction !== "ALL" ? `?action=${filterAction}` : ""}`);
        if (res.ok) {
          const data = await res.json();
          if (data.logs && data.logs.length > 0) {
            setLogs(data.logs);
          }
        }
      } catch (err) {
        console.error("Failed to load audit logs:", err);
      } finally {
        setLoading(false);
      }
    }
    loadAuditLogs();
  }, [filterAction]);

  const filtered = logs.filter(
    (l) => filterAction === "ALL" || l.action === filterAction
  );

  return (
    <>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#071B2B] dark:text-[#f0f7f9] flex items-center gap-2">
              Audit Ledger & Compliance Governance
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              Cryptographically timestamped audit trail of sensitive actions, permissions, and AI queries.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const params = new URLSearchParams();
                if (filterAction !== "ALL") params.set("action", filterAction);
                try {
                  const res = await fetch(`/api/audit/export?${params.toString()}`);
                  if (!res.ok) {
                    const data = await res.json().catch(() => ({}));
                    toast.error("Export Failed", data.error || "Unable to export audit trail.");
                    return;
                  }
                  const blob = await res.blob();
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = `peopleos-audit-${new Date().toISOString().slice(0, 10)}.csv`;
                  link.click();
                  URL.revokeObjectURL(url);
                  toast.success("Audit Trail Exported", "CSV downloaded successfully.");
                } catch {
                  toast.error("Network Error", "Could not download audit trail.");
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#EEEEEE] dark:border-[#163854] hover:bg-zinc-100 dark:hover:bg-zinc-900 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167D8D]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Audit Trail</span>
            </button>
          </div>
        </div>

        {/* Security Invariant */}
        <div className="p-4 rounded-xl border border-[#B9E4E8] dark:border-[#163854] bg-[#eaf7f9] dark:bg-[#0a2134] text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 text-[#167D8D] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-semibold text-[#071B2B] dark:text-[#B9E4E8]">
              Immutable Append-Only Audit Trail
            </h4>
            <p className="text-zinc-600 dark:text-zinc-400">
              Audit records cannot be modified or deleted by application users or administrators. Every privileged action, payroll lock, permission change, and AI-assisted data access is permanently preserved.
            </p>
          </div>
        </div>

        {/* Audit Table */}
        <div className="rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#EEEEEE] dark:border-[#163854] flex items-center justify-between">
            <h3 className="font-bold text-sm text-[#071B2B] dark:text-[#f0f7f9]">
              Audit Event Stream ({filtered.length} entries)
            </h3>

            <select
              aria-label="Filter audit logs by action type"
              value={filterAction}
              onChange={(e) => setFilterAction(e.target.value)}
              className="px-2.5 py-1 text-xs rounded-lg border border-[#EEEEEE] dark:border-[#163854] bg-[#fafafa] dark:bg-[#0a2134] text-zinc-700 dark:text-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167D8D]"
            >
              <option value="ALL">All Event Types</option>
              <option value="APPROVE">Approvals</option>
              <option value="REJECT">Rejections</option>
              <option value="UPDATE">Updates</option>
              <option value="CREATE">Onboarding / Create</option>
              <option value="LOGIN">Authentication</option>
              <option value="AI_COPILOT_QUERY">AI Inquiries</option>
              <option value="CLOCK_IN">Attendance Punches</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#fafafa] dark:bg-[#0a2134] border-b border-[#EEEEEE] dark:border-[#163854] text-zinc-500 uppercase font-semibold">
                <tr>
                  <th className="px-5 py-3">Audit ID & Timestamp</th>
                  <th className="px-5 py-3">Actor</th>
                  <th className="px-5 py-3">Action</th>
                  <th className="px-5 py-3">Resource Target</th>
                  <th className="px-5 py-3">Action Details</th>
                  <th className="px-5 py-3 text-right">IP / Origin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEEEEE] dark:divide-[#163854]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-zinc-500">
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#167D8D]" />
                        <span>Loading audit ledger...</span>
                      </div>
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-zinc-500">
                      No audit events found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((log) => (
                    <tr key={log.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                      <td className="px-5 py-3.5">
                        <div className="font-mono text-zinc-400">{log.id.slice(0, 12)}...</div>
                        <div className="text-[11px] text-zinc-500 font-mono">
                          {log.time}
                        </div>
                      </td>

                      <td className="px-5 py-3.5 font-medium text-zinc-800 dark:text-zinc-200">
                        {log.actor}
                      </td>

                      <td className="px-5 py-3.5">
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${log.badge}`}
                        >
                          {log.action}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 font-mono text-zinc-700 dark:text-zinc-300">
                        {log.resource}
                      </td>

                      <td className="px-5 py-3.5 text-zinc-600 dark:text-zinc-400 max-w-xs truncate">
                        {log.details}
                      </td>

                      <td className="px-5 py-3.5 text-right font-mono text-zinc-400 text-[11px]">
                        {log.ip}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
