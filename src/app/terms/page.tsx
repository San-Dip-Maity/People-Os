import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service — PeopleOS",
  description: "Terms governing access to and use of the PeopleOS platform.",
};

export default function TermsOfServicePage() {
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
          <h1 className="text-3xl font-bold tracking-tight">Terms of Service</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Version 2026-12 · Effective December 2026
          </p>
        </div>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
          <h2 className="text-xl font-semibold text-[#071B2B] dark:text-[#f0f7f9]">
            1. Authorized Use
          </h2>
          <p>
            Access to PeopleOS is granted to authorized members of subscribing
            organizations. Users must keep credentials confidential, comply with
            assigned role permissions, and avoid uploading unlawful or unauthorized
            data.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
          <h2 className="text-xl font-semibold text-[#071B2B] dark:text-[#f0f7f9]">
            2. Organization Responsibilities
          </h2>
          <p>
            Tenant administrators are responsible for assigning appropriate roles,
            maintaining lawful bases and employee privacy notices, validating
            statutory payroll outputs prior to disbursement, and revoking access
            promptly when personnel leave.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
          <h2 className="text-xl font-semibold text-[#071B2B] dark:text-[#f0f7f9]">
            3. Service &amp; Compliance Disclaimer
          </h2>
          <p>
            PeopleOS provides software tooling only and does not constitute legal,
            tax, or payroll compliance advice. Commercial SLA, jurisdiction, and
            data-processing addenda must be executed separately before production
            reliance.
          </p>
        </section>
      </div>
    </main>
  );
}
