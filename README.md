# PeopleOS

A multi-tenant HR platform. Several organizations share one deployment, and each sees only its own employees, attendance, leave, payroll and approvals.

[![CI](https://github.com/San-Dip-Maity/People-Os/actions/workflows/ci.yml/badge.svg)](https://github.com/San-Dip-Maity/People-Os/actions/workflows/ci.yml)

**[Live app](https://people-os-opal.vercel.app)**: create an organization to look around. Please use made-up data.

![PeopleOS dashboard](public/screenshots/dashboard-light.png)

## What it does

| Area | Features |
| --- | --- |
| People | Employee records and lifecycle events, legal entities, locations, departments, self-service |
| Time | Clock in and out, correction requests, leave, holidays, timesheets |
| Pay and hiring | Payroll runs with CSV export, job openings, candidate pipeline, goals |
| Control | Approval queue, notifications, audit log with CSV export, personal data export |

The Copilot is rule-based. It answers from live record counts and does not call an external AI model.

## Design decisions

- **The tenant comes from the session, never from the request.** Every query is scoped with it, so changing an ID in a URL or body does not reach another organization's data. See [`src/lib/api-guard.ts`](src/lib/api-guard.ts).
- **Access is denied by default.** Six roles map to explicit permissions in [`src/lib/permissions.ts`](src/lib/permissions.ts), and each API route names the permission it needs.
- **One approval queue.** Leave, attendance corrections and timesheets create workflow items. A decision updates the item and its source record in one transaction.
- **Sessions can be revoked.** The browser holds a random token and the database holds only its SHA-256 hash.
- **Money is stored as `Decimal(18,4)`,** not floating point.

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Prisma 6, PostgreSQL, Zod, Vitest, Playwright, GitHub Actions.

## Run it locally

You need Node.js 22 and a PostgreSQL database.

```bash
npm ci
cp .env.example .env        # set DATABASE_URL
npx prisma migrate deploy
npm run dev
```

Open http://localhost:3000 and create an organization.

## Checks

```bash
npm run lint
npx tsc --noEmit
npm test
npm run test:e2e
```

Database tests are skipped unless `RUN_DB_INTEGRATION_TESTS=1` is set and `DATABASE_URL` points to a seeded, disposable database.

## Known limits

- Documents are stored as metadata only. File upload needs object storage, which is not connected.
- Rate limits are kept in memory, so they apply per server instance.
- Password reset has no email provider connected.
