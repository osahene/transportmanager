"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarClock, ChevronDown, LogOut, Menu, Monitor, Moon, Settings, ShieldAlert, Sun, TimerOff } from "lucide-react";
import Popover from "./Popover";
import ConnectionStatus from "./ConnectionStatus";
import { currentNavItem } from "./nav";
import { Avatar } from "../ui/Controls";
import { useTheme, type ThemePreference } from "@/app/lib/theme";
import { useBookings, useExpiringInsurance } from "@/app/lib/queries";
import { dueToday, overdueBookings } from "@/app/lib/bookingRules";
import { carOf } from "@/app/lib/types";
import { formatDate } from "@/app/lib/format";
import { useSession, useSignOut } from "@/app/lib/session";

function ThemeMenu() {
  const { preference, isDark, setPreference } = useTheme();
  const options: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];
  return (
    <Popover
      label="Theme"
      width="w-44"
      trigger={({ toggle, open }) => (
        <button type="button" onClick={toggle} aria-expanded={open} className="btn-icon" aria-label="Change theme" title="Theme">
          {isDark ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
        </button>
      )}
    >
      {(close) => (
        <div className="p-1.5" role="menu">
          {options.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={preference === value}
              onClick={() => {
                setPreference(value);
                close();
              }}
              className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm ${
                preference === value ? "bg-primary-soft text-primary-text" : "text-foreground hover:bg-surface-muted"
              }`}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}

function AlertsMenu() {
  const { data: bookings = [] } = useBookings();
  const { data: expiring = [] } = useExpiringInsurance();
  const rows = [
    ...overdueBookings(bookings).map((b) => ({
      key: `o-${b.id}`,
      icon: TimerOff,
      tone: "text-danger-text bg-danger-soft",
      title: `${carOf(b)?.make ?? "Car"} ${carOf(b)?.model ?? ""} is overdue`,
      sub: `${b.customer.first_name} ${b.customer.last_name} · due ${formatDate(b.end_date)}`,
      href: `/dashboard/bookings?open=${b.id}`,
    })),
    ...dueToday(bookings).map((b) => ({
      key: `d-${b.id}`,
      icon: CalendarClock,
      tone: "text-warning-text bg-warning-soft",
      title: `${carOf(b)?.make ?? "Car"} ${carOf(b)?.model ?? ""} due back today`,
      sub: `${b.customer.first_name} ${b.customer.last_name} · ${b.customer.phone}`,
      href: `/dashboard/bookings?open=${b.id}`,
    })),
    ...expiring.map((p) => ({
      key: `i-${p.id}`,
      icon: ShieldAlert,
      tone: "text-warning-text bg-warning-soft",
      title: `Insurance expires ${formatDate(p.endDate)}`,
      sub: `${p.provider} · policy ${p.policyNumber}`,
      href: `/dashboard/cars/${p.vehicleId}`,
    })),
  ];
  return (
    <Popover
      label="Alerts"
      width="w-80"
      trigger={({ toggle, open }) => (
        <button type="button" onClick={toggle} aria-expanded={open} className="btn-icon relative" aria-label={`Alerts (${rows.length})`} title="Alerts">
          <Bell className="size-[18px]" />
          {rows.length > 0 && (
            <span className="tabular absolute top-1 right-1 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] leading-4 font-semibold text-white">
              {rows.length > 9 ? "9+" : rows.length}
            </span>
          )}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold text-foreground">Needs attention</p>
            <span className="text-xs text-muted">{rows.length}</span>
          </div>
          {rows.length ? (
            <ul className="max-h-80 overflow-y-auto p-1.5">
              {rows.map(({ key, icon: Icon, tone, title, sub, href }) => (
                <li key={key}>
                  <Link href={href} onClick={close} className="flex items-start gap-3 rounded-lg px-2.5 py-2 hover:bg-surface-muted">
                    <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${tone}`}>
                      <Icon className="size-3.5" aria-hidden />
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className="block font-medium text-foreground">{title}</span>
                      <span className="block truncate text-xs text-muted">{sub}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-sm text-muted">You&apos;re all caught up.</p>
          )}
        </div>
      )}
    </Popover>
  );
}

function UserMenu() {
  const { user } = useSession();
  const signOut = useSignOut();
  const name = user?.full_name || "Account";
  return (
    <Popover
      label="Account"
      width="w-64"
      trigger={({ toggle, open }) => (
        <button type="button" onClick={toggle} aria-expanded={open} className="flex items-center gap-2 rounded-lg py-1 pr-1.5 pl-1 hover:bg-surface-muted" aria-label="Account menu">
          <Avatar name={name} size="sm" />
          <span className="hidden max-w-36 truncate text-sm font-medium text-foreground md:block">{name}</span>
          <ChevronDown className="hidden size-4 text-muted md:block" aria-hidden />
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center gap-3 border-b border-border px-4 py-3">
            <Avatar name={name} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{name}</p>
              <p className="truncate text-xs text-muted">{user?.staff?.role_display ?? "Staff"} · {user?.email}</p>
            </div>
          </div>
          <div className="p-1.5">
            <Link href="/dashboard/settings" onClick={close} className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground hover:bg-surface-muted">
              <Settings className="size-4 text-muted" aria-hidden /> Settings
            </Link>
            <button
              type="button"
              onClick={() => {
                close();
                void signOut();
              }}
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-danger-text hover:bg-danger-soft"
            >
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </div>
        </div>
      )}
    </Popover>
  );
}

export default function Topbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const pathname = usePathname() ?? "/dashboard";
  const page = currentNavItem(pathname);
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-md print:hidden">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button type="button" onClick={onOpenMobileNav} className="btn-icon -ml-1.5 lg:hidden" aria-label="Open navigation">
          <Menu className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{page.label}</p>
          <p className="hidden truncate text-xs text-muted sm:block">{page.description}</p>
        </div>
        <div className="flex items-center gap-1 sm:gap-1.5">
          <ConnectionStatus />
          <AlertsMenu />
          <ThemeMenu />
          <div className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
