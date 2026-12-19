import * as React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { AppShell } from "@/components/layout/app-shell";

export const instant = false;

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSession();

  if (!session) {
    // Route through GET-safe cookie clearer to break stale-cookie <-> middleware redirect loops
    redirect("/api/auth/clear-session");
  }

  const activeMembership = session.activeMembership;
  const currentUser = {
    id: session.user.id,
    name: `${session.user.firstName} ${session.user.lastName}`.trim(),
    email: session.user.email,
    role:
      activeMembership?.role ||
      (session.user.isSuperAdmin ? "SUPER_ADMIN" : "EMPLOYEE"),
    organization: activeMembership?.tenant?.name || "PeopleOS Organization",
    activeTenantId: activeMembership?.tenantId || null,
    memberships: session.user.memberships.map((m) => ({
      tenantId: m.tenantId,
      tenantName: m.tenant.name,
      role: m.role,
    })),
  };

  return <AppShell user={currentUser}>{children}</AppShell>;
}
