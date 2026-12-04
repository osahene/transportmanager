"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, CarFront, Fuel, Gauge, Users } from "lucide-react";
import AlertList from "@/app/components/cars/AlertList";
import PageHeader from "@/app/components/ui/PageHeader";
import Panel from "@/app/components/ui/Panel";
import EmptyState, { ErrorState } from "@/app/components/ui/EmptyState";
import { StatusBadge } from "@/app/components/ui/Badge";
import { SearchInput, Segmented, Skeleton } from "@/app/components/ui/Controls";
import { useBookings, useCars, useFleetAlerts } from "@/app/lib/queries";
import { ON_RENT } from "@/app/lib/bookingRules";
import { carOf, type CarStatus } from "@/app/lib/types";
import { formatDate, titleCase } from "@/app/lib/format";

type Filter = "all" | "available" | "out" | "maintenance" | "retired";
const OUT: CarStatus[] = ["rented", "reserved", "extended_booking"];

export default function FleetPage() {
  const { data: cars = [], isLoading, error, refetch } = useCars();
  const { data: bookings = [] } = useBookings();
  const { data: alerts = [] } = useFleetAlerts();
  const [showAlerts, setShowAlerts] = useState(false);

  // Alerts per car: count, and whether any is urgent.
  const alertsByCar = useMemo(() => {
    const map = new Map<string, { n: number; danger: boolean }>();
    for (const a of alerts) {
      const cur = map.get(a.car_id) ?? { n: 0, danger: false };
      map.set(a.car_id, { n: cur.n + 1, danger: cur.danger || a.level === "danger" });
    }
    return map;
  }, [alerts]);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");

  // Which booking each car is currently out on (for "back on" dates).
  const currentTrip = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of bookings) {
      const car = carOf(b);
      const id = car?.id ?? (typeof b.car === "string" ? b.car : "");
      if (id && (ON_RENT.includes(b.status) || b.status === "reserved") && !map.has(id)) map.set(id, b.end_date);
    }
    return map;
  }, [bookings]);

  const inFilter = (s: CarStatus, f: Filter) =>
    f === "all" ? s !== "retired" : f === "out" ? OUT.includes(s) : s === f;

  const rows = cars.filter((c) => {
    if (!inFilter(c.status, filter)) return false;
    const q = search.trim().toLowerCase();
    return !q || `${c.make} ${c.model} ${c.year} ${c.license_plate} ${c.color}`.toLowerCase().includes(q);
  });
  const count = (f: Filter) => cars.filter((c) => inFilter(c.status, f)).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Fleet" description="Every car, where it is and when it is back. Open one to change its status or log maintenance, insurance or an accident." />

      {alerts.length > 0 && (
        <Panel
          title={`Needs attention (${alerts.length})`}
          description="Insurance, roadworthy, servicing, late returns and open incidents"
          bodyClassName=""
          actions={
            alerts.length > 5 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAlerts((v) => !v)}>
                {showAlerts ? "Show fewer" : "Show all"}
              </button>
            )
          }
        >
          <AlertList alerts={alerts} showCar limit={showAlerts ? undefined : 5} />
        </Panel>
      )}

      <Panel bodyClassName="">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            label="Car status"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Fleet", count: count("all") },
              { value: "available", label: "Available", count: count("available") },
              { value: "out", label: "Out", count: count("out") },
              { value: "maintenance", label: "Maintenance", count: count("maintenance") },
              { value: "retired", label: "Retired", count: count("retired") },
            ]}
          />
          <SearchInput value={search} onChange={setSearch} placeholder="Make, model or plate" className="w-full lg:w-72" />
        </div>

        {isLoading && !cars.length ? (
          <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-56" />
            ))}
          </div>
        ) : error && !cars.length ? (
          <ErrorState onRetry={() => refetch()} />
        ) : !rows.length ? (
          <EmptyState icon={CarFront} title="No cars here" description="Cars are added by the CEO in the CEO portal." />
        ) : (
          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
            {rows.map((c) => {
              const back = currentTrip.get(c.id);
              const flag = alertsByCar.get(c.id);
              return (
                <Link key={c.id} href={`/dashboard/cars/${c.id}`} className="group overflow-hidden rounded-xl border border-border bg-surface transition-shadow hover:shadow-md">
                  <div className="relative aspect-[16/9] bg-surface-muted">
                    {c.images?.[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element -- remote media URLs
                      <img src={c.images[0]} alt={`${c.make} ${c.model}`} className="size-full object-cover" loading="lazy" />
                    ) : (
                      <CarFront className="absolute inset-0 m-auto size-10 text-muted" />
                    )}
                    <div className="absolute top-3 left-3">
                      <StatusBadge status={c.status} label={c.status_display} />
                    </div>
                    {flag && (
                      <span
                        className={`absolute top-3 right-3 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                          flag.danger ? "bg-danger text-white" : "bg-warning-soft text-warning-text"
                        }`}
                        title={`${flag.n} item${flag.n === 1 ? "" : "s"} need attention`}
                      >
                        <AlertTriangle className="size-3" aria-hidden /> {flag.n}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate font-semibold text-foreground group-hover:text-primary-text">
                        {c.year} {c.make} {c.model}
                      </p>
                      <span className="shrink-0 font-mono text-xs text-muted">{c.license_plate}</span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Gauge className="size-3.5" /> {c.mileage?.toLocaleString()} km
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Fuel className="size-3.5" /> {titleCase(c.fuel_type)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3.5" /> {c.seats}
                      </span>
                    </div>
                    {back && OUT.includes(c.status) && <p className="text-xs font-medium text-primary-text">Back {formatDate(back, { weekday: "short", day: "numeric", month: "short" })}</p>}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
