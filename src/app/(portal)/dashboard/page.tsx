"use client";

import * as React from "react";
import {
  Users,
  CalendarCheck,
  Clock,
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  XCircle,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";
import { toast } from "@/components/ui/toast";

interface PendingItem {
  id: string;
  employee: string;
  type: string;
  details: string;
  entity: string;
  level: string;
  badge: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
}

interface DashboardSummary {
  tenantName: string | null;
  canReadPayroll: boolean;
  latestPayroll: { cycleName: string; status: string } | null;
  stats: {
    employeeCount: number;
    pendingLeaveCount: number;
    pendingWorkflowCount: number;
    checkedInToday: number;
    legalEntityCount: number;
  };
}

function plural(count: number, one: string, many: string) {
  return `${count.toLocaleString()} ${count === 1 ? one : many}`;
}

export default function DashboardPage() {
  const [clockedIn, setClockedIn] = React.useState(false);
  const [clockTime, setClockTime] = React.useState("");
  const [summary, setSummary] = React.useState<DashboardSummary | null>(null);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [pendingQueue, setPendingQueue] = React.useState<PendingItem[]>([]);

  // Load live data from database on mount
  React.useEffect(() => {
    async function loadDashboardData() {
      try {
        const res = await fetch("/api/dashboard");
        if (!res.ok) {
          setLoadFailed(true);
          return;
        }
        const data = await res.json();
        setSummary(data);

        if (Array.isArray(data.pendingWorkflows)) {
          setPendingQueue(
            data.pendingWorkflows.map(
              (w: {
                id: string;
                code?: string;
                employee: string;
                type: string;
                details: string;
                entity?: string;
                level?: string;
                status: "PENDING" | "APPROVED" | "REJECTED";
              }) => ({
                id: w.code || w.id,
                employee: w.employee,
                type: w.type,
                details: w.details,
                entity: w.entity || "",
                level: w.level || "Approval",
                badge: "bg-[#B9E4E8] text-[#071B2B]",
                status: w.status,
              })
            )
          );
        }

        if (data.todayAttendance) {
          const isIn = Boolean(
            data.todayAttendance.checkIn && !data.todayAttendance.checkOut
          );
          setClockedIn(isIn);
          if (data.todayAttendance.checkIn) {
            setClockTime(data.todayAttendance.checkIn);
          }
        }
      } catch (err) {
        console.error("Failed to load dashboard data from database:", err);
        setLoadFailed(true);
      }
    }
    loadDashboardData();
  }, []);

  const handleClockToggle = async () => {
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: clockedIn ? "clockOut" : "clockIn" }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error("Punch Failed", data.error || "Could not record punch to database.");
        return;
      }

      const isIn = Boolean(data.record.checkIn && !data.record.checkOut);
      setClockedIn(isIn);
      if (isIn) setClockTime(data.record.checkIn);
      toast.success(isIn ? "Clocked in" : "Clocked out", data.message);
    } catch (err) {
      console.error("Attendance toggle error:", err);
      toast.error("Punch not recorded", "The server could not be reached. Please try again.");
    }
  };

  const handleDecision = async (id: string, decision: "APPROVED" | "REJECTED") => {
    const setStatus = (status: PendingItem["status"]) =>
      setPendingQueue((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));

    // Optimistic UI update, undone below if the server refuses
    setStatus(decision);

    try {
      const res = await fetch("/api/workflows", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision }),
      });
      const data = await res.json();

      if (!res.ok) {
        setStatus("PENDING");
        toast.error("Decision Failed", data.error || "Failed to commit decision to database.");
        return;
      }

      if (decision === "APPROVED") {
        toast.success(
          "Workflow Approved",
          `Workflow ${id} approved and saved to audit log.`
        );
      } else {
        toast.warning(
          "Workflow Rejected",
          `Workflow ${id} marked as rejected in database.`
        );
      }
    } catch (err) {
      console.error("Workflow decision error:", err);
      setStatus("PENDING");
      toast.error("Network Error", "Could not reach database.");
    }
  };

  // The queue shows the latest ten items, so subtract decisions made here from the full count.
  const decidedHere = pendingQueue.filter((p) => p.status !== "PENDING").length;
  const stats = summary?.stats;
  const showValue = (value: string | number | undefined) =>
    value !== undefined ? value : loadFailed ? "Unavailable" : <span aria-busy="true" aria-label="Loading" className="inline-block h-6 w-14 rounded bg-zinc-200 dark:bg-zinc-800 animate-pulse" />;

  return (
    <>
      <div className="space-y-6">
        {/* Welcome & Overview Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
          <div>
            <h1 className="title-page text-[#071B2B] dark:text-[#f0f7f9]">
              Operations Command Center
            </h1>
            <p className="text-supporting text-zinc-500 dark:text-zinc-400">
              Headcount, attendance and approvals for your organization.
            </p>
          </div>

          {summary?.tenantName && (
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[#eaf7f9] text-[#071B2B] dark:bg-[#0c263d] dark:text-[#B9E4E8] border border-[#B9E4E8] dark:border-[#163854]">
              {summary.tenantName}
            </span>
          )}
        </div>

        {/* KPI Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1 */}
          <Link
            href="/employees"
            className="p-5 rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs space-y-2 hover:border-[#167D8D] dark:hover:border-[#167D8D] transition-colors block"
          >
            <div className="flex items-center justify-between">
              <span className="text-label text-zinc-500 dark:text-zinc-400">
                Total Headcount
              </span>
              <div className="p-2 rounded-lg bg-[#eaf7f9] dark:bg-[#12334f] text-[#167D8D] dark:text-[#B9E4E8]">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold tracking-tight text-[#071B2B] dark:text-[#f0f7f9]">
                {showValue(stats?.employeeCount.toLocaleString())}
              </span>
            </div>
            <p className="text-supporting text-zinc-500 dark:text-zinc-400">
              {stats ? `Across ${plural(stats.legalEntityCount, "legal entity", "legal entities")}` : "Employee records"}
            </p>
          </Link>

          {/* Card 2 */}
          <Link
            href="/attendance"
            className="p-5 rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs space-y-2 hover:border-[#167D8D] dark:hover:border-[#167D8D] transition-colors block"
          >
            <div className="flex items-center justify-between">
              <span className="text-label text-zinc-500 dark:text-zinc-400">
                Today&apos;s Attendance
              </span>
              <div className="p-2 rounded-lg bg-[#eaf7f9] dark:bg-[#12334f] text-[#167D8D] dark:text-[#B9E4E8]">
                <CalendarCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold tracking-tight text-[#071B2B] dark:text-[#f0f7f9]">
                {showValue(stats?.checkedInToday.toLocaleString())}
              </span>
            </div>
            <p className="text-supporting text-zinc-500 dark:text-zinc-400">
              {stats ? `Checked in, of ${plural(stats.employeeCount, "employee", "employees")}` : "Checked in today"}
            </p>
          </Link>

          {/* Card 3 */}
          <Link
            href="/workflows"
            className="p-5 rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs space-y-2 hover:border-[#167D8D] dark:hover:border-[#167D8D] transition-colors block"
          >
            <div className="flex items-center justify-between">
              <span className="text-label text-zinc-500 dark:text-zinc-400">
                Pending Approvals
              </span>
              <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                <AlertCircle className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold tracking-tight text-[#071B2B] dark:text-[#f0f7f9]">
                {showValue(stats && Math.max(0, stats.pendingWorkflowCount - decidedHere))}
              </span>
            </div>
            <p className="text-supporting text-zinc-500 dark:text-zinc-400">
              {stats ? `${plural(stats.pendingLeaveCount, "leave request", "leave requests")} pending` : "Approval queue"}
            </p>
          </Link>

          {/* Card 4 */}
          <Link
            href="/payroll"
            className="p-5 rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs space-y-2 hover:border-[#167D8D] dark:hover:border-[#167D8D] transition-colors block"
          >
            <div className="flex items-center justify-between">
              <span className="text-label text-zinc-500 dark:text-zinc-400">
                Payroll Cycle
              </span>
              <div className="p-2 rounded-lg bg-[#eaf7f9] dark:bg-[#12334f] text-[#167D8D] dark:text-[#B9E4E8]">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold tracking-tight text-[#071B2B] dark:text-[#f0f7f9]">
                {showValue(summary ? (summary.latestPayroll?.cycleName ?? "None") : undefined)}
              </span>
              {summary?.latestPayroll && (
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-[#B9E4E8] text-[#071B2B]">
                  {summary.latestPayroll.status}
                </span>
              )}
            </div>
            <p className="text-supporting text-zinc-500 dark:text-zinc-400">
              {summary && !summary.canReadPayroll ? "Your role cannot view payroll" : "Latest payroll run"}
            </p>
          </Link>
        </div>

        {/* Two-Column Operations Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Pending Workflow Approvals (2 cols) */}
          <div className="lg:col-span-2 rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs overflow-hidden">
            <div className="p-5 border-b border-[#EEEEEE] dark:border-[#163854] flex items-center justify-between">
              <div>
                <h3 className="heading-card text-[#071B2B] dark:text-[#f0f7f9]">
                  Pending approvals
                </h3>
                <p className="text-supporting text-zinc-500 dark:text-zinc-400">
                  Latest requests from every module
                </p>
              </div>
              <Link
                href="/workflows"
                className="text-xs font-semibold text-[#167D8D] dark:text-[#B9E4E8] hover:underline flex items-center gap-1"
              >
                View All Queue <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="divide-y divide-[#EEEEEE] dark:divide-[#163854]">
              {pendingQueue.map((item) => (
                <div
                  key={item.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#fafafa] dark:hover:bg-[#0a2134] transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs text-[#071B2B] dark:text-[#f0f7f9]">
                        {item.employee}
                      </span>
                      <span
                        className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-[#B9E4E8] text-[#071B2B]"
                      >
                        {item.type}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {item.details} •{" "}
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {item.entity}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    {item.status === "PENDING" ? (
                      <>
                        <button
                          onClick={() => handleDecision(item.id, "APPROVED")}
                          title="Approve request"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#167D8D] hover:bg-[#126876] text-white text-xs font-semibold transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          onClick={() => handleDecision(item.id, "REJECTED")}
                          title="Reject request"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#EEEEEE] dark:border-[#163854] hover:bg-[#EEEEEE] dark:hover:bg-[#12334f] text-[#071B2B] dark:text-[#f0f7f9] text-xs font-semibold transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    ) : (
                      <span
                        className={`text-xs px-2.5 py-1 rounded-md font-semibold ${
                          item.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                        }`}
                      >
                        {item.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Attendance Punch & Quick Actions */}
          <div className="space-y-6">
            {/* Quick Punch Widget */}
            <div className="p-5 rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="heading-card text-[#071B2B] dark:text-[#f0f7f9]">
                  Self-Service Attendance
                </h3>
              </div>

              <div className="p-4 rounded-lg bg-[#fafafa] dark:bg-[#0a2134] border border-[#EEEEEE] dark:border-[#163854] text-center space-y-1">
                <span className="text-2xl font-bold font-mono tracking-tight text-[#071B2B] dark:text-[#f0f7f9]">
                  {clockedIn ? clockTime : "--:--"}
                </span>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {clockedIn
                    ? "Clocked in"
                    : "Not clocked in today"}
                </p>
              </div>

              <button
                onClick={handleClockToggle}
                className={`w-full py-2.5 px-4 rounded-lg text-btn shadow-xs transition-colors flex items-center justify-center gap-2 ${
                  clockedIn
                    ? "bg-red-600 hover:bg-red-700 text-white"
                    : "btn-primary"
                }`}
              >
                <Clock className="w-4 h-4" />
                {clockedIn ? "Clock Out for Today" : "Clock In (Web Punch)"}
              </button>
            </div>

            {/* Quick Actions */}
            <div className="p-5 rounded-xl border border-[#EEEEEE] dark:border-[#163854] bg-white dark:bg-[#0c263d] shadow-xs space-y-3">
              <h3 className="text-label uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Frequent Operations
              </h3>
              <div className="space-y-1.5">
                {[
                  { title: "New Employee Onboarding", href: "/employees" },
                  { title: "Apply Time Off / Leave", href: "/leave" },
                  { title: "Preview Payroll Calculation", href: "/payroll" },
                  { title: "Review Holiday Assignment", href: "/holidays" },
                ].map((act, i) => (
                  <Link
                    key={i}
                    href={act.href}
                    className="flex items-center justify-between p-2.5 rounded-lg text-xs font-semibold text-[#071B2B] dark:text-[#f0f7f9] hover:bg-[#eaf7f9] dark:hover:bg-[#0a2134] transition-colors group"
                  >
                    <span>{act.title}</span>
                    <ChevronRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#167D8D] group-hover:translate-x-0.5 transition-transform" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
