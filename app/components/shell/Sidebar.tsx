"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Plus, X } from "lucide-react";
import { navGroups, settingsItem, isActivePath, type NavItem } from "./nav";
import { useBookings } from "@/app/lib/queries";
import { overdueBookings } from "@/app/lib/bookingRules";

type SidebarProps = {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
};

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5" aria-label="YOS Transport home">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-[11px] font-extrabold tracking-tight text-primary-foreground">
        YOS
      </span>
      {!collapsed && (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-semibold text-foreground">YOS Rentals</span>
          <span className="block truncate text-xs text-muted">Transport manager</span>
        </span>
      )}
    </Link>
  );
}

function NavLink({
  item,
  collapsed,
  active,
  badge,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  active: boolean;
  badge?: number;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={collapsed ? item.label : undefined}
      className={`group relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
        collapsed ? "justify-center" : ""
      } ${active ? "bg-primary-soft text-primary-text" : "text-muted hover:bg-surface-muted hover:text-foreground"}`}
    >
      <Icon className="size-[18px] shrink-0" aria-hidden />
      {!collapsed && <span className="truncate">{item.label}</span>}
      {!!badge && (
        <span
          className={`tabular rounded-full bg-danger px-1.5 text-[11px] leading-[18px] font-semibold text-white ${
            collapsed ? "absolute -top-0.5 -right-0.5" : "ml-auto"
          }`}
          aria-label={`${badge} need attention`}
        >
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </Link>
  );
}

function SidebarContent({
  collapsed,
  onNavigate,
  footer,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
  footer?: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/dashboard";
  const { data: bookings } = useBookings();
  const badges: Record<string, number | undefined> = {
    "/dashboard/bookings": bookings ? overdueBookings(bookings).length : undefined,
  };

  return (
    <>
      <div className="px-3 pt-4">
        <Link
          href="/dashboard/bookings/new"
          onClick={onNavigate}
          title={collapsed ? "New booking" : undefined}
          className={`btn btn-primary w-full ${collapsed ? "px-0" : ""}`}
        >
          <Plus className="size-4" aria-hidden />
          {!collapsed && "New booking"}
        </Link>
      </div>
      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.label}>
            {!collapsed ? (
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-muted/80 uppercase">{group.label}</p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-border" aria-hidden />
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  collapsed={collapsed}
                  active={isActivePath(pathname, item.href)}
                  badge={badges[item.href]}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="space-y-1 border-t border-border px-3 py-3">
        <NavLink
          item={settingsItem}
          collapsed={collapsed}
          active={isActivePath(pathname, settingsItem.href)}
          onNavigate={onNavigate}
        />
        {footer}
      </div>
    </>
  );
}

export default function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  return (
    <>
      {/* Desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border bg-sidebar transition-[width] duration-200 lg:flex ${
          collapsed ? "w-[72px]" : "w-64"
        }`}
      >
        <div className={`flex h-16 items-center border-b border-border px-4 ${collapsed ? "justify-center" : ""}`}>
          <Brand collapsed={collapsed} />
        </div>
        <SidebarContent
          collapsed={collapsed}
          footer={
            <button
              type="button"
              onClick={onToggleCollapsed}
              className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground ${
                collapsed ? "justify-center" : ""
              }`}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : undefined}
            >
              {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
              {!collapsed && "Collapse"}
            </button>
          }
        />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="animate-fade-in absolute inset-0 bg-slate-950/50" onClick={onCloseMobile} aria-hidden />
          <aside className="animate-slide-in-left relative flex h-full w-72 max-w-[85vw] flex-col bg-sidebar shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <Brand collapsed={false} />
              <button type="button" onClick={onCloseMobile} className="btn-icon" aria-label="Close navigation">
                <X className="size-5" />
              </button>
            </div>
            <SidebarContent collapsed={false} onNavigate={onCloseMobile} />
          </aside>
        </div>
      )}
    </>
  );
}
