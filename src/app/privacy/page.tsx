import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — PeopleOS",
  description: "How PeopleOS handles, protects, and retains personal data.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-white dark:bg-[#071B2B] text-[#071B2B] dark:text-[#f0f7f9] py-16 px-6">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="space-y-2">
          <Link
            href="/"
            className="text-sm text-[#167D8D] dark:text-[#B9E4E8] hover:underline"
          >
            &larr; Back to PeopleOS
          </Link>
          <h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Version 2026-12 · Effective December 2026
          </p>
        </div>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
          <h2 className="text-xl font-semibold text-[#071B2B] dark:text-[#f0f7f9]">
            1. Scope &amp; Data Roles
          </h2>
          <p>
            PeopleOS provides multi-tenant human resources management software. When
            an organization creates a workspace, it acts as the data controller for
            employee records uploaded to that tenant.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
          <h2 className="text-xl font-semibold text-[#071B2B] dark:text-[#f0f7f9]">
            2. Personal Data Processed
          </h2>
          <ul className="list-disc pl-6 space-y-1">
            <li>Account data: name, work email, hashed password, role memberships.</li>
            <li>Workforce records: employee directory attributes, department, designation, employment lifecycle events.</li>
            <li>Time &amp; leave data: attendance timestamps, timesheets, leave dates and status. Clinical details are not required for sick leave.</li>
            <li>Payroll records: run totals and employee compensation entries restricted to authorized HR/Admin roles.</li>
            <li>Security &amp; audit data: hashed session tokens, audit events, IP address and user agent for authorized security monitoring.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
          <h2 className="text-xl font-semibold text-[#071B2B] dark:text-[#f0f7f9]">
            3. Your Data Rights
          </h2>
          <p>
            Authenticated users can export a machine-readable JSON copy of their
            personal data at any time via <code>/api/privacy/export</code>. Requests
            for rectification, restriction, or erasure should be submitted to your
            organization&apos;s HR administrator.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
          <h2 className="text-xl font-semibold text-[#071B2B] dark:text-[#f0f7f9]">
            4. Security &amp; Retention Notice
          </h2>
          <p>
            PeopleOS enforces role-based access control, tenant-scoped queries,
            bcrypt password hashing, and SHA-256 hashing for stored session and
            password-reset tokens. Hosting-level encryption, backup retention,
            regional transfers, and statutory retention schedules are governed by
            each customer deployment&apos;s infrastructure and legal review.
          </p>
        </section>
      </div>
    </main>
  );
}
