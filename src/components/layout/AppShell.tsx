"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Compass,
  Send,
  UserCircle,
  LogOut,
  Menu,
  X,
  PanelLeft,
  PanelLeftClose,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface AppShellProps {
  user: {
    name: string;
    email: string;
    profileCompletion: number;
  };
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/startups", label: "Discover Startups", icon: Compass },
  { href: "/outreach", label: "Outreach Tracker", icon: Send },
  { href: "/profile", label: "Profile & Resume", icon: UserCircle },
];

const SIDEBAR_STORAGE_KEY = "foundly.sidebar.collapsed";
const SIDEBAR_EVENT = "foundly-sidebar-toggle";

function subscribeSidebar(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SIDEBAR_EVENT, callback);
  };
}

function getSidebarSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    getSidebarServerSnapshot
  );

  function toggleCollapsed() {
    try {
      const next = !collapsed;
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(SIDEBAR_EVENT));
    } catch {
      // Ignore storage errors cleanly
    }
  }

  // Close mobile drawer on Escape and lock background scroll while open
  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMobileOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success("Signed out");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Could not sign out");
    } finally {
      setLoggingOut(false);
    }
  }

  function renderSidebarContent(isCollapsed: boolean, isMobile = false) {
    return (
      <div className="flex h-full flex-col justify-between bg-[#faf9f6]">
        <div>
          <div
            className={cn(
              "flex h-14 items-center border-b border-neutral-200 transition-[padding] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
              isCollapsed ? "justify-between px-2.5" : "justify-between px-4"
            )}
          >
            <Link
              href="/dashboard"
              className="flex min-w-0 items-center gap-2.5"
              title="Foundly"
              onClick={() => isMobile && setMobileOpen(false)}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-neutral-950 text-[11px] font-semibold text-white">
                F
              </span>
              {!isCollapsed && (
                <>
                  <span className="truncate font-serif text-lg tracking-tight text-neutral-950">
                    Foundly
                  </span>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-400">
                    IN
                  </span>
                </>
              )}
            </Link>

            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-sm p-1 text-neutral-500 transition-colors duration-150 hover:bg-neutral-200/60 hover:text-neutral-950"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-expanded={!isCollapsed}
                title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-neutral-500 transition-colors duration-150 hover:bg-neutral-200/60 hover:text-neutral-950 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-900 cursor-pointer"
              >
                {isCollapsed ? (
                  <PanelLeft className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            )}
          </div>

          <nav className={cn("space-y-0.5 py-4", isCollapsed ? "px-2" : "px-3")} aria-label="Primary">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => isMobile && setMobileOpen(false)}
                  aria-label={isCollapsed ? item.label : undefined}
                  title={isCollapsed ? item.label : undefined}
                  className={cn(
                    "group/nav relative flex items-center rounded-sm py-2 text-[13px] transition-[background-color,color,padding] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-900",
                    isCollapsed ? "justify-center px-0" : "gap-2.5 px-2.5",
                    active
                      ? "bg-neutral-200/65 font-medium text-neutral-950"
                      : "text-neutral-600 hover:bg-neutral-200/40 hover:text-neutral-950"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-neutral-950 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
                      active ? "opacity-100 scale-y-100" : "opacity-0 scale-y-50"
                    )}
                  />
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors duration-180 ease-[cubic-bezier(0.22,1,0.36,1)]",
                      active
                        ? "text-neutral-950"
                        : "text-neutral-400 group-hover/nav:text-neutral-700"
                    )}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}

                  {isCollapsed && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-sm border border-neutral-200 bg-neutral-950 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity duration-150 group-hover/nav:opacity-100 group-focus-visible/nav:opacity-100"
                    >
                      {item.label}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className={cn("border-t border-neutral-200 py-3.5", isCollapsed ? "px-2" : "px-4")}>
          <div
            className={cn(
              "flex items-center gap-2",
              isCollapsed ? "justify-center" : "justify-between"
            )}
          >
            {!isCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-neutral-900">{user.name}</p>
                <p className="truncate text-[11px] text-neutral-500">{user.email}</p>
              </div>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              disabled={loggingOut}
              title="Sign out"
              aria-label="Sign out"
              className="group/logout relative h-8 w-8 shrink-0 text-neutral-500 hover:text-neutral-950"
            >
              <LogOut className="h-3.5 w-3.5" />
              {isCollapsed && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-sm border border-neutral-200 bg-neutral-950 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity duration-150 group-hover/logout:opacity-100 group-focus-visible/logout:opacity-100"
                >
                  Sign out
                </span>
              )}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full bg-white">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 border-r border-neutral-200 bg-[#faf9f6] transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] lg:block",
          collapsed ? "w-[76px]" : "w-60"
        )}
      >
        <div className="sticky top-0 flex h-screen flex-col">
          {renderSidebarContent(collapsed, false)}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            className="motion-fade fixed inset-0 bg-neutral-950/25"
            onClick={() => setMobileOpen(false)}
          />
          <div className="motion-fade relative z-10 flex h-full w-64 flex-col overflow-y-auto border-r border-neutral-200 bg-[#faf9f6]">
            {renderSidebarContent(false, true)}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col bg-white">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-neutral-200 bg-white px-4 lg:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-sm bg-neutral-950 text-[11px] font-semibold text-white">
              F
            </span>
            <span className="font-serif text-lg tracking-tight text-neutral-950">Foundly</span>
          </Link>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            aria-expanded={mobileOpen}
            className="h-8 w-8"
          >
            <Menu className="h-4 w-4" />
          </Button>
        </header>

        <main className="w-full min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 xl:px-12">
          {children}
        </main>
      </div>
    </div>
  );
}
