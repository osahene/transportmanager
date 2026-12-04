"use client";

import Link from "next/link";
import { use, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { AlertTriangle, ArrowLeft, CalendarDays, CarFront, CheckCircle2, ClipboardCheck, ClipboardPlus, History, Pencil, ShieldCheck, Wrench } from "lucide-react";
import PageHeader from "@/app/components/ui/PageHeader";
import Panel from "@/app/components/ui/Panel";
import Modal from "@/app/components/ui/Modal";
import EmptyState, { ErrorState } from "@/app/components/ui/EmptyState";
import { StatusBadge } from "@/app/components/ui/Badge";
import { DetailRow, Field, Segmented, Skeleton } from "@/app/components/ui/Controls";
import LogEventModal from "@/app/components/cars/LogEventModal";
import AlertList from "@/app/components/cars/AlertList";
import ConditionCheck, { conditionPayload, emptyCondition } from "@/app/components/cars/ConditionCheck";
import { api } from "@/app/lib/api";
import { keys, useCar } from "@/app/lib/queries";
import { formatDate, formatDateTime, formatMoney, titleCase } from "@/app/lib/format";
import { apiErrorMessage } from "@/app/lib/errors";
import { isQueuedOfflineError } from "@/app/lib/client";
import type { CarDetail, CarStatus, Incident } from "@/app/lib/types";

type Tab = "overview" | "checks" | "incidents" | "bookings" | "maintenance" | "insurance" | "history";

async function save(fn: () => Promise<unknown>, ok: string, done: () => void) {
  try {
    await fn();
    toast.success(ok);
    done();
  } catch (err) {
    if (isQueuedOfflineError(err)) done();
    else toast.error(apiErrorMessage(err));
  }
}

/** Roadworthy expiry and the service schedule (from the DVLA sticker and the last service). */
function ComplianceModal({ car, onClose, onSaved }: { car: CarDetail; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    roadworthy: car.roadworthy_expiry ?? "",
    interval: String(car.service_interval_km ?? 5000),
    nextKm: car.next_service_km != null ? String(car.next_service_km) : "",
    nextDate: car.next_service_date ?? "",
  });
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      title="Documents and servicing"
      description="Alerts are raised 30 days before the roadworthy expires and 500 km before a service is due."
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !(Number(f.interval) >= 500)}
            onClick={async () => {
              setBusy(true);
              await save(
                () =>
                  api.updateCompliance(car.id, {
                    roadworthy_expiry: f.roadworthy || null,
                    service_interval_km: Number(f.interval),
                    next_service_km: f.nextKm ? Number(f.nextKm) : null,
                    next_service_date: f.nextDate || null,
                  }),
                "Saved",
                () => (onSaved(), onClose())
              );
              setBusy(false);
            }}
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Roadworthy certificate expires" htmlFor="cp-rw">
          <input id="cp-rw" type="date" className="input" value={f.roadworthy} onChange={(e) => setF({ ...f, roadworthy: e.target.value })} />
        </Field>
        <Field label="Service every (km)" htmlFor="cp-int">
          <input id="cp-int" type="number" min={500} step={500} className="input" value={f.interval} onChange={(e) => setF({ ...f, interval: e.target.value })} />
        </Field>
        <Field label="Next service at (km)" htmlFor="cp-km" hint={`Odometer now: ${car.mileage?.toLocaleString()} km`}>
          <input id="cp-km" type="number" min={0} className="input" value={f.nextKm} onChange={(e) => setF({ ...f, nextKm: e.target.value })} />
        </Field>
        <Field label="…or by date" htmlFor="cp-date">
          <input id="cp-date" type="date" className="input" value={f.nextDate} onChange={(e) => setF({ ...f, nextDate: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function RoutineCheckModal({ car, onClose, onSaved }: { car: CarDetail; onClose: () => void; onSaved: () => void }) {
  const [check, setCheck] = useState(() => ({ ...emptyCondition(), odometer: String(car.mileage ?? "") }));
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Routine check"
      description="Walk round the car in the yard: odometer, fuel, kit and any damage."
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !check.odometer}
            onClick={async () => {
              setBusy(true);
              await save(() => api.addInspection(car.id, conditionPayload(check)), check.damage.trim() ? "Check saved - damage logged" : "Check saved", () => (onSaved(), onClose()));
              setBusy(false);
            }}
          >
            {busy ? "Saving…" : "Save check"}
          </button>
        </>
      }
    >
      <ConditionCheck id="rc" value={check} onChange={setCheck} lastOdometer={car.mileage} />
    </Modal>
  );
}

function ResolveModal({ incident, onClose, onSaved }: { incident: Incident; onClose: () => void; onSaved: () => void }) {
  const [resolution, setResolution] = useState("");
  const [responsible, setResponsible] = useState(incident.responsible || "unknown");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      title={`Resolve: ${incident.title}`}
      description={incident.description}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || resolution.trim().length < 3}
            onClick={async () => {
              setBusy(true);
              await save(() => api.resolveIncident(incident.id, resolution.trim(), responsible), "Incident closed", () => (onSaved(), onClose()));
              setBusy(false);
            }}
          >
            {busy ? "Saving…" : "Close incident"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Who bore the cost" htmlFor="rs-who">
          <select id="rs-who" className="input" value={responsible} onChange={(e) => setResponsible(e.target.value)}>
            <option value="customer">Customer</option>
            <option value="driver">Company driver</option>
            <option value="company">Company</option>
            <option value="third_party">Third party / insurer</option>
            <option value="unknown">Not known</option>
          </select>
        </Field>
        <Field label="How it was settled" htmlFor="rs-text" required hint="e.g. 'Customer paid GH₵450 for the repair, receipt 0123'. Record money received in Payments.">
          <textarea id="rs-text" rows={3} className="input" value={resolution} onChange={(e) => setResolution(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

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
  const [complianceOpen, setComplianceOpen] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  const [resolving, setResolving] = useState<Incident | null>(null);
  const [photo, setPhoto] = useState(0);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: keys.cars });
    void qc.invalidateQueries({ queryKey: keys.maintenance });
    void qc.invalidateQueries({ queryKey: keys.insurance });
    void qc.invalidateQueries({ queryKey: keys.incidents });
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
  const alerts = car.alerts ?? [];
  const inspections = car.inspections ?? [];
  const incidents = car.incidents ?? [];
  const openIncidents = incidents.filter((i) => !i.resolved).length;
  const retired = car.status === "retired";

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
            {!retired && (
              <button type="button" className="btn btn-secondary" onClick={() => setCheckOpen(true)}>
                <ClipboardCheck className="size-4" /> Routine check
              </button>
            )}
            {!retired && (
              <button type="button" className="btn btn-primary" onClick={() => setLogOpen(true)}>
                <ClipboardPlus className="size-4" /> Log event
              </button>
            )}
          </>
        }
      />

      <Segmented
        label="Car sections"
        value={tab}
        onChange={setTab}
        options={[
          { value: "overview", label: "Overview" },
          { value: "checks", label: "Checks", count: inspections.length },
          { value: "incidents", label: "Incidents", count: openIncidents || undefined },
          { value: "bookings", label: "Bookings", count: bookings.length },
          { value: "maintenance", label: "Maintenance", count: maintenance.length },
          { value: "insurance", label: "Insurance", count: policies.length },
          { value: "history", label: "History" },
        ]}
      />

      {tab === "overview" && alerts.length > 0 && (
        <Panel title="Needs attention" bodyClassName="">
          <AlertList alerts={alerts} />
        </Panel>
      )}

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
            <Panel
              title="Documents and servicing"
              actions={
                !retired && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setComplianceOpen(true)}>
                    <Pencil className="size-3.5" /> Edit
                  </button>
                )
              }
            >
              <dl className="divide-y divide-border">
                <DetailRow label="Roadworthy expires">{car.roadworthy_expiry ? formatDate(car.roadworthy_expiry) : "Not recorded"}</DetailRow>
                <DetailRow label="Next service">
                  {[car.next_service_km != null ? `${car.next_service_km.toLocaleString()} km` : null, car.next_service_date ? formatDate(car.next_service_date) : null]
                    .filter(Boolean)
                    .join(" or ") || "Not scheduled"}
                </DetailRow>
                <DetailRow label="Service interval">{(car.service_interval_km ?? 5000).toLocaleString()} km</DetailRow>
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

      {tab === "checks" && (
        <Panel bodyClassName="">
          {!inspections.length ? (
            <EmptyState icon={ClipboardCheck} title="No condition checks yet" description="Checks are recorded at every handover and return, or with Routine check." />
          ) : (
            <ul className="divide-y divide-border">
              {inspections.map((i) => {
                const missing = Object.entries(i.checklist ?? {})
                  .filter(([, ok]) => !ok)
                  .map(([k]) => titleCase(k.replace(/_/g, " ")));
                return (
                  <li key={i.id} className="px-4 py-3 sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground">
                        {i.kind_display}
                        {i.booking_reference && (
                          <Link href={`/dashboard/bookings?open=${i.booking}`} className="ml-2 font-mono text-xs text-primary-text hover:underline">
                            #{i.booking_reference}
                          </Link>
                        )}
                      </p>
                      <p className="text-xs text-muted">
                        {formatDateTime(i.recorded_at)}
                        {i.recorded_by_name ? ` · ${i.recorded_by_name}` : ""}
                      </p>
                    </div>
                    <p className="text-sm text-muted">
                      {i.odometer != null ? `${i.odometer.toLocaleString()} km` : "No odometer"} · fuel {i.fuel_level ?? "—"}%
                    </p>
                    {missing.length > 0 && <p className="text-sm text-warning-text">Missing: {missing.join(", ")}</p>}
                    {i.damage_notes && <p className="text-sm text-danger-text">Damage: {i.damage_notes}</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      {tab === "incidents" && (
        <Panel bodyClassName="">
          {!incidents.length ? (
            <EmptyState icon={AlertTriangle} title="No incidents" description="Accidents, damage and traffic fines logged against this car appear here." />
          ) : (
            <ul className="divide-y divide-border">
              {incidents.map((i) => (
                <li key={i.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">
                      {i.event_type_display}: {i.title}
                    </p>
                    {i.description && <p className="text-sm text-muted">{i.description}</p>}
                    <p className="text-xs text-muted">
                      {formatDate(i.date)}
                      {i.responsible_display ? ` · ${i.responsible_display}` : ""}
                      {i.created_by_name ? ` · logged by ${i.created_by_name}` : ""}
                    </p>
                    {i.resolved && i.resolution && <p className="mt-1 text-sm text-success-text">Resolved: {i.resolution}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {!!Number(i.amount) && <span className="tabular text-sm">{formatMoney(i.amount)}</span>}
                    {i.resolved ? (
                      <StatusBadge status="completed" label="Resolved" />
                    ) : (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setResolving(i)}>
                        <CheckCircle2 className="size-4" /> Resolve
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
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
                      {titleCase(e.event_type.replace(/_/g, " "))} · {formatDate(e.date)}
                      {e.by ? ` · ${e.by}` : ""}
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
      {complianceOpen && <ComplianceModal car={car} onClose={() => setComplianceOpen(false)} onSaved={refresh} />}
      {checkOpen && <RoutineCheckModal car={car} onClose={() => setCheckOpen(false)} onSaved={refresh} />}
      {resolving && <ResolveModal incident={resolving} onClose={() => setResolving(null)} onSaved={refresh} />}
      {statusOpen && <StatusModal carId={car.id} current={car.status} open onClose={() => setStatusOpen(false)} onSaved={refresh} />}
    </div>
  );
}
