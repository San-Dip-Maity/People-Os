"use client";

import * as React from "react";
import {
  Clock,
  LogIn,
  LogOut,
  AlertCircle,
  Loader2,
  CheckCircle2,
  CalendarDays,
} from "lucide-react";
import { toast } from "@/components/ui/toast";
import { AccessibleDialog } from "@/components/ui/dialog";

interface AttendanceRow {
  id: string;
  employeeName: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  totalDuration: string | null;
  status: string;
  shift: string;
}

interface TodayState {
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  totalDuration: string | null;
  status: string;
}

export default function AttendancePage() {
  const [records, setRecords] = React.useState<AttendanceRow[]>([]);
  const [today, setToday] = React.useState<TodayState | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [regOpen, setRegOpen] = React.useState(false);
  const [regDate, setRegDate] = React.useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [regCheckIn, setRegCheckIn] = React.useState("09:00");
  const [regCheckOut, setRegCheckOut] = React.useState("18:00");
  const [regReason, setRegReason] = React.useState("");

  const loadAttendance = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/attendance?limit=50");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Unable to load attendance records.");
        return;
      }
      setRecords(Array.isArray(data.records) ? data.records : []);
      setToday(data.today || null);
    } catch {
      setError("Network error while loading attendance records.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    fetch("/api/attendance?limit=50")
      .then(async (res) => ({ ok: res.ok, data: await res.json().catch(() => ({})) }))
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok) {
          setError(data.error || "Unable to load attendance records.");
          return;
        }
        setRecords(Array.isArray(data.records) ? data.records : []);
        setToday(data.today || null);
      })
      .catch(() => {
        if (active) setError("Network error while loading attendance records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePunch = async (action: "clockIn" | "clockOut") => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Attendance Error", data.error || "Unable to record attendance.");
        return;
      }
      toast.success("Attendance Recorded", data.message || "Punch saved.");
      await loadAttendance();
    } catch {
      toast.error("Network Error", "Could not reach attendance API.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegularize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "regularize",
          date: regDate,
          checkIn: regCheckIn,
          checkOut: regCheckOut,
          reason: regReason,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Request Failed", data.error || "Unable to submit regularization.");
        return;
      }
      toast.success("Submitted", data.message || "Regularization request sent for approval.");
      setRegOpen(false);
      setRegReason("");
    } catch {
      toast.error("Network Error", "Could not reach attendance API.");
    } finally {
      setSubmitting(false);
    }
  };

  const isClockedIn = Boolean(today?.checkIn && !today?.checkOut);
  const isCompletedToday = Boolean(today?.checkIn && today?.checkOut);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#071B2B] dark:text-[#f0f7f9]">
            Attendance &amp; Shifts
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
            Live database-backed attendance punches, duration tracking, and regularization approvals.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={submitting || isClockedIn || isCompletedToday}
            onClick={() => handlePunch("clockIn")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#167D8D] hover:bg-[#126876] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            Clock In
          </button>
          <button
            type="button"
            disabled={submitting || !isClockedIn}
            onClick={() => handlePunch("clockOut")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#EEEEEE] dark:border-[#163854] hover:bg-zinc-100 dark:hover:bg-[#12334f] disabled:opacity-50 text-xs font-semibold transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Clock Out
          </button>
          <button
            type="button"
            onClick={() => setRegOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#167D8D] text-[#167D8D] dark:text-[#B9E4E8] dark:border-[#B9E4E8]/40 text-xs font-semibold hover:bg-[#eaf7f9] dark:hover:bg-[#12334f] transition-colors"
          >
            <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
            Request Regularization
          </button>
        </div>
      </div>

      {/* Today's live status */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-[#8ca3b5]">
            Today&apos;s Status
          </p>
          <p className="mt-1 text-lg font-bold text-[#071B2B] dark:text-[#f0f7f9] flex items-center gap-2">
            {isCompletedToday ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-hidden="true" />
            ) : (
              <Clock className="w-4 h-4 text-[#167D8D] dark:text-[#B9E4E8]" aria-hidden="true" />
            )}
            {today?.status || "Not Loaded"}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-[#8ca3b5]">
            Check In / Out
          </p>
          <p className="mt-1 text-sm font-semibold text-[#071B2B] dark:text-[#f0f7f9]">
            {today?.checkIn || "—"} / {today?.checkOut || "—"}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-[#8ca3b5]">
            Recorded Duration
          </p>
          <p className="mt-1 text-lg font-bold text-[#071B2B] dark:text-[#f0f7f9]">
            {today?.totalDuration || "00h 00m"}
          </p>
        </div>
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
          <button type="button" onClick={loadAttendance} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <div className="rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs overflow-hidden">
        <div className="p-4 border-b border-[#EEEEEE] dark:border-[#163854] flex items-center justify-between">
          <h2 className="font-bold text-sm text-[#071B2B] dark:text-[#f0f7f9]">
            Attendance Logs ({records.length})
          </h2>
          <button
            type="button"
            onClick={loadAttendance}
            className="text-xs font-semibold text-[#167D8D] dark:text-[#B9E4E8] hover:underline"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            Loading attendance records...
          </div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-600 dark:text-zinc-300">
            No attendance records recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#fafafa] dark:bg-[#0a2134] border-b border-[#EEEEEE] dark:border-[#163854] text-zinc-600 dark:text-[#8ca3b5] uppercase font-semibold">
                <tr>
                  <th scope="col" className="px-4 py-3">Date</th>
                  <th scope="col" className="px-4 py-3">Employee</th>
                  <th scope="col" className="px-4 py-3">Check In</th>
                  <th scope="col" className="px-4 py-3">Check Out</th>
                  <th scope="col" className="px-4 py-3">Duration</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEEEEE] dark:divide-[#163854]">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono">{r.date}</td>
                    <td className="px-4 py-3 font-medium">{r.employeeName}</td>
                    <td className="px-4 py-3">{r.checkIn || "—"}</td>
                    <td className="px-4 py-3">{r.checkOut || "—"}</td>
                    <td className="px-4 py-3 font-mono">{r.totalDuration || "—"}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#B9E4E8] text-[#071B2B]">
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AccessibleDialog
        open={regOpen}
        onClose={() => setRegOpen(false)}
        title="Request Attendance Regularization"
        description="Creates an approval item routed through the unified workflow engine."
      >
        <form onSubmit={handleRegularize} className="space-y-4 text-xs">
          <div>
            <label htmlFor="reg-date" className="block font-semibold mb-1">
              Date
            </label>
            <input
              id="reg-date"
              type="date"
              required
              value={regDate}
              onChange={(e) => setRegDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#EEEEEE] dark:border-[#163854] bg-[#fafafa] dark:bg-[#071B2B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167D8D]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="reg-in" className="block font-semibold mb-1">
                Check In Time
              </label>
              <input
                id="reg-in"
                type="time"
                value={regCheckIn}
                onChange={(e) => setRegCheckIn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#EEEEEE] dark:border-[#163854] bg-[#fafafa] dark:bg-[#071B2B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167D8D]"
              />
            </div>
            <div>
              <label htmlFor="reg-out" className="block font-semibold mb-1">
                Check Out Time
              </label>
              <input
                id="reg-out"
                type="time"
                value={regCheckOut}
                onChange={(e) => setRegCheckOut(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#EEEEEE] dark:border-[#163854] bg-[#fafafa] dark:bg-[#071B2B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167D8D]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="reg-reason" className="block font-semibold mb-1">
              Reason
            </label>
            <textarea
              id="reg-reason"
              required
              rows={3}
              value={regReason}
              onChange={(e) => setRegReason(e.target.value)}
              placeholder="Explain the missed punch or timing correction..."
              className="w-full px-3 py-2 rounded-lg border border-[#EEEEEE] dark:border-[#163854] bg-[#fafafa] dark:bg-[#071B2B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167D8D]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRegOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-[#EEEEEE] dark:border-[#163854] font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-3.5 py-2 rounded-lg bg-[#167D8D] hover:bg-[#126876] disabled:opacity-60 text-white font-semibold"
            >
              {submitting ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      </AccessibleDialog>
    </div>
  );
}
