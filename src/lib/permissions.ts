/**
 * PeopleOS Centralized Role & Permission Matrix (Deny by Default)
 *
 * Roles (ordered from least to most privileged):
 * - EMPLOYEE: self-service access only (own leave/attendance/timesheets/profile/notifications)
 * - DEPT_MANAGER: employee + team approvals for leave/timesheets/workflows/goals
 * - HR_MANAGER: manager + workforce, recruitment, holidays, documents, organization read
 * - HR_ADMIN: HR manager + payroll operations, employee lifecycle, organization writes, audit read
 * - ORG_ADMIN: tenant administrator + tenant settings, all HR/payroll/audit permissions
 * - SUPER_ADMIN: platform super-administrator
 */

export const ROLES = [
  "SUPER_ADMIN",
  "ORG_ADMIN",
  "HR_ADMIN",
  "HR_MANAGER",
  "DEPT_MANAGER",
  "EMPLOYEE",
] as const;

export type AppRole = (typeof ROLES)[number];

export type Permission =
  | "dashboard:read"
  | "employees:read"
  | "employees:write"
  | "employees:delete"
  | "organization:read"
  | "organization:write"
  | "leave:read:self"
  | "leave:read:all"
  | "leave:create"
  | "leave:approve"
  | "attendance:read:self"
  | "attendance:read:all"
  | "attendance:write:self"
  | "attendance:write:all"
  | "timesheets:read:self"
  | "timesheets:read:all"
  | "timesheets:create"
  | "timesheets:approve"
  | "holidays:read"
  | "holidays:write"
  | "payroll:read"
  | "payroll:manage"
  | "payroll:export"
  | "recruitment:read"
  | "recruitment:write"
  | "performance:read"
  | "performance:write"
  | "documents:read"
  | "documents:write"
  | "documents:delete"
  | "workflows:read:self"
  | "workflows:read:all"
  | "workflows:approve"
  | "notifications:read"
  | "notifications:write"
  | "audit:read"
  | "audit:export"
  | "settings:read"
  | "settings:write"
  | "self_service:use"
  | "copilot:use"
  | "privacy:export"
  | "tenant:switch";

const ROLE_PERMISSIONS: Record<AppRole, ReadonlySet<Permission>> = {
  EMPLOYEE: new Set<Permission>([
    "dashboard:read",
    "organization:read",
    "leave:read:self",
    "leave:create",
    "attendance:read:self",
    "attendance:write:self",
    "timesheets:read:self",
    "timesheets:create",
    "holidays:read",
    "performance:read",
    "documents:read",
    "workflows:read:self",
    "notifications:read",
    "self_service:use",
    "copilot:use",
    "privacy:export",
    "tenant:switch",
  ]),
  DEPT_MANAGER: new Set<Permission>([
    "dashboard:read",
    "employees:read",
    "organization:read",
    "leave:read:self",
    "leave:read:all",
    "leave:create",
    "leave:approve",
    "attendance:read:self",
    "attendance:read:all",
    "attendance:write:self",
    "timesheets:read:self",
    "timesheets:read:all",
    "timesheets:create",
    "timesheets:approve",
    "holidays:read",
    "recruitment:read",
    "performance:read",
    "performance:write",
    "documents:read",
    "workflows:read:self",
    "workflows:read:all",
    "workflows:approve",
    "notifications:read",
    "self_service:use",
    "copilot:use",
    "privacy:export",
    "tenant:switch",
  ]),
  HR_MANAGER: new Set<Permission>([
    "dashboard:read",
    "employees:read",
    "employees:write",
    "organization:read",
    "leave:read:self",
    "leave:read:all",
    "leave:create",
    "leave:approve",
    "attendance:read:self",
    "attendance:read:all",
    "attendance:write:self",
    "attendance:write:all",
    "timesheets:read:self",
    "timesheets:read:all",
    "timesheets:create",
    "timesheets:approve",
    "holidays:read",
    "holidays:write",
    "recruitment:read",
    "recruitment:write",
    "performance:read",
    "performance:write",
    "documents:read",
    "documents:write",
    "workflows:read:self",
    "workflows:read:all",
    "workflows:approve",
    "notifications:read",
    "notifications:write",
    "self_service:use",
    "copilot:use",
    "privacy:export",
    "tenant:switch",
  ]),
  HR_ADMIN: new Set<Permission>([
    "dashboard:read",
    "employees:read",
    "employees:write",
    "employees:delete",
    "organization:read",
    "organization:write",
    "leave:read:self",
    "leave:read:all",
    "leave:create",
    "leave:approve",
    "attendance:read:self",
    "attendance:read:all",
    "attendance:write:self",
    "attendance:write:all",
    "timesheets:read:self",
    "timesheets:read:all",
    "timesheets:create",
    "timesheets:approve",
    "holidays:read",
    "holidays:write",
    "payroll:read",
    "payroll:manage",
    "payroll:export",
    "recruitment:read",
    "recruitment:write",
    "performance:read",
    "performance:write",
    "documents:read",
    "documents:write",
    "documents:delete",
    "workflows:read:self",
    "workflows:read:all",
    "workflows:approve",
    "notifications:read",
    "notifications:write",
    "audit:read",
    "audit:export",
    "settings:read",
    "settings:write",
    "self_service:use",
    "copilot:use",
    "privacy:export",
    "tenant:switch",
  ]),
  ORG_ADMIN: new Set<Permission>([
    "dashboard:read",
    "employees:read",
    "employees:write",
    "employees:delete",
    "organization:read",
    "organization:write",
    "leave:read:self",
    "leave:read:all",
    "leave:create",
    "leave:approve",
    "attendance:read:self",
    "attendance:read:all",
    "attendance:write:self",
    "attendance:write:all",
    "timesheets:read:self",
    "timesheets:read:all",
    "timesheets:create",
    "timesheets:approve",
    "holidays:read",
    "holidays:write",
    "payroll:read",
    "payroll:manage",
    "payroll:export",
    "recruitment:read",
    "recruitment:write",
    "performance:read",
    "performance:write",
    "documents:read",
    "documents:write",
    "documents:delete",
    "workflows:read:self",
    "workflows:read:all",
    "workflows:approve",
    "notifications:read",
    "notifications:write",
    "audit:read",
    "audit:export",
    "settings:read",
    "settings:write",
    "self_service:use",
    "copilot:use",
    "privacy:export",
    "tenant:switch",
  ]),
  SUPER_ADMIN: new Set<Permission>([
    "dashboard:read",
    "employees:read",
    "employees:write",
    "employees:delete",
    "organization:read",
    "organization:write",
    "leave:read:self",
    "leave:read:all",
    "leave:create",
    "leave:approve",
    "attendance:read:self",
    "attendance:read:all",
    "attendance:write:self",
    "attendance:write:all",
    "timesheets:read:self",
    "timesheets:read:all",
    "timesheets:create",
    "timesheets:approve",
    "holidays:read",
    "holidays:write",
    "payroll:read",
    "payroll:manage",
    "payroll:export",
    "recruitment:read",
    "recruitment:write",
    "performance:read",
    "performance:write",
    "documents:read",
    "documents:write",
    "documents:delete",
    "workflows:read:self",
    "workflows:read:all",
    "workflows:approve",
    "notifications:read",
    "notifications:write",
    "audit:read",
    "audit:export",
    "settings:read",
    "settings:write",
    "self_service:use",
    "copilot:use",
    "privacy:export",
    "tenant:switch",
  ]),
};

export function normalizeRole(role: string | null | undefined): AppRole | null {
  if (!role) return null;
  const upper = role.toUpperCase() as AppRole;
  return ROLES.includes(upper) ? upper : null;
}

export function hasPermission(
  role: string | null | undefined,
  permission: Permission,
  isSuperAdmin = false
): boolean {
  if (isSuperAdmin) return true;
  const normalized = normalizeRole(role);
  if (!normalized) return false;
  return ROLE_PERMISSIONS[normalized].has(permission);
}

export function hasAnyRole(
  role: string | null | undefined,
  allowedRoles: readonly AppRole[],
  isSuperAdmin = false
): boolean {
  if (isSuperAdmin) return true;
  const normalized = normalizeRole(role);
  if (!normalized) return false;
  return allowedRoles.includes(normalized);
}

export const ROLE_GROUPS = {
  ADMIN_ONLY: ["SUPER_ADMIN", "ORG_ADMIN", "HR_ADMIN"] as const,
  HR_AND_ABOVE: ["SUPER_ADMIN", "ORG_ADMIN", "HR_ADMIN", "HR_MANAGER"] as const,
  MANAGER_AND_ABOVE: [
    "SUPER_ADMIN",
    "ORG_ADMIN",
    "HR_ADMIN",
    "HR_MANAGER",
    "DEPT_MANAGER",
  ] as const,
} as const;
