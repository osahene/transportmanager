import Link from "next/link";
import { AlertOctagon, AlertTriangle, CalendarClock, FileWarning, ShieldAlert, Wrench } from "lucide-react";
import type { FleetAlert } from "@/app/lib/types";
import { formatDate } from "@/app/lib/format";

const ICONS = {
  insurance: ShieldAlert,
  roadworthy: FileWarning,
  service: Wrench,
  maintenance: Wrench,
  overdue: CalendarClock,
  incident: AlertTriangle,
} as const;

/** Fleet alerts, most urgent first. `showCar` adds the car name (for fleet-wide lists). */
export default function AlertList({ alerts, showCar = false, limit }: { alerts: FleetAlert[]; showCar?: boolean; limit?: number }) {
  const rows = limit ? alerts.slice(0, limit) : alerts;
  return (
    <ul className="divide-y divide-border">
      {rows.map((a, i) => {
        const Icon = a.level === "danger" && a.kind !== "incident" ? AlertOctagon : ICONS[a.kind] ?? AlertTriangle;
        const body = (
          <>
            <Icon className={`mt-0.5 size-4 shrink-0 ${a.level === "danger" ? "text-danger-text" : "text-warning-text"}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">
                {showCar && (
                  <span className="text-muted">
                    {a.car} <span className="font-mono text-xs">{a.license_plate}</span> ·{" "}
                  </span>
                )}
                {a.title}
              </p>
              {(a.detail || a.date) && (
                <p className="truncate text-xs text-muted">
                  {a.detail}
                  {a.detail && a.date ? " · " : ""}
                  {a.date ? formatDate(a.date) : ""}
                </p>
              )}
            </div>
            <span className="sr-only">{a.level === "danger" ? "Urgent" : "Coming up"}</span>
          </>
        );
        const href = a.link ?? (showCar ? `/dashboard/cars/${a.car_id}` : null);
        return (
          <li key={`${a.car_id}-${a.kind}-${i}`}>
            {href ? (
              <Link href={href} className="flex items-start gap-3 px-4 py-3 hover:bg-surface-muted/60 sm:px-5">
                {body}
              </Link>
            ) : (
              <div className="flex items-start gap-3 px-4 py-3 sm:px-5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
