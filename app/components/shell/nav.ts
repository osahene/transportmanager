import { CalendarDays, Car, LayoutDashboard, Settings, UserCog, Users, Wrench, type LucideIcon } from "lucide-react";

export type NavItem = { label: string; href: string; icon: LucideIcon; description: string };

export const navGroups: { label: string; items: NavItem[] }[] = [
  { label: "Overview", items: [{ label: "Today", href: "/dashboard", icon: LayoutDashboard, description: "Pickups, returns and what needs attention" }] },
  {
    label: "Rentals",
    items: [
      { label: "Bookings", href: "/dashboard/bookings", icon: CalendarDays, description: "Create bookings, returns, extensions and receipts" },
      { label: "Customers", href: "/dashboard/customers", icon: Users, description: "Renters, guarantors and messages" },
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Fleet", href: "/dashboard/cars", icon: Car, description: "Vehicles, status and events" },
      { label: "Maintenance", href: "/dashboard/maintenance", icon: Wrench, description: "Servicing, repairs and insurance" },
      { label: "Staff & payroll", href: "/dashboard/staff", icon: UserCog, description: "Drivers, team and salary payments" },
    ],
  },
];

export const settingsItem: NavItem = { label: "Settings", href: "/dashboard/settings", icon: Settings, description: "Appearance, offline data and account" };
export const allNavItems = [...navGroups.flatMap((g) => g.items), settingsItem];

export function isActivePath(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function currentNavItem(pathname: string) {
  if (pathname.startsWith("/dashboard/bookings/new")) return { ...allNavItems[1], label: "New booking", description: "Customer, vehicle, dates and payment" };
  return [...allNavItems].reverse().find((i) => isActivePath(pathname, i.href)) ?? allNavItems[0];
}
