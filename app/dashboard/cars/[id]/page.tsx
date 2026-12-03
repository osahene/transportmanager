"use client";

import Link from "next/link";
import { use, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ArrowLeft, CalendarDays, CarFront, ClipboardPlus, History, ShieldCheck, Wrench } from "lucide-react";
import PageHeader from "@/app/components/ui/PageHeader";
import Panel from "@/app/components/ui/Panel";
import Modal from "@/app/components/ui/Modal";
import EmptyState, { ErrorState } from "@/app/components/ui/EmptyState";
import { StatusBadge } from "@/app/components/ui/Badge";
import { DetailRow, Field, Segmented, Skeleton } from "@/app/components/ui/Controls";
import LogEventModal from "@/app/components/cars/LogEventModal";
import { api } from "@/app/lib/api";
import { keys, useCar } from "@/app/lib/queries";
import { formatDate, formatMoney, titleCase } from "@/app/lib/format";
import { apiErrorMessage } from "@/app/lib/errors";
import { isQueuedOfflineError } from "@/app/lib/client";
import type { CarStatus } from "@/app/lib/types";

type Tab = "overview" | "bookings" | "maintenance" | "insurance" | "history";

/** Statuses staff may set by hand. Rented/reserved are set by bookings, retired by the CEO. */
const MANUAL: { value: CarStatus; label: string }[] = [
  { value: "available", label: "Available" },
  { value: "maintenance", label: "In maintenance" },
];

function StatusModal({ carId, current, open, onClose, onSaved }: { carId: string; current: CarStatus; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [status, setStatus] = useState<CarStatus>(current === "available" ? "maintenance" : "available");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Change status"
      description="Rented and reserved are set automatically by bookings."
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || status === current || reason.trim().length < 3}
            onClick={async () => {
              setBusy(true);
              try {
                await api.updateCarStatus(carId, status, reason.trim());
                toast.success("Status updated");
                onSaved();
                onClose();
              } catch (err) {
                if (isQueuedOfflineError(err)) onClose();
                else toast.error(apiErrorMessage(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving…" : "Update"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="New status" htmlFor="st-new">
          <select id="st-new" className="input" value={status} onChange={(e) => setStatus(e.target.value as CarStatus)}>
            {MANUAL.map((o) => (
              <option key={o.value} value={o.value} disabled={o.value === current}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Reason" htmlFor="st-reason" required>
          <textarea id="st-reason" rows={3} className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

export default function CarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const { data: car, isLoading, error, refetch } = useCar(id);
  const [tab, setTab] = useState<Tab>("overview");
  const [logOpen, setLogOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [photo, setPhoto] = useState(0);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: keys.cars });
    void qc.invalidateQueries({ queryKey: keys.maintenance });
    void qc.invalidateQueries({ queryKey: keys.insurance });
  };

  if (isLoading && !car) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80" />
      </div>
    );
  }
  if (!car) return <ErrorState message={error ? apiErrorMessage(error) : "Car not found."} onRetry={() => refetch()} />;

  const bookings = car.bookings ?? [];
  const maintenance = car.maintenance_records ?? [];
  const policies = car.insurance_policies ?? [];
  const history = [...(car.timeline_events ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const currentPolicy = policies.find((p) => p.is_current);
  const canChangeStatus = car.status === "available" || car.status === "maintenance";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${car.year} ${car.make} ${car.model}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="font-mono">{car.license_plate}</span> <StatusBadge status={car.status} label={car.status_display} />
          </span>
        }
        actions={
          <>
            <Link href="/dashboard/cars" className="btn btn-ghost">
              <ArrowLeft className="size-4" /> Fleet
            </Link>
            {canChangeStatus && (
              <button type="button" className="btn btn-secondary" onClick={() => setStatusOpen(true)}>
                Change status
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setLogOpen(true)}>
              <ClipboardPlus className="size-4" /> Log event
            </button>
          </>
        }
      />

      <Segmented
        label="Car sections"
        value={tab}
        onChange={setTab}
        options={[
          { value: "overview", label: "Overview" },
          { value: "bookings", label: "Bookings", count: bookings.length },
          { value: "maintenance", label: "Maintenance", count: maintenance.length },
          { value: "insurance", label: "Insurance", count: policies.length },
          { value: "history", label: "History" },
        ]}
      />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Panel className="lg:col-span-3" bodyClassName="p-0">
            <div className="aspect-[16/10] bg-surface-muted">
              {car.images?.[photo] ? (
                // eslint-disable-next-line @next/next/no-img-element -- remote media URLs
                <img src={car.images[photo]} alt={`${car.make} ${car.model}`} className="size-full object-cover" />
              ) : (
                <div className="flex size-full items-center justify-center">
                  <CarFront className="size-12 text-muted" />
                </div>
              )}
            </div>
            {car.images?.length > 1 && (
              <div className="flex gap-2 overflow-x-auto p-3">
                {car.images.map((src, i) => (
                  <button key={src} type="button" onClick={() => setPhoto(i)} className={`shrink-0 overflow-hidden rounded-md border-2 ${i === photo ? "border-primary" : "border-transparent"}`} aria-label={`Photo ${i + 1}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- remote media URLs */}
                    <img src={src} alt="" className="h-14 w-20 object-cover" />
                  </button>
                ))}
              </div>
            )}
          </Panel>
          <div className="space-y-6 lg:col-span-2">
            <Panel title="Specifications">
              <dl className="divide-y divide-border">
                <DetailRow label="Colour">{titleCase(car.color)}</DetailRow>
                <DetailRow label="Fuel">{titleCase(car.fuel_type)}</DetailRow>
                <DetailRow label="Transmission">{titleCase(car.transmission)}</DetailRow>
                <DetailRow label="Seats">{car.seats}</DetailRow>
                <DetailRow label="Odometer">{car.mileage?.toLocaleString()} km</DetailRow>
                {car.vin && <DetailRow label="VIN">{car.vin}</DetailRow>}
              </dl>
            </Panel>
            <Panel title="Insurance">
              {currentPolicy ? (
                <dl className="divide-y divide-border">
                  <DetailRow label="Insurer">{currentPolicy.provider}</DetailRow>
                  <DetailRow label="Policy">#{currentPolicy.policyNumber}</DetailRow>
                  <DetailRow label="Cover">{titleCase(currentPolicy.coverageType)}</DetailRow>
                  <DetailRow label="Expires">{formatDate(currentPolicy.endDate)}</DetailRow>
                </dl>
              ) : (
                <EmptyState compact icon={ShieldCheck} title="No current policy" description="Log an insurance event to record one." />
              )}
            </Panel>
          </div>
        </div>
      )}

      {tab === "bookings" && (
        <Panel bodyClassName="">
          {!bookings.length ? (
            <EmptyState icon={CalendarDays} title="No bookings for this car yet" />
          ) : (
            <ul className="divide-y divide-border">
              {bookings.map((b) => (
                <li key={b.id}>
                  <Link href={`/dashboard/bookings?open=${b.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-muted/60 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {b.customer.first_name} {b.customer.last_name}
                      </p>
                      <p className="text-xs text-muted">
                        {formatDate(b.start_date)} – {formatDate(b.end_date)}
                      </p>
                    </div>
                    <span className="tabular text-sm">{formatMoney(b.total_amount)}</span>
                    <StatusBadge status={b.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {tab === "maintenance" && (
        <Panel bodyClassName="">
          {!maintenance.length ? (
            <EmptyState icon={Wrench} title="No maintenance recorded" />
          ) : (
            <ul className="divide-y divide-border">
              {maintenance.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{m.title}</p>
                    <p className="text-xs text-muted">
                      {m.type_display ?? titleCase(m.type)} · {formatDate(m.start_date)} → {formatDate(m.actual_end_date ?? m.estimated_end_date)}
                      {m.garage ? ` · ${m.garage}` : ""}
                    </p>
                  </div>
                  <span className="tabular text-sm">{formatMoney(m.cost)}</span>
                  <StatusBadge status={m.status} />
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-border px-5 py-3 text-right">
            <Link href="/dashboard/maintenance" className="text-sm font-medium text-primary-text hover:underline">
              Manage open maintenance
            </Link>
          </div>
        </Panel>
      )}

      {tab === "insurance" && (
        <Panel bodyClassName="">
          {!policies.length ? (
            <EmptyState icon={ShieldCheck} title="No insurance on file" />
          ) : (
            <ul className="divide-y divide-border">
              {policies.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {p.provider} · #{p.policyNumber}
                    </p>
                    <p className="text-xs text-muted">
                      {titleCase(p.coverageType)} · {formatDate(p.startDate)} – {formatDate(p.endDate)}
                    </p>
                  </div>
                  <span className="tabular text-sm">{formatMoney(p.premium)}</span>
                  <StatusBadge status={p.is_current ? "active" : p.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {tab === "history" && (
        <Panel bodyClassName="">
          {!history.length ? (
            <EmptyState icon={History} title="No history yet" />
          ) : (
            <ol className="divide-y divide-border">
              {history.map((e) => (
                <li key={`${e.id}-${e.event_type}`} className="flex gap-3 px-4 py-3 sm:px-5">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{e.title}</p>
                    {e.description && <p className="text-sm text-muted">{e.description}</p>}
                    <p className="text-xs text-muted">
                      {titleCase(e.event_type)} · {formatDate(e.date)}
                    </p>
                  </div>
                  {!!(e.cost || e.amount) && <span className="tabular text-sm">{formatMoney(e.cost || e.amount)}</span>}
                </li>
              ))}
            </ol>
          )}
        </Panel>
      )}

      {logOpen && (
        <LogEventModal
          carId={car.id}
          open
          onClose={() => setLogOpen(false)}
          onSaved={() => {
            refresh();
            setTab("history");
          }}
        />
      )}
      {statusOpen && <StatusModal carId={car.id} current={car.status} open onClose={() => setStatusOpen(false)} onSaved={refresh} />}
    </div>
  );
}
