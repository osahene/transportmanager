"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronRight, Download, Plus } from "lucide-react";
import PageHeader from "@/app/components/ui/PageHeader";
import Panel from "@/app/components/ui/Panel";
import EmptyState, { ErrorState } from "@/app/components/ui/EmptyState";
import { StatusBadge } from "@/app/components/ui/Badge";
import { SearchInput, Segmented, Skeleton } from "@/app/components/ui/Controls";
import BookingDetails from "@/app/components/bookings/BookingDetails";
import { useBookings } from "@/app/lib/queries";
import { ON_RENT, overdueBookings, paidAmount, todayISO } from "@/app/lib/bookingRules";
import { carOf, num, type Booking } from "@/app/lib/types";
import { downloadCsv } from "@/app/lib/hooks";
import { formatDate, formatMoney, titleCase } from "@/app/lib/format";

type Filter = "active" | "overdue" | "reserved" | "completed" | "cancelled" | "all";
const PAGE = 30;

function matches(b: Booking, f: Filter) {
  if (f === "all") return true;
  if (f === "active") return ON_RENT.includes(b.status);
  if (f === "overdue") return ON_RENT.includes(b.status) && b.end_date < todayISO();
  return b.status === f;
}

function BookingsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const openId = params.get("open");
  const { data: bookings = [], isLoading, error, refetch } = useBookings();
  const [filter, setFilter] = useState<Filter>("active");
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);

  const counts = useMemo(
    () =>
      Object.fromEntries(
        (["active", "overdue", "reserved", "completed", "cancelled", "all"] as Filter[]).map((f) => [f, bookings.filter((b) => matches(b, f)).length])
      ) as Record<Filter, number>,
    [bookings]
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (!matches(b, filter)) return false;
      if (!q) return true;
      const car = carOf(b);
      return `${b.customer.first_name} ${b.customer.last_name} ${b.customer.phone} ${car?.make} ${car?.model} ${car?.license_plate} ${b.id}`.toLowerCase().includes(q);
    });
  }, [bookings, filter, search]);

  const open = (id: string | null) => router.replace(id ? `/dashboard/bookings?open=${id}` : "/dashboard/bookings", { scroll: false });
  const overdueIds = new Set(overdueBookings(bookings).map((b) => b.id));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bookings"
        description="Every rental: open one to print the receipt, record a return, extend or cancel."
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!rows.length}
              onClick={() =>
                downloadCsv(
                  `yos-bookings-${todayISO()}.csv`,
                  rows.map((b) => ({
                    Reference: b.id.slice(0, 8).toUpperCase(),
                    Customer: `${b.customer.first_name} ${b.customer.last_name}`,
                    Phone: b.customer.phone,
                    Vehicle: `${carOf(b)?.make ?? ""} ${carOf(b)?.model ?? ""}`,
                    Plate: carOf(b)?.license_plate ?? "",
                    Start: b.start_date,
                    End: b.end_date,
                    "Total (GHS)": num(b.total_amount),
                    "Paid (GHS)": paidAmount(b),
                    Status: titleCase(b.status),
                  }))
                )
              }
            >
              <Download className="size-4" /> <span className="hidden sm:inline">Export</span>
            </button>
            <Link href="/dashboard/bookings/new" className="btn btn-primary">
              <Plus className="size-4" /> New booking
            </Link>
          </>
        }
      />

      <Panel bodyClassName="">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            label="Booking status"
            value={filter}
            onChange={(v) => {
              setFilter(v);
              setShown(PAGE);
            }}
            options={[
              { value: "active", label: "On rent", count: counts.active },
              { value: "overdue", label: "Overdue", count: counts.overdue },
              { value: "reserved", label: "Reserved", count: counts.reserved },
              { value: "completed", label: "Completed", count: counts.completed },
              { value: "cancelled", label: "Cancelled", count: counts.cancelled },
              { value: "all", label: "All", count: counts.all },
            ]}
          />
          <SearchInput value={search} onChange={setSearch} placeholder="Customer, phone, car or plate" className="w-full lg:w-72" />
        </div>

        {isLoading && !bookings.length ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : error && !bookings.length ? (
          <ErrorState onRetry={() => refetch()} />
        ) : !rows.length ? (
          <EmptyState
            icon={CalendarDays}
            title={search || filter !== "all" ? "No bookings here" : "No bookings yet"}
            description={filter === "overdue" ? "Every car is back on time." : "Try another filter or search."}
            action={
              <Link href="/dashboard/bookings/new" className="btn btn-primary">
                <Plus className="size-4" /> New booking
              </Link>
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Vehicle</th>
                    <th>Period</th>
                    <th className="text-right">Amount</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, shown).map((b) => {
                    const car = carOf(b);
                    const balance = num(b.total_amount) - paidAmount(b);
                    return (
                      <tr key={b.id} className="cursor-pointer" onClick={() => open(b.id)}>
                        <td>
                          <p className="font-medium text-foreground">
                            {b.customer.first_name} {b.customer.last_name}
                          </p>
                          <p className="text-xs text-muted">{b.customer.phone}</p>
                        </td>
                        <td>
                          <p>
                            {car?.make} {car?.model}
                          </p>
                          <p className="font-mono text-xs text-muted">{car?.license_plate}</p>
                        </td>
                        <td className="whitespace-nowrap">
                          {formatDate(b.start_date, { day: "numeric", month: "short" })} – {formatDate(b.end_date)}
                          {overdueIds.has(b.id) && <p className="text-xs font-medium text-danger-text">Overdue</p>}
                        </td>
                        <td className="text-right">
                          <p className="tabular font-medium">{formatMoney(b.total_amount)}</p>
                          {balance > 0 && b.status !== "cancelled" && <p className="tabular text-xs text-danger-text">{formatMoney(balance)} due</p>}
                        </td>
                        <td>
                          <StatusBadge status={b.payment_status} />
                        </td>
                        <td>
                          <StatusBadge status={overdueIds.has(b.id) ? "overdue" : b.status} />
                        </td>
                        <td>
                          <ChevronRight className="size-4 text-muted" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-border md:hidden">
              {rows.slice(0, shown).map((b) => {
                const car = carOf(b);
                return (
                  <li key={b.id}>
                    <button type="button" onClick={() => open(b.id)} className="w-full px-4 py-3.5 text-left active:bg-surface-muted">
                      <div className="flex justify-between gap-3">
                        <p className="truncate font-medium text-foreground">
                          {b.customer.first_name} {b.customer.last_name}
                        </p>
                        <p className="tabular shrink-0 font-semibold">{formatMoney(b.total_amount)}</p>
                      </div>
                      <p className="truncate text-sm text-muted">
                        {car?.make} {car?.model} · {formatDate(b.start_date, { day: "numeric", month: "short" })} – {formatDate(b.end_date, { day: "numeric", month: "short" })}
                      </p>
                      <div className="mt-1.5 flex gap-2">
                        <StatusBadge status={overdueIds.has(b.id) ? "overdue" : b.status} />
                        <StatusBadge status={b.payment_status} />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm text-muted sm:px-5">
              <span>
                Showing {Math.min(shown, rows.length)} of {rows.length}
              </span>
              {shown < rows.length && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShown((n) => n + PAGE)}>
                  Show more
                </button>
              )}
            </div>
          </>
        )}
      </Panel>

      {openId && <BookingDetails bookingId={openId} onClose={() => open(null)} />}
    </div>
  );
}

export default function BookingsPage() {
  return (
    <Suspense fallback={null}>
      <BookingsInner />
    </Suspense>
  );
}
