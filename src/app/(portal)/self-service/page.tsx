"use client";

import * as React from "react";
import { CheckCircle2, Send } from "lucide-react";
import Link from "next/link";
import { toast } from "@/components/ui/toast";

// Must match the categories accepted by POST /api/self-service.
const REQUEST_CATEGORIES = [
  "Salary Certificate",
  "NOC Letter",
  "Employment Verification",
  "Expense Reimbursement",
  "Air Entitlement Claim",
  "General HR Inquiry",
];

interface Profile {
  name: string;
  code: string | null;
  department: string | null;
  legalEntity: string;
  workLocation: string | null;
  status?: string;
}

interface LeaveEntry {
  id: string;
  type: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  status: string;
}

interface AttendanceEntry {
  id: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  totalDuration: string | null;
}

export default function SelfServicePage() {
  const [hrRequestOpen, setHrRequestOpen] = React.useState(false);
  const [requestText, setRequestText] = React.useState("");
  const [category, setCategory] = React.useState(REQUEST_CATEGORIES[0]);
  const [submitted, setSubmitted] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [profile, setProfile] = React.useState<Profile | null>(null);
  const [leaveHistory, setLeaveHistory] = React.useState<LeaveEntry[]>([]);
  const [attendanceLogs, setAttendanceLogs] = React.useState<AttendanceEntry[]>([]);
  const [loadState, setLoadState] = React.useState<"loading" | "ready" | "failed">("loading");

  React.useEffect(() => {
    async function loadESS() {
      try {
        const res = await fetch("/api/self-service");
        if (!res.ok) {
          setLoadState("failed");
          return;
        }
        const data = await res.json();
        setProfile(data.profile);
        setLeaveHistory(data.leaveHistory);
        setAttendanceLogs(data.attendanceLogs);
        setLoadState("ready");
      } catch (err) {
        console.error("Failed to load ESS data:", err);
        setLoadState("failed");
      }
    }
    loadESS();
  }, []);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestText.trim()) {
      toast.warning("Empty Ticket", "Please describe your inquiry or request before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/self-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          details: requestText.trim(),
          category,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error("Ticket Failed", data.error || "Could not log HR ticket.");
        return;
      }

      setSubmitted(true);
      toast.success(
        "HR Inquiry Logged",
        data.message || "Inquiry logged to database and dispatched to People Operations."
      );
      setTimeout(() => {
        setSubmitted(false);
        setRequestText("");
        setHrRequestOpen(false);
      }, 1500);
    } catch (err) {
      console.error("HR request submit error:", err);
      toast.error("Network Error", "Could not reach database API.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#071B2B] dark:text-[#f0f7f9] flex items-center gap-2">
              Employee Self-Service (ESS)
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              Your profile, recent leave and attendance, and requests to HR.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setHrRequestOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#167D8D] hover:bg-[#126876] text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit HR Request</span>
            </button>
          </div>
        </div>

        {/* Profile Summary Card */}
        <div className="p-6 rounded-2xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs flex flex-col sm:flex-row items-center sm:items-start gap-6">
          {profile ? (
            <>
              <div className="w-20 h-20 rounded-2xl bg-[#167D8D] text-white font-bold text-2xl flex items-center justify-center shrink-0 shadow-md">
                {profile.name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="flex-1 text-center sm:text-left space-y-2">
                <div>
                  <h3 className="font-bold text-lg text-[#071B2B] dark:text-[#f0f7f9]">{profile.name}</h3>
                  <p className="text-xs text-zinc-500">
                    {[profile.department, profile.legalEntity].filter(Boolean).join(" • ")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1 text-xs text-zinc-600 dark:text-zinc-400">
                  {profile.code && (
                    <span className="px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-900">ID: {profile.code}</span>
                  )}
                  {profile.workLocation && (
                    <span className="px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-900">{profile.workLocation}</span>
                  )}
                </div>
              </div>
            </>
          ) : loadState === "failed" ? (
            <p role="alert" className="flex-1 text-sm text-[#071B2B] dark:text-[#f0f7f9]">
              Your profile could not be loaded. Refresh the page to try again.
            </p>
          ) : (
            <div aria-busy="true" aria-label="Loading profile" className="flex-1 flex items-center gap-6">
              <div className="w-20 h-20 rounded-2xl bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
              <div className="h-6 w-48 rounded bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
            </div>
          )}
          <div className="flex flex-col gap-2 w-full sm:w-auto">
            <Link
              href="/leave"
              className="px-4 py-2 rounded-lg bg-[#eaf7f9] dark:bg-[#12334f] text-[#167D8D] dark:text-[#B9E4E8] font-semibold text-xs text-center hover:bg-[#B9E4E8]/40 transition-colors"
            >
              Apply For Leave
            </Link>
          </div>
        </div>

        {loadState === "ready" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <HistoryList
              title="Recent leave"
              href="/leave"
              linkLabel="Leave management"
              empty="You have not requested leave yet."
              rows={leaveHistory.map((l) => ({
                id: l.id,
                main: `${l.type}, ${l.daysCount} ${l.daysCount === 1 ? "day" : "days"}`,
                sub: `${l.startDate} to ${l.endDate}`,
                side: l.status,
              }))}
            />
            <HistoryList
              title="Recent attendance"
              href="/attendance"
              linkLabel="Attendance"
              empty="No attendance recorded yet."
              rows={attendanceLogs.map((a) => ({
                id: a.id,
                main: a.date,
                sub: `In ${a.checkIn ?? "not recorded"}, out ${a.checkOut ?? "not recorded"}`,
                side: a.totalDuration ?? "",
              }))}
            />
          </div>
        )}

        {/* Submit HR Request Modal */}
        {hrRequestOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
              onClick={() => setHrRequestOpen(false)}
            />
            <div className="relative w-full max-w-md bg-white dark:bg-[#0c263d] rounded-2xl shadow-2xl border border-[#EEEEEE] dark:border-[#163854] p-6 space-y-4 z-10">
              <h3 className="font-bold text-sm text-[#071B2B] dark:text-[#f0f7f9]">
                Submit HR Inquiry / Request
              </h3>
              {submitted ? (
                <div className="p-6 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <p className="text-xs font-semibold text-[#071B2B] dark:text-[#f0f7f9]">
                    Request Submitted Successfully!
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Your HR ticket has been routed to the People Operations team.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmitRequest} className="space-y-3 text-xs">
                  <div>
                    <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#EEEEEE] dark:border-[#163854] bg-[#fafafa] dark:bg-[#0a2134] text-[#071B2B] dark:text-[#f0f7f9] focus:outline-none"
                    >
                      {REQUEST_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                      Details / Notes *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={requestText}
                      onChange={(e) => setRequestText(e.target.value)}
                      placeholder="Describe your request..."
                      className="w-full px-3 py-2 rounded-lg border border-[#EEEEEE] dark:border-[#163854] bg-[#fafafa] dark:bg-[#0a2134] text-[#071B2B] dark:text-[#f0f7f9] focus:outline-none focus:ring-2 focus:ring-[#167D8D]/20"
                    />
                  </div>
                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setHrRequestOpen(false)}
                      className="px-3 py-1.5 rounded-lg border border-[#EEEEEE] dark:border-[#163854] text-zinc-600 dark:text-zinc-400"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-1.5 rounded-lg bg-[#167D8D] text-white font-semibold disabled:opacity-50"
                    >
                      {submitting ? "Submitting..." : "Submit Ticket"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function HistoryList({
  title,
  href,
  linkLabel,
  empty,
  rows,
}: {
  title: string;
  href: string;
  linkLabel: string;
  empty: string;
  rows: { id: string; main: string; sub: string; side: string }[];
}) {
  return (
    <section className="rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-sm text-[#071B2B] dark:text-[#f0f7f9]">{title}</h3>
        <Link href={href} className="text-xs text-[#167D8D] dark:text-[#B9E4E8] hover:underline">
          {linkLabel}
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{empty}</p>
      ) : (
        <ul className="divide-y divide-[#EEEEEE] dark:divide-[#163854]">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-4 py-2.5">
              <div>
                <div className="text-sm font-medium text-[#071B2B] dark:text-[#f0f7f9]">{row.main}</div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">{row.sub}</div>
              </div>
              <span className="text-xs font-semibold text-[#071B2B] dark:text-[#f0f7f9]">{row.side}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
