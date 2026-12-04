"use client";

import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { CheckCircle2, ClipboardPlus, ShieldAlert, Wrench } from "lucide-react";
import PageHeader from "@/app/components/ui/PageHeader";
import Panel from "@/app/components/ui/Panel";
import Modal from "@/app/components/ui/Modal";
import EmptyState, { ErrorState } from "@/app/components/ui/EmptyState";
import { StatusBadge } from "@/app/components/ui/Badge";
import { Field, Segmented, Skeleton } from "@/app/components/ui/Controls";
import LogEventModal from "@/app/components/cars/LogEventModal";
import { api } from "@/app/lib/api";
import { keys, useCars, useExpiringInsurance, useMaintenance } from "@/app/lib/queries";
import { todayISO } from "@/app/lib/bookingRules";
import { formatDate, formatMoney, titleCase } from "@/app/lib/format";
import { apiErrorMessage } from "@/app/lib/errors";
import { isQueuedOfflineError } from "@/app/lib/client";
import type { InsurancePolicy, MaintenanceRecord } from "@/app/lib/types";

const OPEN = ["scheduled", "in_progress", "delayed"];

type Dialog = { kind: "complete" | "extend"; record: MaintenanceRecord } | { kind: "renew"; policy: InsurancePolicy } | { kind: "new" } | null;

async function attempt(fn: () => Promise<unknown>, ok: string, done: () => void) {
  try {
    await fn();
    toast.success(ok);
    done();
  } catch (err) {
    if (isQueuedOfflineError(err)) done();
    else toast.error(apiErrorMessage(err));
  }
}

export default function MaintenancePage() {
  const qc = useQueryClient();
  const { data: records = [], isLoading, error, refetch } = useMaintenance();
  const { data: cars = [] } = useCars();
  const { data: expiring = [] } = useExpiringInsurance();
  const [view, setView] = useState<"open" | "done">("open");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [pickCar, setPickCar] = useState("");
  const [form, setForm] = useState({ date: todayISO(), reason: "", premium: "", start: todayISO(), cost: "", odometer: "" });
  const [busy, setBusy] = useState(false);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: keys.maintenance });
    void qc.invalidateQueries({ queryKey: keys.cars });
    void qc.invalidateQueries({ queryKey: keys.insurance });
  };
  const close = () => {
    setDialog(null);
    setBusy(false);
  };
  const carName = (id: string) => {
    const c = cars.find((x) => x.id === id);
    return c ? `${c.make} ${c.model} · ${c.license_plate}` : "Vehicle";
  };

  const open = records.filter((r) => OPEN.includes(r.status)).sort((a, b) => a.estimated_end_date.localeCompare(b.estimated_end_date));
  const done = records.filter((r) => !OPEN.includes(r.status));
  const rows = view === "open" ? open : done;
  const today = todayISO();

  async function confirm() {
    if (!dialog || dialog.kind === "new") return;
    setBusy(true);
    if (dialog.kind === "complete")
      await attempt(
        () =>
          api.completeMaintenance(dialog.record.id, {
            actual_end_date: form.date,
            cost: form.cost === "" ? undefined : Number(form.cost),
            odometer: form.odometer === "" ? undefined : Number(form.odometer),
          }),
        "Job closed - car is back in service",
        () => (refresh(), close())
      );
    if (dialog.kind === "extend") await attempt(() => api.extendMaintenance(dialog.record.id, form.date, form.reason), "New date saved", () => (refresh(), close()));
    if (dialog.kind === "renew")
      await attempt(() => api.renewInsurance(dialog.policy.id, { endDate: form.date, premium: Number(form.premium) || 0, startDate: form.start }), "Policy renewed", () => (refresh(), close()));
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance & insurance"
        description="Cars in the garage, when they are due back, and policies about to lapse."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setDialog({ kind: "new" })}>
            <ClipboardPlus className="size-4" /> Log maintenance
          </button>
        }
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" bodyClassName="">
          <div className="border-b border-border p-4 sm:px-5">
            <Segmented
              label="Maintenance status"
              value={view}
              onChange={setView}
              options={[
                { value: "open", label: "In the garage", count: open.length },
                { value: "done", label: "Completed", count: done.length },
              ]}
            />
          </div>
          {isLoading && !records.length ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : error && !records.length ? (
            <ErrorState onRetry={() => refetch()} />
          ) : !rows.length ? (
            <EmptyState icon={Wrench} title={view === "open" ? "No cars in the garage" : "No completed maintenance"} />
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((r) => {
                const late = OPEN.includes(r.status) && r.estimated_end_date < today;
                return (
                  <li key={r.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                    <div className="min-w-0 flex-1">
                      <Link href={`/dashboard/cars/${r.car}`} className="block truncate text-sm font-medium text-foreground hover:text-primary-text">
                        {carName(r.car)}
                      </Link>
                      <p className="truncate text-sm text-muted">
                        {r.title}
                        {r.garage ? ` · ${r.garage}` : ""} · {formatMoney(r.cost)}
                      </p>
                      <p className={`text-xs ${late ? "font-medium text-danger-text" : "text-muted"}`}>
                        {formatDate(r.start_date, { day: "numeric", month: "short" })} →{" "}
                        {r.actual_end_date ? formatDate(r.actual_end_date) : `due ${formatDate(r.estimated_end_date)}${late ? " (late)" : ""}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusBadge status={late ? "overdue" : r.status} label={late ? "Late" : r.status_display ?? titleCase(r.status)} />
                      {OPEN.includes(r.status) && (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setForm({ ...form, date: r.estimated_end_date < today ? today : r.estimated_end_date, reason: "" });
                              setDialog({ kind: "extend", record: r });
                            }}
                          >
                            New date
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              const car = cars.find((c) => c.id === r.car);
                              setForm({ ...form, date: today, cost: String(Number(r.cost) || ""), odometer: car?.mileage ? String(car.mileage) : "" });
                              setDialog({ kind: "complete", record: r });
                            }}
                          >
                            <CheckCircle2 className="size-4" /> Done
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Insurance expiring" description="Next 30 days" bodyClassName="">
          {!expiring.length ? (
            <EmptyState compact icon={ShieldAlert} title="Nothing expiring soon" />
          ) : (
            <ul className="divide-y divide-border">
              {expiring.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{carName(p.vehicleId)}</p>
                    <p className="truncate text-xs text-muted">
                      {p.provider} · expires {formatDate(p.endDate, { day: "numeric", month: "short" })}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const next = new Date(`${p.endDate}T00:00:00`);
                      next.setFullYear(next.getFullYear() + 1);
                      setForm({ ...form, start: p.endDate, date: next.toLocaleDateString("en-CA"), premium: String(p.premium ?? "") });
                      setDialog({ kind: "renew", policy: p });
                    }}
                  >
                    Renew
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {dialog?.kind === "new" &&
        (pickCar ? (
          <LogEventModal
            carId={pickCar}
            open
            onClose={() => {
              setPickCar("");
              close();
            }}
            onSaved={refresh}
          />
        ) : (
          <Modal open onClose={close} title="Which car?" size="sm">
            <Field label="Vehicle" htmlFor="mt-car">
              <select id="mt-car" className="input" value="" onChange={(e) => setPickCar(e.target.value)}>
                <option value="">Choose a car…</option>
                {cars
                  .filter((c) => c.status === "available" || c.status === "maintenance")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.make} {c.model} · {c.license_plate}
                    </option>
                  ))}
              </select>
            </Field>
            <p className="mt-3 text-xs text-muted">Cars out on rent can be logged from their own page once they are back.</p>
          </Modal>
        ))}

      {dialog && dialog.kind !== "new" && (
        <Modal
          open
          onClose={close}
          size="sm"
          title={dialog.kind === "complete" ? "Mark maintenance complete" : dialog.kind === "extend" ? "Set a new expected date" : "Renew insurance"}
          description={dialog.kind === "renew" ? `${dialog.policy.provider} · #${dialog.policy.policyNumber}` : carName(dialog.record.car)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={close}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={confirm} disabled={busy || !form.date || (dialog.kind === "extend" && form.reason.trim().length < 3)}>
                {busy ? "Saving…" : "Save"}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            {dialog.kind === "renew" && (
              <Field label="New policy starts" htmlFor="dl-start">
                <input id="dl-start" type="date" className="input" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
              </Field>
            )}
            <Field label={dialog.kind === "complete" ? "Completed on" : dialog.kind === "extend" ? "New expected date" : "New expiry date"} htmlFor="dl-date" required>
              <input
                id="dl-date"
                type="date"
                className="input"
                min={dialog.kind === "complete" ? dialog.record.start_date : dialog.kind === "extend" ? today : form.start}
                max={dialog.kind === "complete" ? today : undefined}
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </Field>
            {dialog.kind === "complete" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Final cost (GH₵)" htmlFor="dl-cost" hint={`Estimate was ${formatMoney(dialog.record.cost)}`}>
                  <input id="dl-cost" type="number" min={0} step="0.01" className="input" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
                </Field>
                <Field label="Odometer (km)" htmlFor="dl-km" hint="Routine services set the next service from this.">
                  <input id="dl-km" type="number" min={0} className="input" value={form.odometer} onChange={(e) => setForm({ ...form, odometer: e.target.value })} />
                </Field>
              </div>
            )}
            {dialog.kind === "extend" && (
              <Field label="Reason" htmlFor="dl-reason" required>
                <textarea id="dl-reason" rows={2} className="input" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
              </Field>
            )}
            {dialog.kind === "renew" && (
              <Field label="Premium (GH₵)" htmlFor="dl-prem">
                <input id="dl-prem" type="number" min={0} step="0.01" className="input" value={form.premium} onChange={(e) => setForm({ ...form, premium: e.target.value })} />
              </Field>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
