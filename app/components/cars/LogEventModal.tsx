"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import Modal from "../ui/Modal";
import { Field, Segmented } from "../ui/Controls";
import { api } from "@/app/lib/api";
import { todayISO } from "@/app/lib/bookingRules";
import { apiErrorMessage } from "@/app/lib/errors";
import { isQueuedOfflineError } from "@/app/lib/client";

type EventType = "maintenance" | "insurance" | "accident" | "damage" | "fine" | "other";

const TITLES: Record<EventType, string> = {
  maintenance: "Routine service",
  insurance: "Insurance policy",
  accident: "Accident",
  damage: "Damage",
  fine: "Traffic fine",
  other: "",
};

const JOB_TITLES: Record<string, string> = {
  routine: "Routine service",
  oil: "Oil change",
  tire: "Tyres",
  battery: "Battery",
  brake: "Brakes",
  repair: "Repair",
  other: "",
};

/** Who caused it / who should pay - so recoveries from customers and drivers aren't forgotten. */
function Responsible({ value, onChange }: { value: string; onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void }) {
  return (
    <Field label="Who is responsible" htmlFor="ev-resp" hint="Customer or driver: collect the cost from them and note it when you resolve the incident.">
      <select id="ev-resp" className="input" value={value} onChange={onChange}>
        <option value="unknown">Not known yet</option>
        <option value="customer">Customer</option>
        <option value="driver">Company driver</option>
        <option value="company">Company</option>
        <option value="third_party">Third party</option>
      </select>
    </Field>
  );
}

/** Log maintenance, insurance, an accident or a note against a car (PATCH /cars/:id/payload/). */
export default function LogEventModal({ carId, open, onClose, onSaved }: { carId: string; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [type, setType] = useState<EventType>("maintenance");
  const [f, setF] = useState({
    title: TITLES.maintenance,
    description: "",
    amount: "",
    garage: "",
    date: todayISO(),
    startDate: todayISO(),
    returnDate: "",
    endDate: "",
    provider: "",
    policyNumber: "",
    policyType: "comprehensive",
    severity: "minor",
    maintenanceType: "routine",
    responsible: "unknown",
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload: Record<string, unknown> = { type, title: f.title.trim(), description: f.description.trim(), amount: Number(f.amount) || 0, date: f.date };
    if (type === "maintenance") Object.assign(payload, { startDate: f.startDate, returnDate: f.returnDate, garage: f.garage, maintenanceType: f.maintenanceType });
    if (type === "accident" || type === "damage" || type === "fine") payload.responsible = f.responsible;
    if (type === "insurance") Object.assign(payload, { provider: f.provider, policyNumber: f.policyNumber, policyType: f.policyType, startDate: f.startDate, endDate: f.endDate });
    if (type === "accident") Object.assign(payload, { severity: f.severity, returnDate: f.returnDate, garage: f.garage });
    setBusy(true);
    try {
      await api.logCarEvent(carId, payload);
      toast.success("Saved to the car's history");
      onSaved();
      onClose();
    } catch (err) {
      if (isQueuedOfflineError(err)) onClose();
      else toast.error(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const minReturn = type === "accident" ? f.date : f.startDate;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Log an event"
      description="Garage jobs put the car out of service from the day they start until they are completed. Accidents, damage and fines stay open as incidents until resolved."
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="log-event" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <form id="log-event" onSubmit={submit} className="space-y-4">
        <Segmented
          label="Event type"
          value={type}
          onChange={(v) => {
            setType(v);
            setF((p) => ({ ...p, title: TITLES[v] }));
          }}
          options={[
            { value: "maintenance", label: "Maintenance" },
            { value: "insurance", label: "Insurance" },
            { value: "accident", label: "Accident" },
            { value: "damage", label: "Damage" },
            { value: "fine", label: "Fine" },
            { value: "other", label: "Note" },
          ]}
        />
        <Field label="Title" htmlFor="ev-title" required>
          <input id="ev-title" className="input" required value={f.title} onChange={set("title")} />
        </Field>

        {type === "maintenance" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kind of job" htmlFor="ev-mtype" hint="A routine service or oil change resets the next-service reminder when completed.">
              <select
                id="ev-mtype"
                className="input"
                value={f.maintenanceType}
                onChange={(e) => {
                  const v = e.target.value;
                  setF((p) => ({ ...p, maintenanceType: v, title: Object.values(JOB_TITLES).includes(p.title) ? JOB_TITLES[v] : p.title }));
                }}
              >
                <option value="routine">Routine service</option>
                <option value="oil">Oil change</option>
                <option value="tire">Tyres</option>
                <option value="battery">Battery</option>
                <option value="brake">Brakes</option>
                <option value="repair">Repair</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <div className="hidden sm:block" />
            <Field label="Into the garage" htmlFor="ev-start" required>
              <input id="ev-start" type="date" className="input" required value={f.startDate} onChange={set("startDate")} />
            </Field>
            <Field label="Expected back" htmlFor="ev-ret" required>
              <input id="ev-ret" type="date" className="input" required min={minReturn} value={f.returnDate} onChange={set("returnDate")} />
            </Field>
            <Field label="Garage" htmlFor="ev-garage">
              <input id="ev-garage" className="input" value={f.garage} onChange={set("garage")} />
            </Field>
            <Field label="Estimated cost (GH₵)" htmlFor="ev-amt">
              <input id="ev-amt" type="number" min={0} step="0.01" className="input" value={f.amount} onChange={set("amount")} />
            </Field>
          </div>
        )}

        {type === "insurance" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Insurer" htmlFor="ev-prov" required>
              <input id="ev-prov" className="input" required value={f.provider} onChange={set("provider")} />
            </Field>
            <Field label="Policy number" htmlFor="ev-pol" required>
              <input id="ev-pol" className="input" required value={f.policyNumber} onChange={set("policyNumber")} />
            </Field>
            <Field label="Cover" htmlFor="ev-ptype">
              <select id="ev-ptype" className="input" value={f.policyType} onChange={set("policyType")}>
                <option value="comprehensive">Comprehensive</option>
                <option value="third_party">Third party</option>
                <option value="liability">Liability</option>
              </select>
            </Field>
            <Field label="Premium (GH₵)" htmlFor="ev-prem">
              <input id="ev-prem" type="number" min={0} step="0.01" className="input" value={f.amount} onChange={set("amount")} />
            </Field>
            <Field label="Starts" htmlFor="ev-ps" required>
              <input id="ev-ps" type="date" className="input" required value={f.startDate} onChange={set("startDate")} />
            </Field>
            <Field label="Expires" htmlFor="ev-pe" required>
              <input id="ev-pe" type="date" className="input" required min={f.startDate} value={f.endDate} onChange={set("endDate")} />
            </Field>
          </div>
        )}

        {type === "accident" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date of accident" htmlFor="ev-date" required>
              <input id="ev-date" type="date" className="input" required max={todayISO()} value={f.date} onChange={set("date")} />
            </Field>
            <Field
              label="Severity"
              htmlFor="ev-sev"
              hint={f.severity === "total" ? "The car is taken off the road until the CEO records its disposal." : undefined}
            >
              <select id="ev-sev" className="input" value={f.severity} onChange={set("severity")}>
                <option value="minor">Minor</option>
                <option value="major">Major</option>
                <option value="total">Write-off</option>
              </select>
            </Field>
            {f.severity !== "total" && (
              <>
                <Field label="Expected back from repairs" htmlFor="ev-ret2" required>
                  <input id="ev-ret2" type="date" className="input" required min={minReturn} value={f.returnDate} onChange={set("returnDate")} />
                </Field>
                <Field label="Garage" htmlFor="ev-garage2">
                  <input id="ev-garage2" className="input" value={f.garage} onChange={set("garage")} />
                </Field>
              </>
            )}
            <Field label="Repair estimate (GH₵)" htmlFor="ev-amt2">
              <input id="ev-amt2" type="number" min={0} step="0.01" className="input" value={f.amount} onChange={set("amount")} />
            </Field>
            <Responsible value={f.responsible} onChange={set("responsible")} />
          </div>
        )}

        {(type === "damage" || type === "fine") && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={type === "fine" ? "Date of the offence" : "Date found"} htmlFor="ev-date3" required>
              <input id="ev-date3" type="date" className="input" required max={todayISO()} value={f.date} onChange={set("date")} />
            </Field>
            <Field label={type === "fine" ? "Fine (GH₵)" : "Repair estimate (GH₵)"} htmlFor="ev-amt3">
              <input id="ev-amt3" type="number" min={0} step="0.01" className="input" value={f.amount} onChange={set("amount")} />
            </Field>
            <Responsible value={f.responsible} onChange={set("responsible")} />
            {type === "damage" && (
              <p className="self-end text-xs text-muted">If it needs a garage, also log a Maintenance job so the car is taken off the road.</p>
            )}
          </div>
        )}

        <Field label="Details" htmlFor="ev-desc">
          <textarea id="ev-desc" rows={3} className="input" value={f.description} onChange={set("description")} />
        </Field>
      </form>
    </Modal>
  );
}
