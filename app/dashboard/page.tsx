"use client";

import Link from "next/link";
import { CalendarCheck, CalendarClock, CarFront, KeyRound, Phone, Plus, ShieldAlert, TimerOff, Wrench } from "lucide-react";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import Panel from "../components/ui/Panel";
import EmptyState from "../components/ui/EmptyState";
import { StatusBadge } from "../components/ui/Badge";
import { Skeleton } from "../components/ui/Controls";
import { useBookings, useCars, useExpiringInsurance, useMaintenance } from "../lib/queries";
import { daysBetween, dueToday, ON_RENT, overdueBookings, pickupsToday, todayISO } from "../lib/bookingRules";
import { carOf, type Booking } from "../lib/types";
import { formatDate, formatMoney } from "../lib/format";
import { useSession } from "../lib/session";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function TripRow({ b, tag, tone }: { b: Booking; tag: string; tone: string }) {
  const car = carOf(b);
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <Link href={`/dashboard/bookings?open=${b.id}`} className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {car ? `${car.make} ${car.model}` : "Vehicle"} <span className="font-normal text-muted">· {car?.license_plate}</span>
        </p>
        <p className="truncate text-xs text-muted">
          {b.customer.first_name} {b.customer.last_name} · {formatDate(b.start_date, { day: "numeric", month: "short" })} –{" "}
          {formatDate(b.end_date, { day: "numeric", month: "short" })}
        </p>
      </Link>
      <span className={`shrink-0 text-xs font-medium ${tone}`}>{tag}</span>
      <a href={`tel:${b.customer.phone}`} className="btn-icon size-8" aria-label={`Call ${b.customer.first_name}`}>
        <Phone className="size-4" />
      </a>
    </li>
  );
}

export default function TodayPage() {
  const { user } = useSession();
  const { data: bookings, isLoading: lb } = useBookings();
  const { data: cars, isLoading: lc } = useCars();
  const { data: maintenance = [] } = useMaintenance();
  const { data: expiring = [] } = useExpiringInsurance();
  const loading = (lb && !bookings) || (lc && !cars);

  const all = bookings ?? [];
  const fleet = (cars ?? []).filter((c) => c.status !== "retired");
  const overdue = overdueBookings(all);
  const returns = dueToday(all);
  const pickups = pickupsToday(all);
  const onRent = all.filter((b) => ON_RENT.includes(b.status));
  const openMaintenance = maintenance.filter((m) => ["scheduled", "in_progress", "delayed"].includes(m.status));
  const late = openMaintenance.filter((m) => m.estimated_end_date < todayISO());
  const available = fleet.filter((c) => c.status === "available");
  const createdToday = all.filter((b) => b.created_at.slice(0, 10) === todayISO());

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting()}${user?.first_name ? `, ${user.first_name}` : ""}`}
        description={`Here's the rental desk for ${formatDate(new Date(), { weekday: "long", day: "numeric", month: "long" })}.`}
        actions={
          <Link href="/dashboard/bookings/new" className="btn btn-primary">
            <Plus className="size-4" /> New booking
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Available cars" value={available.length} icon={CarFront} tone="success" hint={`of ${fleet.length} in the fleet`} loading={loading} href="/dashboard/cars" />
        <StatCard label="Out on rent" value={onRent.length} icon={KeyRound} tone="primary" hint={`${createdToday.length} booked today`} loading={loading} href="/dashboard/bookings" />
        <StatCard
          label="Overdue returns"
          value={overdue.length}
          icon={TimerOff}
          tone={overdue.length ? "danger" : "neutral"}
          hint={overdue.length ? "Call these customers" : "None - great"}
          loading={loading}
          href="/dashboard/bookings"
        />
        <StatCard
          label="In maintenance"
          value={openMaintenance.length}
          icon={Wrench}
          tone={late.length ? "warning" : "neutral"}
          hint={late.length ? `${late.length} past the estimated date` : "On schedule"}
          loading={loading}
          href="/dashboard/maintenance"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel title="Returns" description="Overdue and due back today" bodyClassName="" className="xl:col-span-2">
          {loading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : overdue.length + returns.length === 0 ? (
            <EmptyState compact icon={CalendarClock} title="No returns due" description="Nothing is overdue or due back today." />
          ) : (
            <ul className="divide-y divide-border">
              {overdue.map((b) => (
                <TripRow key={b.id} b={b} tag={`${daysBetween(b.end_date, todayISO())}d overdue`} tone="text-danger-text" />
              ))}
              {returns.map((b) => (
                <TripRow key={b.id} b={b} tag="Due by 8:00 AM" tone="text-warning-text" />
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Pickups today" bodyClassName="">
          {loading ? (
            <div className="p-5">
              <Skeleton className="h-10" />
            </div>
          ) : pickups.length === 0 ? (
            <EmptyState compact icon={CalendarCheck} title="No pickups today" />
          ) : (
            <ul className="divide-y divide-border">
              {pickups.map((b) => (
                <TripRow key={b.id} b={b} tag={b.status === "reserved" ? "Reserved" : "Picked up"} tone="text-primary-text" />
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel title="Latest bookings" bodyClassName="" className="xl:col-span-2" actions={<Link href="/dashboard/bookings" className="text-xs font-medium text-primary-text hover:underline">All bookings</Link>}>
          {!all.length ? (
            <EmptyState compact title={loading ? "Loading…" : "No bookings yet"} />
          ) : (
            <ul className="divide-y divide-border">
              {all.slice(0, 6).map((b) => {
                const car = carOf(b);
                return (
                  <li key={b.id}>
                    <Link href={`/dashboard/bookings?open=${b.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-muted/60 sm:px-5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {b.customer.first_name} {b.customer.last_name}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {car?.make} {car?.model} · {formatDate(b.start_date, { day: "numeric", month: "short" })} – {formatDate(b.end_date, { day: "numeric", month: "short" })}
                        </p>
                      </div>
                      <p className="tabular hidden text-sm font-medium text-foreground sm:block">{formatMoney(b.total_amount)}</p>
                      <StatusBadge status={b.status} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Insurance expiring" description="Next 30 days" bodyClassName="">
          {expiring.length === 0 ? (
            <EmptyState compact icon={ShieldAlert} title="Nothing expiring soon" />
          ) : (
            <ul className="divide-y divide-border">
              {expiring.map((p) => {
                const car = cars?.find((c) => c.id === p.vehicleId);
                return (
                  <li key={p.id}>
                    <Link href={`/dashboard/cars/${p.vehicleId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-muted/60 sm:px-5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{car ? `${car.make} ${car.model}` : p.provider}</p>
                        <p className="truncate text-xs text-muted">
                          {p.provider} · #{p.policyNumber}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-warning-text">{formatDate(p.endDate, { day: "numeric", month: "short" })}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
