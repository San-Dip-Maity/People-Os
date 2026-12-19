"use client";

import * as React from "react";
import { Sidebar } from "./sidebar";
import { Header } from "./header";
import { X } from "lucide-react";

export interface AppShellMembership {
  tenantId: string;
  tenantName: string;
  role: string;
}

export interface AppShellUser {
  id: string;
  name: string;
  email: string;
  role: string;
  organization: string;
  activeTenantId?: string | null;
  memberships?: AppShellMembership[];
}

interface AppShellProps {
  children: React.ReactNode;
  user?: AppShellUser;
}

export function AppShell({ children, user }: AppShellProps) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);

  React.useEffect(() => {
    if (!mobileSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileSidebarOpen]);

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#071B2B] flex flex-col antialiased transition-colors">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#071B2B] focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>
      <div className="flex h-screen overflow-hidden">
        {/* Desktop Sidebar */}
        <div className="hidden lg:flex shrink-0">
          <Sidebar
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((prev) => !prev)}
          />
        </div>

        {/* Mobile Sidebar Overlay */}
        {mobileSidebarOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
          >
            <div
              className="fixed inset-0 bg-[#071B2B]/70 backdrop-blur-xs transition-opacity"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <div className="fixed inset-y-0 left-0 w-64 bg-[#071B2B] flex flex-col z-10 shadow-2xl border-r border-[#163854]">
              <div className="absolute top-4 right-3 z-10">
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  className="p-1.5 rounded-lg text-[#8ca3b5] hover:text-white hover:bg-[#0c263d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B9E4E8]"
                  aria-label="Close sidebar"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <Sidebar onItemClick={() => setMobileSidebarOpen(false)} />
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#fafafa] dark:bg-[#071B2B]">
          <Header
            onMenuToggle={() => setMobileSidebarOpen(true)}
            userName={user?.name}
            userEmail={user?.email}
            userRole={user?.role}
            activeOrgName={user?.organization}
            activeTenantId={user?.activeTenantId ?? undefined}
            memberships={user?.memberships}
          />
          <main id="main-content" className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
            <div className="max-w-7xl mx-auto w-full">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
