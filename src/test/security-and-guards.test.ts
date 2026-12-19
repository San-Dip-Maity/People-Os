import { describe, it, expect, vi, beforeEach } from "vitest";
import { z } from "zod";
import { hasPermission, hasAnyRole, ROLE_GROUPS } from "@/lib/permissions";
import { sanitizeReturnUrl, sanitizeSafeLink, escapeCsvCell, buildCsv } from "@/lib/url-safety";
import { checkRateLimit, resetRateLimitsForTest } from "@/lib/rate-limit";
import {
  verifyCsrf,
  parseJsonBody,
  getPaginationParams,
  mapPrismaError,
} from "@/lib/api-guard";
import { hashToken } from "@/lib/auth";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const RECORD_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "33333333-3333-4333-8333-333333333333";

const mockSession = vi.hoisted(() => ({
  current: {
    id: "sess-1",
    userId: "33333333-3333-4333-8333-333333333333",
    expiresAt: new Date(Date.now() + 3600_000),
    activeTenantId: "11111111-1111-4111-8111-111111111111",
    activeMembership: {
      id: "mem-1",
      tenantId: "11111111-1111-4111-8111-111111111111",
      role: "ORG_ADMIN",
      tenant: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Tenant A",
        slug: "tenant-a",
        isActive: true,
      },
    },
    user: {
      id: "33333333-3333-4333-8333-333333333333",
      email: "user@tenant-a.example",
      firstName: "Test",
      lastName: "Admin",
      isSuperAdmin: false,
      isActive: true,
      avatarUrl: null,
      memberships: [],
    },
  } as unknown,
}));

const mockPrisma = vi.hoisted(() => ({
  $transaction: vi.fn(),
  documentRecord: { deleteMany: vi.fn() },
  notification: { updateMany: vi.fn(), findFirst: vi.fn() },
  goalOKR: { updateMany: vi.fn(), findFirst: vi.fn() },
  jobRequisition: { updateMany: vi.fn(), findFirst: vi.fn() },
  timesheet: { findFirst: vi.fn(), updateMany: vi.fn() },
  auditLog: { create: vi.fn() },
  payrollRun: { findFirst: vi.fn() },
}));

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    getCurrentSession: vi.fn(async () => mockSession.current),
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

describe("RBAC Permissions Matrix (deny by default)", () => {
  it("denies unknown/missing roles for all sensitive permissions", () => {
    expect(hasPermission(null, "payroll:read")).toBe(false);
    expect(hasPermission("UNKNOWN_ROLE", "employees:write")).toBe(false);
    expect(hasPermission("", "audit:read")).toBe(false);
  });

  it("restricts EMPLOYEE from admin/manager/payroll/audit permissions", () => {
    expect(hasPermission("EMPLOYEE", "payroll:read")).toBe(false);
    expect(hasPermission("EMPLOYEE", "payroll:manage")).toBe(false);
    expect(hasPermission("EMPLOYEE", "audit:read")).toBe(false);
    expect(hasPermission("EMPLOYEE", "employees:write")).toBe(false);
    expect(hasPermission("EMPLOYEE", "leave:approve")).toBe(false);
    expect(hasPermission("EMPLOYEE", "workflows:approve")).toBe(false);
    expect(hasPermission("EMPLOYEE", "settings:write")).toBe(false);
    // Allowed self-service permissions
    expect(hasPermission("EMPLOYEE", "leave:create")).toBe(true);
    expect(hasPermission("EMPLOYEE", "leave:read:self")).toBe(true);
    expect(hasPermission("EMPLOYEE", "privacy:export")).toBe(true);
  });

  it("allows HR_ADMIN / ORG_ADMIN / SUPER_ADMIN required permissions", () => {
    expect(hasAnyRole("HR_ADMIN", ROLE_GROUPS.ADMIN_ONLY)).toBe(true);
    expect(hasPermission("ORG_ADMIN", "payroll:manage")).toBe(true);
    expect(hasPermission("ORG_ADMIN", "audit:export")).toBe(true);
    expect(hasPermission("EMPLOYEE", "payroll:read", true)).toBe(true);
  });
});

describe("URL, Redirect, and CSV Safety", () => {
  it("sanitizes returnUrl against open redirects", () => {
    expect(sanitizeReturnUrl("/employees")).toBe("/employees");
    expect(sanitizeReturnUrl("/leave?tab=pending")).toBe("/leave?tab=pending");
    expect(sanitizeReturnUrl("https://evil.example")).toBe("/dashboard");
    expect(sanitizeReturnUrl("//evil.example")).toBe("/dashboard");
    expect(sanitizeReturnUrl("/\\evil.example")).toBe("/dashboard");
    expect(sanitizeReturnUrl(null)).toBe("/dashboard");
  });

  it("blocks dangerous schemes in notification/document links", () => {
    expect(sanitizeSafeLink("/leave")).toBe("/leave");
    expect(sanitizeSafeLink("https://docs.example.com/policy")).toBe(
      "https://docs.example.com/policy"
    );
    expect(sanitizeSafeLink("javascript:alert(1)")).toBeNull();
    expect(sanitizeSafeLink("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeSafeLink("http://insecure.example")).toBeNull();
    expect(sanitizeSafeLink("//evil.example")).toBeNull();
  });

  it("escapes CSV formula injection", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-5")).toBe("'-5");
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(escapeCsvCell('a,"b"')).toBe('"a,""b"""');
    const csv = buildCsv(["Col"], [["=1+1"]]);
    expect(csv).toBe("Col\r\n'=1+1\r\n");
  });
});

describe("Security Guards (CSRF, Rate Limit, JSON, Tokens, Pagination)", () => {
  beforeEach(() => {
    resetRateLimitsForTest();
  });

  it("hashes tokens deterministically with SHA-256 (64 hex chars)", () => {
    const hash = hashToken("sample-raw-token");
    expect(hash).toHaveLength(64);
    expect(hash).not.toBe("sample-raw-token");
    expect(hash).toBe(hashToken("sample-raw-token"));
  });

  it("blocks cross-origin and cross-site mutations in verifyCsrf", () => {
    const crossSite = new Request("https://app.example.com/api/employees", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(verifyCsrf(crossSite)?.status).toBe(403);

    const crossOrigin = new Request("https://app.example.com/api/employees", {
      method: "POST",
      headers: { host: "app.example.com", origin: "https://attacker.example" },
    });
    expect(verifyCsrf(crossOrigin)?.status).toBe(403);

    const nullOrigin = new Request("https://app.example.com/api/employees", {
      method: "POST",
      headers: { host: "app.example.com", origin: "null" },
    });
    expect(verifyCsrf(nullOrigin)?.status).toBe(403);

    const sameOrigin = new Request("https://app.example.com/api/employees", {
      method: "POST",
      headers: {
        host: "app.example.com",
        origin: "https://app.example.com",
        "sec-fetch-site": "same-origin",
      },
    });
    expect(verifyCsrf(sameOrigin)).toBeNull();
  });

  it("enforces sliding-window rate limits", () => {
    expect(checkRateLimit("k1", 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit("k1", 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit("k1", 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("returns 400 on malformed JSON instead of throwing 500", async () => {
    const req = new Request("https://app.example.com/api/test", {
      method: "POST",
      body: "{bad json",
    });
    const parsed = await parseJsonBody(req, z.object({ name: z.string() }));
    expect(parsed.error?.status).toBe(400);
  });

  it("clamps pagination bounds safely", () => {
    expect(getPaginationParams(new URLSearchParams("limit=9999&page=2"))).toEqual({
      take: 100,
      skip: 100,
    });
    expect(getPaginationParams(new URLSearchParams("limit=-5&page=0"))).toEqual({
      take: 50,
      skip: 0,
    });
  });

  it("maps Prisma P2002 to 409 and P2025 to 404", () => {
    expect(mapPrismaError({ code: "P2002" }).status).toBe(409);
    expect(mapPrismaError({ code: "P2025" }).status).toBe(404);
  });
});

describe("Cross-Tenant IDOR & Audit Forgery Regression Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: typeof mockPrisma) => unknown) =>
      fn(mockPrisma)
    );
    (mockSession.current as { activeMembership: { role: string } }).activeMembership.role =
      "ORG_ADMIN";
  });

  it("DELETE /api/documents scopes by tenantId and returns 404 on foreign ID", async () => {
    mockPrisma.documentRecord.deleteMany.mockResolvedValueOnce({ count: 0 });
    const { DELETE } = await import("@/app/api/documents/route");
    const res = await DELETE(
      new Request(`http://localhost:3000/api/documents?id=${RECORD_B}`, {
        method: "DELETE",
      })
    );
    expect(res.status).toBe(404);
    expect(mockPrisma.documentRecord.deleteMany).toHaveBeenCalledWith({
      where: { id: RECORD_B, tenantId: TENANT_A },
    });
  });

  it("PATCH /api/notifications scopes by tenantId + user ownership and returns 404", async () => {
    mockPrisma.notification.updateMany.mockResolvedValueOnce({ count: 0 });
    const { PATCH } = await import("@/app/api/notifications/route");
    const res = await PATCH(
      new Request("http://localhost:3000/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: RECORD_B }),
      })
    );
    expect(res.status).toBe(404);
    expect(mockPrisma.notification.updateMany).toHaveBeenCalledWith({
      where: {
        id: RECORD_B,
        tenantId: TENANT_A,
        OR: [{ userId: null }, { userId: USER_A }],
      },
      data: { isRead: true },
    });
  });

  it("PATCH /api/performance scopes by tenantId and returns 404 on foreign ID", async () => {
    mockPrisma.goalOKR.updateMany.mockResolvedValueOnce({ count: 0 });
    const { PATCH } = await import("@/app/api/performance/route");
    const res = await PATCH(
      new Request("http://localhost:3000/api/performance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: RECORD_B, progress: 100 }),
      })
    );
    expect(res.status).toBe(404);
    expect(mockPrisma.goalOKR.updateMany).toHaveBeenCalledWith({
      where: { id: RECORD_B, tenantId: TENANT_A },
      data: { progress: 100 },
    });
  });

  it("PATCH /api/recruitment scopes by tenantId and returns 404 on foreign ID", async () => {
    mockPrisma.jobRequisition.updateMany.mockResolvedValueOnce({ count: 0 });
    const { PATCH } = await import("@/app/api/recruitment/route");
    const res = await PATCH(
      new Request("http://localhost:3000/api/recruitment", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: RECORD_B, status: "CLOSED" }),
      })
    );
    expect(res.status).toBe(404);
    expect(mockPrisma.jobRequisition.updateMany).toHaveBeenCalledWith({
      where: { id: RECORD_B, tenantId: TENANT_A },
      data: { status: "CLOSED" },
    });
  });

  it("PATCH /api/timesheets scopes by tenantId and returns 404 on foreign ID", async () => {
    mockPrisma.timesheet.findFirst.mockResolvedValueOnce(null);
    const { PATCH } = await import("@/app/api/timesheets/route");
    const res = await PATCH(
      new Request("http://localhost:3000/api/timesheets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: RECORD_B, decision: "APPROVED" }),
      })
    );
    expect(res.status).toBe(404);
    expect(mockPrisma.timesheet.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: RECORD_B, tenantId: TENANT_A } })
    );
  });

  it("POST /api/audit rejects direct client audit forgery with 405", async () => {
    const { POST } = await import("@/app/api/audit/route");
    const res = await POST();
    expect(res.status).toBe(405);
  });

  it("GET /api/payroll denies EMPLOYEE role with 403", async () => {
    (mockSession.current as { activeMembership: { role: string } }).activeMembership.role =
      "EMPLOYEE";
    const { GET } = await import("@/app/api/payroll/route");
    const res = await GET(new Request("http://localhost:3000/api/payroll"));
    expect(res.status).toBe(403);
  });
});
