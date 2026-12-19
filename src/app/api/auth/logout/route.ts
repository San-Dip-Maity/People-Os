import { NextResponse } from "next/server";
import { destroySession, getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyCsrf, writeAuditLog } from "@/lib/api-guard";

export async function POST(req: Request) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  try {
    const session = await getCurrentSession().catch(() => null);
    if (session) {
      await writeAuditLog(prisma, {
        tenantId: session.activeTenantId,
        actorId: session.userId,
        action: "LOGOUT",
        resource: "Session",
        resourceId: session.id,
        req,
      }).catch(() => {});
    }

    await destroySession();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Logout Error:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
