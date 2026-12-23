import * as React from "react";
import Link from "next/link";
import {
  Users,
  Building2,
  Calendar,
  Clock,
  Shield,
  Sparkles,
  DollarSign,
  Briefcase,
  FileText,
  GitBranch,
  Bell,
  CheckCircle2,
  ArrowRight,
  Lock,
  ChevronRight,
  TrendingUp,
  Cpu,
  Globe2,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#071B2B] text-[#071B2B] dark:text-[#f0f7f9] flex flex-col transition-colors selection:bg-[#B9E4E8] selection:text-[#071B2B]">
      {/* ---------------- Navigation Bar ---------------- */}
      <header className="sticky top-0 z-50 w-full border-b border-[#EEEEEE] dark:border-[#163854] bg-white/95 dark:bg-[#071B2B]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-[#167D8D] flex items-center justify-center text-white font-bold text-base shadow-xs group-hover:scale-105 transition-transform">
              P
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-base tracking-tight text-[#071B2B] dark:text-white flex items-center gap-1.5">
                PeopleOS
                <span className="text-[10px] px-1.5 py-0.5 font-bold bg-[#B9E4E8] text-[#071B2B] rounded-full">
                  v1.0
                </span>
              </span>
              <span className="text-[10px] text-[#4a6173] dark:text-[#8ca3b5]">
                People Operations Platform
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#4a6173] dark:text-[#c2d3e0]">
            <a href="#features" className="hover:text-[#167D8D] dark:hover:text-[#B9E4E8] transition-colors">
              Features
            </a>
            <a href="#modules" className="hover:text-[#167D8D] dark:hover:text-[#B9E4E8] transition-colors">
              HR Modules
            </a>
            <a href="#ai" className="hover:text-[#167D8D] dark:hover:text-[#B9E4E8] transition-colors flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#167D8D] dark:text-[#B9E4E8]" />
              Copilot
            </a>
            <a href="#security" className="hover:text-[#167D8D] dark:hover:text-[#B9E4E8] transition-colors">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/login"
              className="px-3.5 py-1.5 text-sm font-medium text-[#071B2B] dark:text-[#f0f7f9] hover:text-[#167D8D] dark:hover:text-[#B9E4E8] transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="px-4 py-2 text-sm font-semibold text-white bg-[#167D8D] hover:bg-[#126876] active:scale-[0.98] rounded-lg shadow-xs transition-all flex items-center gap-1.5"
            >
              Get Started
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* ---------------- Hero Section ---------------- */}
      <section className="relative overflow-hidden pt-16 pb-20 md:pt-24 md:pb-28 border-b border-[#EEEEEE] dark:border-[#163854]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-semibold bg-[#e8f4f6] dark:bg-[#12334f] text-[#167D8D] dark:text-[#B9E4E8] border border-[#B9E4E8] dark:border-[#163854] mb-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
            <Sparkles className="w-3.5 h-3.5 text-[#167D8D] dark:text-[#B9E4E8]" />
            Multi-tenant HR platform
          </div>

          <h1 className="title-page text-[#071B2B] dark:text-white max-w-4xl mx-auto">
            The Intelligent HRMS for Modern Global Enterprise
          </h1>

          <p className="mt-6 text-body text-[#4a6173] dark:text-[#c2d3e0] max-w-3xl mx-auto">
            Employee records, attendance, leave, payroll runs, recruitment and approvals in one place, with each organization&apos;s data kept separate.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5 sm:gap-4">
            <Link
              href="/signup"
              className="w-full sm:w-auto px-6 py-3.5 text-btn text-white bg-[#167D8D] hover:bg-[#126876] rounded-xl shadow-md active:scale-[0.98] transition-all flex items-center justify-center gap-2"
            >
              Get Started Free
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="w-full sm:w-auto px-6 py-3.5 text-btn text-[#071B2B] dark:text-[#f0f7f9] bg-[#EEEEEE] dark:bg-[#0c263d] hover:bg-[#e0e0e0] dark:hover:bg-[#12334f] border border-[#EEEEEE] dark:border-[#163854] rounded-xl transition-all flex items-center justify-center gap-2"
            >
              Sign in to your workspace
              <ChevronRight className="w-4 h-4 text-[#167D8D] dark:text-[#B9E4E8]" />
            </Link>
          </div>

          {/* What is in the product today */}
          <div className="mt-16 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-5xl mx-auto">
            <div className="p-4 rounded-xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854] text-center shadow-xs">
              <div className="text-2xl sm:text-3xl font-extrabold text-[#167D8D] dark:text-[#B9E4E8]">16</div>
              <div className="text-supporting text-[#4a6173] dark:text-[#8ca3b5] mt-1 font-medium">HR modules</div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854] text-center shadow-xs">
              <div className="text-2xl sm:text-3xl font-extrabold text-[#167D8D] dark:text-[#B9E4E8]">6</div>
              <div className="text-supporting text-[#4a6173] dark:text-[#8ca3b5] mt-1 font-medium">User roles, deny by default</div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854] text-center shadow-xs">
              <div className="text-2xl sm:text-3xl font-extrabold text-[#167D8D] dark:text-[#B9E4E8]">CSV</div>
              <div className="text-supporting text-[#4a6173] dark:text-[#8ca3b5] mt-1 font-medium">Payroll and audit exports</div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854] text-center shadow-xs">
              <div className="text-2xl sm:text-3xl font-extrabold text-[#167D8D] dark:text-[#B9E4E8]">JSON</div>
              <div className="text-supporting text-[#4a6173] dark:text-[#8ca3b5] mt-1 font-medium">Personal data export</div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Core Pillars / Features Section ---------------- */}
      <section id="features" className="py-20 bg-[#f5f5f5] dark:bg-[#040f18] border-b border-[#EEEEEE] dark:border-[#163854]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#167D8D] dark:text-[#B9E4E8]">
              Enterprise Architecture
            </h2>
            <p className="mt-2 heading-section text-[#071B2B] dark:text-white">
              Engineered for Scalable Workforce Governance
            </p>
            <p className="mt-4 text-body text-[#4a6173] dark:text-[#8ca3b5]">
              Every module shares the same tenant scoping, permission checks and audit log.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854] shadow-xs hover:shadow-md transition-shadow">
              <div className="w-12 h-12 rounded-xl bg-[#e8f4f6] dark:bg-[#12334f] text-[#167D8D] dark:text-[#B9E4E8] flex items-center justify-center mb-5">
                <Globe2 className="w-6 h-6" />
              </div>
              <h3 className="heading-card text-[#071B2B] dark:text-white">
                Multi-Tenant & Multi-Entity Isolation
              </h3>
              <p className="mt-2.5 text-body text-[#4a6173] dark:text-[#8ca3b5]">
                Keep several legal entities, work locations and departments under one organization, scoped to that organization on the server.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854] shadow-xs hover:shadow-md transition-shadow">
              <div className="w-12 h-12 rounded-xl bg-[#e8f4f6] dark:bg-[#12334f] text-[#167D8D] dark:text-[#B9E4E8] flex items-center justify-center mb-5">
                <Cpu className="w-6 h-6" />
              </div>
              <h3 className="heading-card text-[#071B2B] dark:text-white">
                Unified Workflow Orchestration
              </h3>
              <p className="mt-2.5 text-body text-[#4a6173] dark:text-[#8ca3b5]">
                Leave, attendance corrections and timesheets go to one approval queue. A decision there updates the original request.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854] shadow-xs hover:shadow-md transition-shadow">
              <div className="w-12 h-12 rounded-xl bg-[#e8f4f6] dark:bg-[#12334f] text-[#167D8D] dark:text-[#B9E4E8] flex items-center justify-center mb-5">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="heading-card text-[#071B2B] dark:text-white">
                Audited & Role-Based Security
              </h3>
              <p className="mt-2.5 text-body text-[#4a6173] dark:text-[#8ca3b5]">
                Each API route checks the user&apos;s role first, and changes are written to an audit log with who, when and where from.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- 16 HR Modules Overview Grid ---------------- */}
      <section id="modules" className="py-20 border-b border-[#EEEEEE] dark:border-[#163854]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#167D8D] dark:text-[#B9E4E8]">
              Complete HR Suite
            </h2>
            <p className="mt-2 heading-section text-[#071B2B] dark:text-white">
              16 Integrated Enterprise HRMS Modules
            </p>
            <p className="mt-4 text-body text-[#4a6173] dark:text-[#8ca3b5]">
              Everything your People Operations team needs, from hiring and onboarding to payroll, compliance, and real-time analytics.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                title: "Employee Directory",
                desc: "Effective-dated records, employee lifecycle tracking, and historical position timeline.",
                icon: Users,
                href: "/employees",
              },
              {
                title: "Organization Structure",
                desc: "Legal entities, departments, reporting hierarchy, and work location management.",
                icon: Building2,
                href: "/organization",
              },
              {
                title: "Self-Service Portal",
                desc: "Employee self-service (ESS) for personal details, documents, and requests.",
                icon: CheckCircle2,
                href: "/self-service",
              },
              {
                title: "Leave Management",
                desc: "Leave requests, day counts and approvals.",
                icon: Calendar,
                href: "/leave",
              },
              {
                title: "Holiday Calendar",
                desc: "Regional observance calendars by legal entity and work location.",
                icon: Calendar,
                href: "/holidays",
              },
              {
                title: "Attendance & Shifts",
                desc: "Clock in and out, worked hours, and correction requests.",
                icon: Clock,
                href: "/attendance",
              },
              {
                title: "Timesheets",
                desc: "Time entries with manager approval.",
                icon: TrendingUp,
                href: "/timesheets",
              },
              {
                title: "Payroll & Comp",
                desc: "Payroll runs with gross, deductions and net amounts, plus CSV export.",
                icon: DollarSign,
                href: "/payroll",
              },
              {
                title: "Talent Acquisition",
                desc: "Job openings and a candidate pipeline.",
                icon: Briefcase,
                href: "/recruitment",
              },
              {
                title: "Performance & OKRs",
                desc: "Company, department and individual goals with progress tracking.",
                icon: TrendingUp,
                href: "/performance",
              },
              {
                title: "Document Vault",
                desc: "A register of documents, categories and expiry dates.",
                icon: FileText,
                href: "/documents",
              },
              {
                title: "Workflow Engine",
                desc: "One queue for pending approvals across modules.",
                icon: GitBranch,
                href: "/workflows",
              },
              {
                title: "Notification Center",
                desc: "In-app alerts and pending tasks.",
                icon: Bell,
                href: "/notifications",
              },
              {
                title: "Audit & Compliance",
                desc: "A filterable change log with CSV export.",
                icon: Shield,
                href: "/audit",
              },
              {
                title: "Tenant Settings",
                desc: "Organization details, currency and time zone.",
                icon: Lock,
                href: "/settings",
              },
              {
                title: "People Copilot",
                desc: "Quick answers about headcount, leave, attendance and approvals.",
                icon: Sparkles,
                href: "/copilot",
              },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <div
                  key={m.title}
                  className="p-5 rounded-xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854] hover:border-[#167D8D] dark:hover:border-[#167D8D] transition-all group shadow-2xs"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#EEEEEE] dark:bg-[#12334f] group-hover:bg-[#e8f4f6] dark:group-hover:bg-[#163854] text-[#071B2B] dark:text-[#B9E4E8] group-hover:text-[#167D8D] flex items-center justify-center transition-colors mb-3.5">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="heading-card text-[#071B2B] dark:text-white group-hover:text-[#167D8D] dark:group-hover:text-[#B9E4E8] transition-colors">
                    {m.title}
                  </h3>
                  <p className="mt-1.5 text-supporting text-[#4a6173] dark:text-[#8ca3b5] leading-relaxed">
                    {m.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------------- AI Copilot Showcase ---------------- */}
      <section id="ai" className="py-20 bg-[#f5f5f5] dark:bg-[#040f18] border-b border-[#EEEEEE] dark:border-[#163854]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#e8f4f6] dark:bg-[#12334f] text-[#167D8D] dark:text-[#B9E4E8] mb-4">
                <Sparkles className="w-3.5 h-3.5" />
                Rule-based assistant
              </div>
              <h2 className="heading-section text-[#071B2B] dark:text-white text-3xl sm:text-4xl">
                Ask about your workforce in plain words
              </h2>
              <p className="mt-4 text-body text-[#4a6173] dark:text-[#8ca3b5]">
                The Copilot matches your question to a topic and answers from your organization&apos;s current records. It does not send data to an external AI model.
              </p>

              <div className="mt-8 space-y-4">
                {[
                  "How many employees are active or in probation.",
                  "Which leave requests are pending or approved.",
                  "How many people have checked in today.",
                  "How many approvals are waiting.",
                ].map((item, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <div className="p-0.5 rounded-full bg-[#167D8D] text-white mt-1 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-body text-[#071B2B] dark:text-[#c2d3e0]">{item}</span>
                  </div>
                ))}
              </div>

              <div className="mt-8">
                <Link
                  href="/signup"
                  className="btn-primary"
                >
                  Create a workspace
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Link>
              </div>
            </div>

            {/* Simulated Chat Interface */}
            <div className="p-6 rounded-2xl bg-[#071B2B] text-white border border-[#163854] shadow-xl space-y-4 font-mono text-xs">
              <div className="flex items-center gap-2 pb-3 border-b border-[#163854]">
                <div className="w-3 h-3 rounded-full bg-red-500/80" />
                <div className="w-3 h-3 rounded-full bg-amber-500/80" />
                <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
                <span className="ml-2 font-sans text-xs font-semibold text-[#8ca3b5]">PeopleOS Copilot Console</span>
              </div>

              <div className="p-3 rounded-lg bg-[#0c263d] text-[#c2d3e0] border border-[#163854]">
                <span className="font-semibold text-[#B9E4E8]">User: </span>
                What is our headcount?
              </div>

              <div className="p-3.5 rounded-lg bg-[#0c263d] border border-[#167D8D] text-white font-sans space-y-2">
                <div className="flex items-center gap-1.5 text-[#B9E4E8] font-semibold text-xs">
                  <Sparkles className="w-3.5 h-3.5 text-[#167D8D]" />
                  PeopleOS Assistant:
                </div>
                <p className="text-xs leading-relaxed text-[#f0f7f9]">
                  Acme Global currently has 42 employee record(s): 38 active and 4 in probation.
                </p>
                <div className="text-[10px] text-[#8ca3b5] font-mono">
                  Example answer
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Security Section ---------------- */}
      <section id="security" className="py-20 border-b border-[#EEEEEE] dark:border-[#163854]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#167D8D] dark:text-[#B9E4E8]">
              Security
            </h2>
            <p className="mt-2 heading-section text-[#071B2B] dark:text-white">
              Data isolation and access control
            </p>
            <p className="mt-4 text-body text-[#4a6173] dark:text-[#8ca3b5]">
              People data is your most sensitive asset. These checks run on the server for every request.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-6 rounded-xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854]">
              <Shield className="w-8 h-8 text-[#167D8D] dark:text-[#B9E4E8] mb-4" />
              <h3 className="heading-card text-[#071B2B] dark:text-white">Tenant Scoping</h3>
              <p className="mt-2 text-supporting text-[#4a6173] dark:text-[#8ca3b5]">
                Database queries strictly enforce tenant isolation from session context. Client-supplied tenant IDs are never trusted.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854]">
              <Lock className="w-8 h-8 text-[#167D8D] dark:text-[#B9E4E8] mb-4" />
              <h3 className="heading-card text-[#071B2B] dark:text-white">Secure Sessions</h3>
              <p className="mt-2 text-supporting text-[#4a6173] dark:text-[#8ca3b5]">
                Random 32-byte session tokens in HttpOnly cookies. Only a hash of each token is stored, and sessions expire.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854]">
              <FileText className="w-8 h-8 text-[#167D8D] dark:text-[#B9E4E8] mb-4" />
              <h3 className="heading-card text-[#071B2B] dark:text-white">Audit Trail</h3>
              <p className="mt-2 text-supporting text-[#4a6173] dark:text-[#8ca3b5]">
                Changes and approvals are logged with the person, time and IP address. The API offers no way to edit the log.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854]">
              <CheckCircle2 className="w-8 h-8 text-[#167D8D] dark:text-[#B9E4E8] mb-4" />
              <h3 className="heading-card text-[#071B2B] dark:text-white">Fine-Grained RBAC</h3>
              <p className="mt-2 text-supporting text-[#4a6173] dark:text-[#8ca3b5]">
                Six roles, from Super Admin to Employee. Anything a role is not explicitly granted is refused.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Call to Action Banner ---------------- */}
      <section className="py-20 bg-[#071B2B] text-white text-center relative overflow-hidden border-b border-[#163854]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <h2 className="title-page text-white">
            Ready to Modernize Your People Operations?
          </h2>
          <p className="mt-4 text-body text-[#c2d3e0] max-w-2xl mx-auto">
            Create an organization and try it. PeopleOS is a portfolio project, so please use made-up data.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/signup"
              className="w-full sm:w-auto px-8 py-3.5 text-btn text-white bg-[#167D8D] hover:bg-[#126876] active:scale-[0.98] rounded-xl shadow-md transition-all"
            >
              Create Organization Account
            </Link>
            <Link
              href="/login"
              className="w-full sm:w-auto px-8 py-3.5 text-btn text-[#071B2B] bg-[#EEEEEE] hover:bg-[#e0e0e0] rounded-xl transition-all font-semibold"
            >
              Sign In to Existing Tenant
            </Link>
          </div>
        </div>
      </section>

      {/* ---------------- Footer (Official Primary Navy) ---------------- */}
      <footer className="mt-auto border-t border-[#163854] bg-[#071B2B] text-[#f0f7f9] py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-12">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-7 h-7 rounded-lg bg-[#167D8D] text-white font-bold text-xs flex items-center justify-center">
                  P
                </div>
                <span className="font-bold text-sm tracking-tight text-white">PeopleOS</span>
              </div>
              <p className="text-supporting text-[#8ca3b5] leading-relaxed">
                A multi-tenant HR platform built with Next.js, Prisma and PostgreSQL.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-white mb-3">
                Product
              </h4>
              <ul className="space-y-2 text-supporting text-[#c2d3e0]">
                <li><a href="#features" className="hover:text-[#B9E4E8]">Features</a></li>
                <li><a href="#modules" className="hover:text-[#B9E4E8]">HR Modules</a></li>
                <li><a href="#ai" className="hover:text-[#B9E4E8]">Copilot</a></li>
                <li><a href="#security" className="hover:text-[#B9E4E8]">Security</a></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-white mb-3">
                Access
              </h4>
              <ul className="space-y-2 text-supporting text-[#c2d3e0]">
                <li><Link href="/login" className="hover:text-[#B9E4E8]">Sign In</Link></li>
                <li><Link href="/signup" className="hover:text-[#B9E4E8]">Create Account</Link></li>
                <li><Link href="/forgot-password" className="hover:text-[#B9E4E8]">Forgot Password</Link></li>
                <li><Link href="/dashboard" className="hover:text-[#B9E4E8]">Portal Dashboard</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-white mb-3">
                Compliance & Legal
              </h4>
              <ul className="space-y-2 text-supporting text-[#c2d3e0]">
                <li><span>Role-Based Access Control</span></li>
                <li><span>Privacy Export Ready</span></li>
                <li><span>Tenant Scoped Data</span></li>
                <li><span>Hashed Sessions &amp; Passwords</span></li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-[#163854] flex flex-col sm:flex-row items-center justify-between text-supporting text-[#8ca3b5]">
            <div>
              &copy; 2026 PeopleOS. A portfolio project by Sandip Maity.
            </div>
            <div className="flex items-center gap-6 mt-4 sm:mt-0">
              <Link href="/privacy" className="hover:text-white">Privacy Policy</Link>
              <Link href="/terms" className="hover:text-white">Terms of Service</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
